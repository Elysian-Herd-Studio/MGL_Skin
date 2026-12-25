<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
}>()
</script>

<template>
  <v-card :title="title" :subtitle="subtitle" max-width="440" width="100%" class="auth-card">
    <v-card-text>
      <slot />
    </v-card-text>
    <v-card-actions v-if="$slots.actions" class="px-4 pb-4">
      <slot name="actions" />
    </v-card-actions>
  </v-card>
</template>

<style scoped>
.auth-card :deep(.v-card-title) {
  font-size: 1.5rem;
  line-height: 2rem;
}
</style>
