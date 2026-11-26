<template>
  <el-input
    class="settings-number-input"
    :class="{ 'settings-number-input--with-unit': unit }"
    :style="controlStyle"
    :model-value="value"
    :title="String(value ?? '')"
    :disabled="disabled"
    :min="min"
    :max="max"
    :step="1"
    type="number"
    @update:model-value="$emit('change', $event)"
  >
    <template v-if="unit" #append>{{ unit }}</template>
  </el-input>
</template>

<script>
export default {
  name: 'SettingsNumberInput',
  inheritAttrs: false,
  props: {
    value: { type: [String, Number], default: '' },
    disabled: Boolean,
    unit: { type: String, default: '' },
    width: { type: [Number, String], default: undefined },
    min: { type: Number, default: undefined },
    max: { type: Number, default: undefined }
  },
  emits: ['change'],
  computed: {
    controlStyle() {
      if (this.width === undefined) return undefined
      return {
        '--settings-control-width': typeof this.width === 'number' ? `${this.width}px` : this.width
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-number-input.el-input {
  --settings-control-width: var(--settings-number-control-width, 144px);
  --settings-number-border-color: var(--el-border-color);

  &.settings-number-input--with-unit {
    --jms-input-padding-inline: 6px;
  }

  &:not(.is-disabled):hover {
    --settings-number-border-color: var(--el-border-color-hover);
  }

  &:not(.is-disabled):focus-within {
    --settings-number-border-color: var(--el-color-primary);
  }

  &.is-disabled {
    --settings-number-border-color: var(--el-disabled-border-color);
  }

  :deep(.el-input__wrapper),
  &.is-disabled :deep(.el-input__wrapper) {
    border-color: var(--settings-number-border-color);
    transition: border-color var(--el-transition-duration-fast);
  }

  // Both halves share the outer border state; the unit separator stays subtle.
  :deep(.el-input-group__append) {
    border: 1px solid var(--settings-number-border-color);
    border-inline-start-color: var(--el-border-color);
    box-shadow: none;
    transition: border-color var(--el-transition-duration-fast);
  }
}

// Match the existing form validation priority: error takes precedence over focus.
:global(.el-form .el-form-item.is-error .settings-number-input.el-input) {
  --settings-number-border-color: var(--el-color-danger);
}
</style>
