import type { CaptchaProvider } from '../../../shared/types/captcha'
import { CAPTCHA_PROVIDERS } from '../../../shared/utils/captcha'

export default defineEventHandler(async (event) => {
  enforceRateLimit(event, 'auth-captcha', 30, 60)
  const body = await readBody<{ email?: unknown, action?: unknown, provider?: unknown }>(event)
  const action = body?.action ?? 'login'
  if (action !== 'login' && action !== 'register') {
    throw createError({ statusCode: 400, statusMessage: '人机验证用途无效' })
  }
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''
  if (email.length > 254 || !isValidEmail(email)) {
    throw createError({ statusCode: 400, statusMessage: '请填写有效的邮箱' })
  }

  const provider = body?.provider
  if (provider !== undefined && (typeof provider !== 'string' || !CAPTCHA_PROVIDERS.some(item => item.value === provider))) {
    throw createError({ statusCode: 400, statusMessage: '验证码服务商无效' })
  }

  setResponseHeader(event, 'Cache-Control', 'no-store')
  return createAuthCaptchaChallenge(email, action, provider as CaptchaProvider | undefined)
})
