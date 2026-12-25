<script setup lang="ts">
import type { CaptchaProvider, CaptchaSettings, CaptchaSettingsView } from '../../shared/types/captcha'
import { CAPTCHA_PROVIDERS } from '../../shared/utils/captcha'

const model = defineModel<CaptchaSettings>({ required: true })
const props = defineProps<{ saved?: CaptchaSettingsView, disabled?: boolean }>()
const required = (value: unknown) => Boolean(String(value ?? '').trim()) || '此项不能为空'

function providerSettings(provider: CaptchaProvider) {
  return model.value.providers[provider]
}

function canKeepSecret(provider: CaptchaProvider) {
  const saved = props.saved?.providers[provider]
  const current = providerSettings(provider)
  return Boolean(saved?.hasSecretKey && saved.siteKey === current.siteKey.trim())
}
</script>

<template>
  <div>
    <v-switch
      v-model="model.enabled"
      label="启用登录和注册人机验证"
      color="primary"
      :disabled="disabled"
      hide-details
      class="mb-4"
    />
    <p class="text-body-2 text-medium-emphasis mb-4">可同时配置多个服务商。某种验证方式加载或验证失败时，用户可以在弹窗中切换到其他已启用的服务商。</p>

    <v-expand-transition>
      <div v-if="model.enabled" class="d-flex flex-column ga-4">
        <v-card v-for="provider in CAPTCHA_PROVIDERS" :key="provider.value" variant="tonal" class="captcha-provider-card">
          <v-card-text class="pa-4">
            <div class="captcha-provider-toggle mb-3">
              <v-switch
                v-model="model.providers[provider.value].enabled"
                :aria-label="provider.title"
                color="primary"
                :disabled="disabled"
                hide-details
              />
              <span class="captcha-provider-title">{{ provider.title }}</span>
            </div>
            <div v-if="model.providers[provider.value].enabled">
              <v-alert v-if="provider.value === 'recaptcha'" type="info" variant="tonal" density="comfortable" class="mb-4">
                请使用 reCAPTCHA v2 的“我不是机器人”复选框密钥。
              </v-alert>
              <v-alert v-else-if="provider.value === 'hcaptcha'" type="info" variant="tonal" density="comfortable" class="mb-4">
                请使用 hCaptcha 控制台中的 Sitekey 和 Secret。
              </v-alert>
              <v-text-field
                v-model="model.providers[provider.value].siteKey"
                label="站点密钥（Site Key）"
                autocomplete="off"
                maxlength="1024"
                :rules="[required]"
                :disabled="disabled"
                hint="请在服务商控制台添加本站域名，与上方站点对外地址保持一致。"
                persistent-hint
                required
                class="mb-4"
              />
              <v-text-field
                v-model="model.providers[provider.value].secretKey"
                label="服务端密钥（Secret Key）"
                type="password"
                autocomplete="new-password"
                maxlength="4096"
                :placeholder="canKeepSecret(provider.value) ? '已保存，留空保留原密钥' : '输入服务端密钥'"
                :rules="canKeepSecret(provider.value) ? [] : [required]"
                :disabled="disabled"
                :required="!canKeepSecret(provider.value)"
                hint="密钥不会返回到浏览器；服务商和站点密钥不变时，留空可保留已保存的密钥。"
                persistent-hint
              />
            </div>
          </v-card-text>
        </v-card>
      </div>
    </v-expand-transition>
  </div>
</template>

<style scoped>
.captcha-provider-card {
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}

.captcha-provider-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
}

.captcha-provider-toggle :deep(.v-input) {
  flex: 0 0 auto;
}

.captcha-provider-title {
  color: rgb(var(--v-theme-on-surface));
  font-size: 1rem;
  line-height: 1.5;
}
</style>
