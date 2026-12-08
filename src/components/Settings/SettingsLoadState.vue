<template>
  <div v-if="failed" class="settings-error" role="alert">
    {{ $t('LoadFailed') }}
    <el-button @click="$emit('retry')">{{ $t('Retry') }}</el-button>
  </div>
  <div v-else-if="visible" class="settings-loading" role="status">
    <el-icon class="is-loading" aria-hidden="true"><Loading /></el-icon>
    {{ $t('Loading') }}
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'

defineProps({ failed: Boolean })
defineEmits(['retry'])

// Avoid flashing a spinner when switching between fast tabs.
const visible = ref(false)
const timer = setTimeout(() => (visible.value = true), 150)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.settings-loading,
.settings-error {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 144px;
  color: var(--el-text-color-secondary);
}

.settings-loading .el-icon {
  font-size: 18px;
  color: var(--el-color-primary);
}

.settings-error {
  color: var(--el-color-danger);
}

.settings-error .el-button {
  border-radius: var(--list-corner-radius, 4px);
}
</style>
