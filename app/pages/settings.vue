<script setup lang="ts">
import type { User } from '#auth-utils'
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from '../../shared/utils/avatar'
import { isValidEmail, isValidUsername, normalizeEmail } from '../../shared/utils/validation'

definePageMeta({ middleware: ['auth'] })
useSeoMeta({ title: '设置 · MGL Skin' })

type ProfileAction = 'username' | 'avatar' | 'remove-avatar'

const { user, session, clear } = useUserSession()
const toast = useToast()
const username = ref(user.value?.username ?? '')
const newEmail = ref('')
const currentPassword = ref('')
const avatarInput = ref<HTMLInputElement | null>(null)
const saving = ref<ProfileAction | null>(null)
const loggingOut = ref(false)
const changingEmail = ref(false)
const error = ref('')
const emailError = ref('')
const busy = computed(() => saving.value !== null || loggingOut.value || changingEmail.value)
const usernameChanged = computed(() => username.value.trim() !== user.value?.username)
const usernameValid = computed(() => isValidUsername(username.value.trim()))
const newEmailValid = computed(() => isValidEmail(normalizeEmail(newEmail.value)) && normalizeEmail(newEmail.value).length <= 254)
const usernameRules = [
  (value: string) => isValidUsername(value.trim()) || '用户名需为 3-20 位字母、数字、下划线或连字符'
]

watch(() => user.value?.username, (value, previous) => {
  if (username.value === (previous ?? '')) username.value = value ?? ''
})

async function updateProfile(action: ProfileAction, request: () => Promise<{ user: User }>, message: string) {
  if (busy.value) return
  error.value = ''
  saving.value = action

  try {
    const { user: updated } = await request()
    if (session.value) session.value = { ...session.value, user: updated }
    if (action === 'username') username.value = updated.username
    toast.success(message)
  } catch (cause) {
    error.value = apiErrorMessage(cause)
  } finally {
    saving.value = null
  }
}

async function saveUsername() {
  if (!usernameChanged.value || !usernameValid.value) return

  await updateProfile('username', () => $fetch('/api/account', {
    method: 'PATCH',
    body: { username: username.value.trim() }
  }), '用户名已更新')
}

async function requestEmailChange() {
  if (busy.value) return
  emailError.value = ''
  const email = normalizeEmail(newEmail.value)

  if (!isValidEmail(email) || email.length > 254) {
    emailError.value = '请输入有效的邮箱地址'
    return
  }
  if (email === user.value?.email) {
    emailError.value = '新邮箱与当前邮箱相同'
    return
  }
  if (!currentPassword.value) {
    emailError.value = '请输入当前密码以确认身份'
    return
  }

  changingEmail.value = true
  try {
    const result = await $fetch<{ message: string }>('/api/account/email-change', {
      method: 'POST',
      body: { email, password: currentPassword.value },
      retry: false
    })
    newEmail.value = ''
    currentPassword.value = ''
    toast.success(result.message)
  } catch (cause) {
    emailError.value = apiErrorMessage(cause)
  } finally {
    changingEmail.value = false
  }
}

async function uploadAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || busy.value) return
  error.value = ''

  if (!AVATAR_MIME_TYPES.includes(file.type)) {
    error.value = '头像仅支持 PNG、JPEG 或 WebP 图片'
    return
  }

  if (!file.size || file.size > AVATAR_MAX_BYTES) {
    error.value = file.size ? '头像大小不能超过 2 MB' : '请选择非空的图片文件'
    return
  }

  await updateProfile('avatar', () => $fetch('/api/account/avatar', {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
    retry: false
  }), '头像已更新')
}

async function removeAvatar() {
  await updateProfile('remove-avatar', () => $fetch('/api/account/avatar', {
    method: 'DELETE'
  }), '头像已移除')
}

async function logout() {
  if (busy.value) return
  error.value = ''
  loggingOut.value = true

  try {
    await clear()
    toast.success('已退出登录')
    await navigateTo('/')
  } catch (cause) {
    toast.error(apiErrorMessage(cause, '退出登录失败，请重试'))
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <v-card max-width="720" class="mx-auto bg-transparent">
    <v-card-item>
      <v-card-title>设置</v-card-title>
      <v-card-subtitle>管理个人资料与账户安全</v-card-subtitle>
    </v-card-item>

    <v-card-text>
      <div aria-live="polite">
        <FormAlert :message="error" type="error" />
      </div>

      <div class="d-flex flex-wrap align-center ga-5 my-4">
        <UserAvatar :src="user?.avatarUrl" :name="user?.username" :size="96" />
        <div>
          <h2 class="text-subtitle-1 font-weight-bold mb-1">头像</h2>
          <p class="text-body-2 text-medium-emphasis mb-3">支持 PNG、JPEG、WebP，最大 2 MB</p>
          <input
            ref="avatarInput"
            type="file"
            :accept="AVATAR_MIME_TYPES.join(',')"
            :disabled="busy"
            aria-label="选择头像"
            class="d-none"
            @change="uploadAvatar"
          >
          <div class="d-flex flex-wrap ga-2">
            <v-btn
              color="primary"
              variant="tonal"
              prepend-icon="mdi-camera-outline"
              :loading="saving === 'avatar'"
              :disabled="busy"
              @click="avatarInput?.click()"
            >{{ user?.avatarUrl ? '更换头像' : '上传头像' }}</v-btn>
            <v-btn
              v-if="user?.avatarUrl"
              variant="text"
              color="error"
              prepend-icon="mdi-delete-outline"
              :loading="saving === 'remove-avatar'"
              :disabled="busy"
              @click="removeAvatar"
            >移除头像</v-btn>
          </div>
        </div>
      </div>

      <v-divider class="my-6" />

      <v-form @submit.prevent="saveUsername">
        <v-text-field
          v-model="username"
          label="用户名"
          autocomplete="username"
          prepend-inner-icon="mdi-account-outline"
          hint="3-20 位字母、数字、下划线或连字符"
          persistent-hint
          maxlength="20"
          :rules="usernameRules"
          validate-on="blur"
          :disabled="busy"
          required
        />
        <div class="d-flex justify-end mt-3">
          <v-btn
            type="submit"
            color="primary"
            variant="tonal"
            :loading="saving === 'username'"
            :disabled="busy || !usernameChanged || !usernameValid"
          >保存用户名</v-btn>
        </div>
      </v-form>

      <v-divider class="my-6" />

      <section aria-labelledby="email-settings-title">
        <h2 id="email-settings-title" class="text-subtitle-1 font-weight-bold mb-1">邮箱</h2>
        <p class="text-body-2 text-medium-emphasis mb-4">当前邮箱：{{ user?.email }}</p>
        <div aria-live="polite">
          <FormAlert :message="emailError" type="error" />
        </div>
        <v-form @submit.prevent="requestEmailChange">
          <v-text-field
            v-model="newEmail"
            label="新邮箱"
            type="email"
            autocomplete="email"
            prepend-inner-icon="mdi-email-edit-outline"
            maxlength="254"
            :disabled="busy"
            required
          />
          <v-text-field
            v-model="currentPassword"
            label="当前密码"
            type="password"
            autocomplete="current-password"
            prepend-inner-icon="mdi-lock-outline"
            :disabled="busy"
            required
          />
          <p class="text-body-2 text-medium-emphasis mb-0">我们会向新邮箱发送确认链接，验证完成前当前邮箱保持不变。</p>
          <div class="d-flex justify-end mt-3">
            <v-btn
              type="submit"
              color="primary"
              variant="tonal"
              prepend-icon="mdi-email-fast-outline"
              :loading="changingEmail"
              :disabled="busy || !newEmailValid || !currentPassword"
            >发送换绑确认邮件</v-btn>
          </div>
        </v-form>
      </section>

      <v-divider class="my-6" />

      <v-list lines="two" class="bg-transparent">
        <v-list-item
          title="角色"
          :subtitle="user?.role === 'admin' ? '管理员' : '普通用户'"
          prepend-icon="mdi-shield-account"
        />
      </v-list>
    </v-card-text>

    <v-card-actions class="flex-wrap px-4 pb-4">
      <v-btn to="/my-skins" variant="tonal" prepend-icon="mdi-image-multiple-outline">我的皮肤</v-btn>
      <v-btn v-if="user?.role === 'admin'" to="/admin/users" variant="tonal" prepend-icon="mdi-account-cog">
        用户管理
      </v-btn>
      <v-spacer />
      <v-btn color="error" variant="tonal" prepend-icon="mdi-logout" :loading="loggingOut" :disabled="busy" @click="logout">
        退出登录
      </v-btn>
    </v-card-actions>
  </v-card>
</template>
