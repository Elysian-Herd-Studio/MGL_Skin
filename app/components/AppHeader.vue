<script setup lang="ts">
import { useDisplay, useTheme } from 'vuetify'
import { THEME_MODES, type ThemeMode } from '../composables/useThemeMode'

const theme = useTheme()
const logoSrc = computed(() => theme.current.value.dark ? '/logo-light.svg' : '/logo.svg')

const { loggedIn, user, clear } = useUserSession()
const { mobile } = useDisplay()
const toast = useToast()
const appBarVisible = ref(true)
const loggingOut = ref(false)
const navDrawerOpen = useCookie<boolean>('mgl-skin-nav-drawer', {
  default: () => !mobile.value,
  maxAge: 60 * 60 * 24 * 365
})
const menuButton = ref<{ $el: HTMLButtonElement } | null>(null)
const mobileNavigation = ref<HTMLElement | null>(null)
const route = useRoute()
const activeItems = computed(() => ({
  home: route.path === '/',
  admin: route.path === '/admin' || route.path.startsWith('/admin/'),
  account: route.path === '/account',
  skins: route.path === '/my-skins',
  login: route.query.auth === 'login',
  register: route.query.auth === 'register'
}))
const mainNavigation = computed(() => [
  { to: '/', title: '首页', active: activeItems.value.home, icon: activeItems.value.home ? 'mdi-home' : 'mdi-home-outline' },
  ...(loggedIn.value && user.value?.role === 'admin'
    ? [{ to: '/admin', title: '控制台', active: activeItems.value.admin, icon: activeItems.value.admin ? 'mdi-view-dashboard' : 'mdi-view-dashboard-outline' }]
    : [])
])
const accountNavigation = computed(() => [
  { to: '/account', title: '个人资料', active: activeItems.value.account, icon: activeItems.value.account ? 'mdi-account-details' : 'mdi-account-details-outline' },
  { to: '/my-skins', title: '我的皮肤', active: activeItems.value.skins, icon: activeItems.value.skins ? 'mdi-image-multiple' : 'mdi-image-multiple-outline' }
])
const themeMode = useThemeMode()
const themeOptions: Record<ThemeMode, { label: string, icon: string }> = {
  light: { label: '浅色', icon: 'mdi-weather-sunny' },
  dark: { label: '深色', icon: 'mdi-weather-night' },
  system: { label: '跟随系统', icon: 'mdi-theme-light-dark' }
}
const nextThemeMode = computed(() => THEME_MODES[(THEME_MODES.indexOf(themeMode.value) + 1) % THEME_MODES.length] ?? 'system')
const themeButtonLabel = computed(() => `当前主题：${themeOptions[themeMode.value].label}，点击切换为${themeOptions[nextThemeMode.value].label}`)

useHead(() => ({
  htmlAttrs: { class: mobile.value && navDrawerOpen.value ? 'mobile-navigation-open' : '' }
}))

watch([() => route.fullPath, loggedIn], () => {
  if (mobile.value) navDrawerOpen.value = false
})

watch(mobile, (isMobile) => {
  if (!isMobile) appBarVisible.value = true
})

watch(navDrawerOpen, async (open) => {
  if (open && mobile.value) {
    await nextTick()
    if (navDrawerOpen.value) mobileNavigation.value?.querySelector<HTMLElement>('a[href], button, [tabindex]:not([tabindex="-1"])')?.focus({ preventScroll: true })
  } else if (!open && mobile.value && mobileNavigation.value?.contains(document.activeElement)) {
    menuButton.value?.$el.focus({ preventScroll: true })
  }
})

function closeNavigationOnMobile() {
  if (mobile.value) navDrawerOpen.value = false
}

async function logout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    await clear()
    navDrawerOpen.value = false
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
  <v-app-bar
    v-model="appBarVisible"
    class="app-header"
    :scroll-behavior="mobile ? 'hide' : undefined"
    :scroll-threshold="64"
  >
    <v-app-bar-nav-icon
      ref="menuButton"
      :icon="navDrawerOpen ? 'mdi-menu-open' : 'mdi-menu'"
      class="mr-2"
      :aria-label="navDrawerOpen ? '关闭导航' : '打开导航'"
      :aria-expanded="navDrawerOpen"
      aria-controls="site-navigation"
      @click="navDrawerOpen = !navDrawerOpen"
      @keydown.esc.stop.prevent="navDrawerOpen = false"
    />
    <div class="app-header__brand">
      <NuxtLink to="/" class="app-header__logo" aria-label="MGL Skin 首页">
        <img :src="logoSrc" alt="MGL Skin" width="610" height="126">
      </NuxtLink>
      <v-btn
        type="button"
        variant="text"
        icon
        :aria-label="themeButtonLabel"
        :title="themeButtonLabel"
        @click="themeMode = nextThemeMode"
      >
        <v-icon :icon="themeOptions[themeMode].icon" />
      </v-btn>
    </div>

    <v-spacer />

    <template v-if="loggedIn">
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <v-btn v-bind="props" variant="text" class="app-header__account">
            <template #prepend>
              <UserAvatar :src="user?.avatarUrl" :name="user?.username" :size="28" />
            </template>
            <span v-if="!mobile">{{ user?.username }}</span>
          </v-btn>
        </template>
        <v-card>
          <v-list>
            <v-list-item
              v-for="item in accountNavigation"
              :key="item.to"
              :to="item.to"
              :title="item.title"
              :active="item.active"
              :prepend-icon="item.icon"
            />
            <v-list-item prepend-icon="mdi-account-arrow-left-outline" title="退出登录" :disabled="loggingOut" @click="logout" />
          </v-list>
        </v-card>
      </v-menu>
    </template>
    <template v-else>
      <v-btn to="/?auth=login" variant="text" :active="activeItems.login">登录</v-btn>
      <v-btn v-if="!mobile" to="/?auth=register" variant="text" :active="activeItems.register">注册</v-btn>
    </template>
  </v-app-bar>

  <v-navigation-drawer
    id="site-navigation"
    v-model="navDrawerOpen"
    :temporary="mobile"
    :retain-focus="mobile"
    :capture-focus="mobile"
    :touchless="mobile"
    width="256"
    class="app-navigation sidebar-bg border-0"
    aria-label="站点导航"
    @keydown.esc.stop.prevent="navDrawerOpen = false"
  >
    <div ref="mobileNavigation" class="pt-2">
      <v-list-item
        :to="loggedIn ? '/account' : '/?auth=login'"
        :title="user?.username || '游客'"
        :subtitle="loggedIn ? '个人资料与皮肤库' : '登录后管理你的皮肤'"
        :active="false"
        color="primary"
        class="site-nav-profile mt-2 me-2 rounded-lg rounded-ts-0 rounded-bs-0 py-1"
        lines="two"
        @click="closeNavigationOnMobile"
      >
        <template #prepend>
          <UserAvatar :src="user?.avatarUrl" :name="user?.username" :size="40" />
        </template>
      </v-list-item>
      <v-divider class="mt-2" />
      <v-list density="comfortable" nav color="primary" class="site-nav-list">
        <template v-if="loggedIn">
          <v-list-subheader>用户</v-list-subheader>
          <v-list-item
            v-for="item in accountNavigation"
            :key="item.to"
            :to="item.to"
            :title="item.title"
            :active="item.active"
            :prepend-icon="item.icon"
            class="ps-4"
            rounded="e-xl"
            @click="closeNavigationOnMobile"
          />
          <v-list-item
            prepend-icon="mdi-account-arrow-left-outline"
            title="退出登录"
            class="ps-4"
            rounded="e-xl"
            :disabled="loggingOut"
            @click="logout"
          />
          <v-divider class="my-2" />
        </template>
        <v-list-item
          v-for="item in mainNavigation"
          :key="item.to"
          :to="item.to"
          :title="item.title"
          :active="item.active"
          :prepend-icon="item.icon"
          class="ps-4"
          rounded="e-xl"
          @click="closeNavigationOnMobile"
        />
      </v-list>
    </div>
  </v-navigation-drawer>
</template>

<style scoped>
.app-header :deep(.v-toolbar__content) {
  padding-inline: 5%;
}

.app-header__brand {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 8px;
}

.app-header__logo {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.app-header__logo img {
  display: block;
  width: auto;
  height: 25px;
}

.app-header__account {
  max-width: min(260px, 32vw);
}

.app-navigation {
  max-width: calc(100vw - 32px);
}

.site-nav-list.v-list--nav {
  padding-inline-start: 0;
}

.site-nav-list :deep(.v-list-subheader) {
  --indent-padding: 0px;
}

.site-nav-list :deep(.v-divider) {
  margin-inline-start: 8px;
}

.sidebar-bg {
  background-color: rgb(var(--v-theme-app-header));
}

.app-navigation + .v-navigation-drawer__scrim {
  position: fixed;
}

@media (max-width: 599.98px) {
  .app-header__logo img {
    height: 20px;
  }
}
</style>
