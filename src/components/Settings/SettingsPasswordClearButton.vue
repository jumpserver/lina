<template>
  <el-button native-type="button" link class="settings-password-input__clear">
    <el-icon v-if="showIcon" aria-hidden="true"><Close /></el-icon>
    <span class="settings-password-input__clear-label">{{ $t('Clear') }}</span>
  </el-button>
</template>

<script setup>
defineProps({ showIcon: { type: Boolean, default: true } })
</script>

<style scoped>
.settings-password-input__clear.el-button {
  --settings-action-font-weight: 400;
  flex: 0 0 auto;
  height: 28px;
  margin-inline-start: 0;
  padding: 0;
  border: 0;
  color: var(--color-text-secondary);
  background: transparent;
  text-decoration: none;
  text-underline-offset: 3px;
}
.settings-password-input__clear.el-button:not(.is-disabled):hover {
  color: var(--color-text-secondary);
  background: transparent;
}
.settings-password-input__clear :deep(.el-icon) {
  margin-inline-end: 0;
  font-size: 12px;
}
.settings-password-input__clear :deep(.el-icon svg) {
  stroke: currentColor;
  stroke-width: 32;
  stroke-linejoin: round;
}
.settings-password-input__clear :deep(.el-icon) + .settings-password-input__clear-label {
  margin-inline-start: 2px;
}
.settings-password-input__clear.el-button:not(.is-disabled):hover
  .settings-password-input__clear-label {
  text-decoration: underline;
}
.settings-password-input__clear.el-button.is-disabled {
  color: var(--el-disabled-text-color);
}
</style>
