import type { CaptchaProviderSettingsMap, CaptchaSettings } from '../types/captcha'

export const CAPTCHA_PROVIDERS = [
  { title: 'Google reCAPTCHA v2', value: 'recaptcha' },
  { title: 'BotFlush', value: 'botflush' },
  { title: 'Cloudflare Turnstile', value: 'turnstile' },
  { title: 'hCaptcha', value: 'hcaptcha' }
] as const

function createProviderSettings(): CaptchaProviderSettingsMap {
  return {
    recaptcha: { enabled: false, siteKey: '', secretKey: '' },
    botflush: { enabled: false, siteKey: '', secretKey: '' },
    turnstile: { enabled: false, siteKey: '', secretKey: '' },
    hcaptcha: { enabled: false, siteKey: '', secretKey: '' }
  }
}

export function createDefaultCaptchaSettings(): CaptchaSettings {
  return { enabled: false, providers: createProviderSettings() }
}
