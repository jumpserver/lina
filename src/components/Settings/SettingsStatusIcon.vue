<template>
  <el-tooltip :content="label" :show-after="300" placement="top">
    <span
      v-bind="$attrs"
      class="settings-status-icon"
      :class="`settings-status-icon--${state}`"
      role="img"
      :aria-label="label"
      tabindex="0"
    >
      <el-icon>
        <CircleCheckFilled v-if="state === 'success'" />
        <CircleCloseFilled v-else-if="state === 'error'" />
        <RemoveFilled v-else-if="state === 'inactive'" />
        <QuestionFilled v-else />
      </el-icon>
    </span>
  </el-tooltip>
</template>

<script>
export default {
  name: 'SettingsStatusIcon',
  inheritAttrs: false,
  props: {
    state: {
      type: String,
      default: 'unknown',
      validator: (value) => ['success', 'error', 'inactive', 'unknown'].includes(value)
    },
    label: { type: String, required: true }
  }
}
</script>

<style scoped>
.settings-status-icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  color: var(--color-text-secondary);
  font-size: 16px;
  border-radius: 50%;
  vertical-align: middle;
}
.settings-status-icon--success {
  color: var(--el-color-primary);
}
.settings-status-icon > .el-icon {
  color: inherit;
}
.settings-status-icon--error {
  color: var(--el-color-danger);
}
</style>
