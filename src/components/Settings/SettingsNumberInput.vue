<template>
  <div class="settings-number-input" :style="controlStyle">
    <el-input
      class="settings-number-input__control jms-input-spacing"
      :class="{ 'settings-number-input--without-controls': !showControls }"
      :model-value="value"
      :title="String(value ?? '')"
      :aria-describedby="unit ? unitId : undefined"
      :disabled="disabled"
      :min="min"
      :max="max"
      :step="1"
      type="number"
      @update:model-value="$emit('change', $event)"
    />
    <span v-if="unit" :id="unitId" class="settings-number-input__unit">{{ unit }}</span>
  </div>
</template>

<script>
import { useId } from 'vue'

export default {
  name: 'SettingsNumberInput',
  inheritAttrs: false,
  props: {
    value: { type: [String, Number], default: '' },
    disabled: Boolean,
    unit: { type: String, default: '' },
    unitWidth: { type: [Number, String], default: undefined },
    width: { type: [Number, String], default: undefined },
    min: { type: Number, default: undefined },
    max: { type: Number, default: undefined },
    showControls: { type: Boolean, default: true }
  },
  emits: ['change'],
  setup() {
    return { unitId: useId() }
  },
  computed: {
    controlStyle() {
      const style = {}
      if (this.width !== undefined) {
        style['--settings-control-width'] =
          typeof this.width === 'number' ? `${this.width}px` : this.width
      }
      if (this.unitWidth !== undefined) {
        style['--settings-number-unit-width'] =
          typeof this.unitWidth === 'number' ? `${this.unitWidth}px` : this.unitWidth
      }
      return style
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-number-input {
  --settings-control-width: var(--settings-number-control-width, 144px);

  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: var(--settings-control-width);
  min-width: 0;
  max-width: 100%;
}

.settings-number-input__control.el-input {
  --settings-number-border-color: var(--el-border-color);

  flex: 1 1 0;
  width: 0;
  min-width: 0;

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
}

.settings-number-input__unit {
  flex: 0 0 auto;
  min-width: var(--settings-number-unit-width, 0);
  color: var(--color-text-secondary);
  font-size: 13px;
  line-height: 1.5;
  white-space: nowrap;
}

.settings-number-input--without-controls {
  :deep(input[type='number']) {
    -moz-appearance: textfield;
    appearance: textfield;
  }

  :deep(input::-webkit-inner-spin-button),
  :deep(input::-webkit-outer-spin-button) {
    -webkit-appearance: none;
    margin: 0;
  }
}

// Match the existing form validation priority: error takes precedence over focus.
:global(.el-form .el-form-item.is-error .settings-number-input__control.el-input) {
  --settings-number-border-color: var(--el-color-danger);
}
</style>
