<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const route = useRoute()
const toast = useToast()

const status = ref<'pending' | 'success' | 'email-changed' | 'expired' | 'invalid' | 'missing'>('pending')
const message = ref('')
const changingEmail = ref(false)

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''

  if (!token) {
    status.value = 'missing'
    return
  }

  try {
    const result = await $fetch<{ emailChanged: boolean }>('/api/auth/verify-email', {
      method: 'POST',
      body: { token }
    })
    status.value = result.emailChanged ? 'email-changed' : 'success'
    toast.success(result.emailChanged ? '新邮箱已确认并绑定' : '邮箱验证成功')
  } catch (cause) {
    message.value = apiErrorMessage(cause)
    changingEmail.value = apiErrorCode(cause) === 'EMAIL_CHANGE_TOKEN_EXPIRED'
    status.value = changingEmail.value || apiErrorCode(cause) === 'TOKEN_EXPIRED' ? 'expired' : 'invalid'
  }
})
</script>

<template>
  <AuthCard title="邮箱验证">
    <div v-if="status === 'pending'" class="d-flex align-center justify-center py-6">
      <v-progress-circular indeterminate color="primary" />
    </div>

    <template v-else>
      <v-alert v-if="status === 'success'" type="success" variant="tonal">
        邮箱验证成功，现在可以登录了。
      </v-alert>
      <v-alert v-else-if="status === 'email-changed'" type="success" variant="tonal">
        新邮箱已确认，账号现在使用新邮箱登录。
      </v-alert>
      <v-alert v-else-if="status === 'expired'" type="warning" variant="tonal">
        {{ changingEmail ? '确认邮件已过期，请返回设置重新发送。' : '验证链接已过期，请到「登录」页重新发送验证邮件。' }}
      </v-alert>
      <v-alert v-else-if="status === 'missing'" type="warning" variant="tonal">
        链接中缺少验证令牌，请确认你点击了邮件里的完整链接。
      </v-alert>
      <v-alert v-else type="error" variant="tonal">
        {{ message || '验证链接无效或已被使用' }}
      </v-alert>
    </template>

    <v-btn :to="status === 'email-changed' || (status === 'expired' && changingEmail) ? '/settings' : '/?auth=login'" color="primary" block size="large" class="mt-4">
      {{ status === 'email-changed' || (status === 'expired' && changingEmail) ? '返回设置' : '前往登录' }}
    </v-btn>
  </AuthCard>
</template>
