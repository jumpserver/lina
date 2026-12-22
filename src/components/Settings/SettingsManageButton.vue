<template>
  <button
    type="button"
    class="settings-manage-button settings-manage-trigger"
    :disabled="disabled"
    :aria-label="label"
    aria-haspopup="dialog"
  >
    <el-icon :size="iconSize" aria-hidden="true">
      <slot><Setting /></slot>
    </el-icon>
  </button>
</template>

<script>
export default {
  name: 'SettingsManageButton',
  props: {
    target: { type: String, required: true },
    iconSize: { type: Number, default: 16 },
    action: { type: String, default: '' },
    disabled: Boolean
  },
  computed: {
    label() {
      return `${this.action || this.$t('SettingsForm.Manage')} ${this.target}`.trim()
    }
  }
}
</script>

<style scoped>
.settings-manage-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: color-mix(in srgb, var(--el-text-color-regular), var(--el-text-color-secondary));
  cursor: pointer;
}

.settings-manage-trigger:enabled:hover {
  color: var(--el-color-primary);
}

.settings-manage-trigger:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.settings-manage-trigger:disabled {
  color: var(--el-disabled-text-color);
  cursor: not-allowed;
}
</style>
