<template>
  <div>
    <AppHeader />
    <v-main>
      <v-container fluid class="site-container site-main-container">
        <div class="site-layout-px">
          <slot />
        </div>
      </v-container>
    </v-main>
  </div>
</template>
