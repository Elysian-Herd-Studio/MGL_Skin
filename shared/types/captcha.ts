export type CaptchaProvider = 'recaptcha' | 'botflush' | 'turnstile' | 'hcaptcha'

export type CaptchaAction = 'login' | 'register'

export interface CaptchaProviderSettings {
  enabled: boolean
  siteKey: string
  secretKey: string
}

export type CaptchaProviderSettingsMap = Record<CaptchaProvider, CaptchaProviderSettings>

export interface CaptchaSettings {
  enabled: boolean
  providers: CaptchaProviderSettingsMap
}

export interface CaptchaProviderSettingsView extends CaptchaProviderSettings {
  hasSecretKey: boolean
}

export type CaptchaProviderSettingsViewMap = Record<CaptchaProvider, CaptchaProviderSettingsView>

export interface CaptchaSettingsView {
  enabled: boolean
  providers: CaptchaProviderSettingsViewMap
}

export interface CaptchaChallenge {
  enabled: true
  action: CaptchaAction
  provider: CaptchaProvider
  providers: CaptchaProvider[]
  siteKey: string
  requestId: string
}

export type CaptchaResponse = { enabled: false } | CaptchaChallenge

export interface CaptchaProof {
  provider: CaptchaProvider
  requestId: string
  token: string
}
