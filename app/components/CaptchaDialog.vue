<script setup lang="ts">
import type { CaptchaChallenge, CaptchaProof } from '../../shared/types/captcha'
import { useDisplay } from 'vuetify'

defineProps<{ challenge: CaptchaChallenge | null, verifying: boolean, refreshing: boolean, error: string }>()
const emit = defineEmits<{
  verified: [proof: CaptchaProof]
  error: [message: string]
  retry: []
  cancel: []
}>()
const { width } = useDisplay()
const fullscreen = computed(() => width.value < 400)
</script>

<template>
  <v-dialog
    :model-value="Boolean(challenge)"
    max-width="352"
    width="352"
    persistent
    scroll-strategy="none"
    :fullscreen="fullscreen"
    :close-on-back="false"
    :retain-focus="challenge?.provider === 'turnstile'"
    :capture-focus="false"
    aria-label="请完成验证码"
    @update:model-value="value => { if (!value && !verifying) emit('cancel') }"
  >
    <v-card title="请完成验证码" class="captcha-dialog-card">
      <template #append>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="关闭验证码"
          :disabled="verifying"
          @click="emit('cancel')"
        />
      </template>
      <v-card-text class="captcha-dialog-card__body d-flex flex-column align-center px-6 pt-0 pb-6">
        <div v-if="refreshing" class="d-flex align-center justify-center ga-3 py-5" role="status">
          <v-progress-circular indeterminate size="24" width="2" color="primary" />
          <span class="text-body-2 text-medium-emphasis">正在准备新的验证码</span>
        </div>
        <div v-else-if="challenge && !error" class="captcha-dialog-card__widget">
          <CaptchaWidget
            :key="challenge.requestId"
            :challenge="challenge"
            :disabled="verifying"
            @verified="emit('verified', $event)"
            @error="emit('error', $event)"
          />
        </div>
        <template v-else-if="error">
          <v-alert type="error" variant="tonal" density="compact" class="w-100">
            {{ error }}
          </v-alert>
          <v-btn variant="tonal" color="primary" size="small" class="mt-3" :disabled="refreshing || verifying" @click="emit('retry')">
            重试
          </v-btn>
        </template>
        <p v-if="verifying" class="text-body-2 text-medium-emphasis text-center mt-4 mb-0" role="status">正在验证并{{ challenge?.action === 'register' ? '注册' : '登录' }}…</p>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.captcha-dialog-card :deep(.v-card-item) {
  padding: 12px 16px 16px 24px;
}

.captcha-dialog-card__body {
  min-height: 65px;
}

.captcha-dialog-card__widget {
  max-width: 100%;
  overflow-x: auto;
}
</style>
