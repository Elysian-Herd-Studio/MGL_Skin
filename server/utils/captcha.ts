import { createHash, randomBytes } from 'node:crypto'
import type { CaptchaAction, CaptchaProvider, CaptchaProof, CaptchaResponse } from '../../shared/types/captcha'
import type { SiteSettings } from '../../shared/types/settings'
import { CAPTCHA_PROVIDERS } from '../../shared/utils/captcha'

const verifyUrls: Record<CaptchaProvider, string> = {
  recaptcha: 'https://www.google.com/recaptcha/api/siteverify',
  botflush: 'https://challenge.botflush.com/api/siteverify',
  turnstile: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  hcaptcha: 'https://api.hcaptcha.com/siteverify'
}

interface CaptchaVerification {
  success?: boolean
  hostname?: string
  action?: string
  cdata?: string
  site_key?: string
  request_id?: string
}

function captchaHash(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function captchaSettingsHash(settings: SiteSettings) {
  return captchaHash(JSON.stringify([
    settings.siteUrl,
    settings.captcha.enabled,
    CAPTCHA_PROVIDERS.map(({ value }) => [value, settings.captcha.providers[value]])
  ]))
}

function getConfiguredProviders(settings: SiteSettings): CaptchaProvider[] {
  return CAPTCHA_PROVIDERS
    .map(({ value }) => value)
    .filter(provider => {
      const config = settings.captcha.providers[provider]
      return config.enabled && Boolean(config.siteKey) && Boolean(config.secretKey) && Boolean(verifyUrls[provider])
    })
}

function ensureCaptchaConfigured(settings: SiteSettings) {
  const providers = getConfiguredProviders(settings)
  if (!providers.length) {
    throw createError({ statusCode: 503, statusMessage: '人机验证尚未配置完成，请联系管理员', data: { code: 'CAPTCHA_UNAVAILABLE' } })
  }
  return providers
}

function invalidCaptcha(message = '验证码无效或已过期，请重新验证'): never {
  throw createError({ statusCode: 403, statusMessage: message, data: { code: 'CAPTCHA_INVALID' } })
}

export async function createAuthCaptchaChallenge(email: string, action: CaptchaAction, requestedProvider?: CaptchaProvider): Promise<CaptchaResponse> {
  const settings = await getSiteSettings()
  if (!settings.captcha.enabled) return { enabled: false }
  const providers = ensureCaptchaConfigured(settings)
  const provider = requestedProvider && providers.includes(requestedProvider) ? requestedProvider : providers[0]!
  const providerSettings = settings.captcha.providers[provider]

  const now = Date.now()
  const requestId = randomBytes(32).toString('hex')
  const db = await useDatabase()
  await db.prepare('DELETE FROM login_captcha_challenges WHERE expires_at <= ?').run(now)
  await db.prepare(`INSERT INTO login_captcha_challenges (request_hash, email_hash, settings_hash, expires_at)
    VALUES (?, ?, ?, ?)`).run(captchaHash(`${action}:${provider}:${requestId}`), captchaHash(email), captchaSettingsHash(settings), now + 5 * 60_000)

  return { enabled: true, action, provider, providers, siteKey: providerSettings.siteKey, requestId }
}

export async function verifyAuthCaptcha(email: string, proof: unknown, action: CaptchaAction) {
  const settings = await getSiteSettings()
  if (!settings.captcha.enabled) return
  const providers = ensureCaptchaConfigured(settings)

  const input = proof && typeof proof === 'object' && !Array.isArray(proof) ? proof as Partial<CaptchaProof> : null
  if (!input || typeof input.provider !== 'string' || !providers.includes(input.provider as CaptchaProvider)
    || typeof input.requestId !== 'string' || !/^[a-f0-9]{64}$/.test(input.requestId)
    || typeof input.token !== 'string' || !input.token.trim() || input.token.length > 16384) {
    throw createError({ statusCode: 403, statusMessage: '请先完成人机验证', data: { code: 'CAPTCHA_REQUIRED' } })
  }

  const provider = input.provider as CaptchaProvider
  const requestHash = captchaHash(`${action}:${provider}:${input.requestId}`)
  const emailHash = captchaHash(email)
  const settingsHash = captchaSettingsHash(settings)
  const db = await useDatabase()
  const challenge = await db.prepare(`SELECT request_hash FROM login_captcha_challenges
    WHERE request_hash = ? AND email_hash = ? AND settings_hash = ? AND consumed_at IS NULL AND expires_at > ?`)
    .get(requestHash, emailHash, settingsHash, Date.now())
  if (!challenge) invalidCaptcha()

  const { secretKey, siteKey } = settings.captcha.providers[provider]
  let result: CaptchaVerification

  try {
    if (provider === 'botflush') {
      result = await $fetch<CaptchaVerification>(verifyUrls.botflush, {
        method: 'POST',
        body: { secret: secretKey, token: input.token, action, request_id: input.requestId },
        timeout: 10000,
        retry: 0,
        redirect: 'error'
      })
    } else {
      const body = new URLSearchParams({ secret: secretKey, response: input.token })
      if (provider === 'hcaptcha') body.set('sitekey', siteKey)
      result = await $fetch<CaptchaVerification>(verifyUrls[provider], {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        timeout: 10000,
        retry: 0,
        redirect: 'error'
      })
    }
  } catch {
    throw createError({ statusCode: 502, statusMessage: '验证码服务暂时不可用，请稍后重试', data: { code: 'CAPTCHA_UNAVAILABLE' } })
  }

  if (result?.success !== true) invalidCaptcha()
  if (provider === 'botflush') {
    if ((result.site_key !== undefined && result.site_key !== siteKey)
      || (result.action !== undefined && result.action !== action)
      || (result.request_id !== undefined && result.request_id !== input.requestId)) invalidCaptcha()
  } else {
    if (typeof result.hostname !== 'string' || result.hostname.toLowerCase() !== new URL(settings.siteUrl).hostname.toLowerCase()) invalidCaptcha()
    if (provider === 'turnstile' && (result.action !== action || result.cdata !== input.requestId)) invalidCaptcha()
  }

  const now = Date.now()
  const consumed = await db.prepare(`UPDATE login_captcha_challenges SET consumed_at = ?
    WHERE request_hash = ? AND email_hash = ? AND settings_hash = ? AND consumed_at IS NULL AND expires_at > ?`)
    .run(now, requestHash, emailHash, settingsHash, now)
  if (!consumed.changes) invalidCaptcha()
}
