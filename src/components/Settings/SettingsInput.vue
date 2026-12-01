<template>
  <el-input
    v-bind="inputAttrs"
    class="settings-input"
    :model-value="value"
    :title="valueTitle"
    @update:model-value="$emit('input', $event)"
    @change="$emit('change', $event)"
  >
    <template v-if="hasLimit" #suffix>
      <span class="settings-input__count">
        <span :class="{ 'settings-input__count--exceeded': exceedsLimit }">{{
          characterCount
        }}</span>
        <span>/{{ maxlength }}</span>
      </span>
    </template>
  </el-input>
</template>

<script>
export default {
  name: 'SettingsInput',
  inheritAttrs: false,
  props: {
    value: { type: [String, Number], default: '' },
    // A soft limit: display the count without truncating typing or pasted text.
    maxlength: { type: [Number, String], default: undefined }
  },
  emits: ['input', 'change'],
  computed: {
    inputAttrs() {
      const attrs = { ...this.$attrs }
      // The form renderer supplies both model APIs; forward each edit only once.
      delete attrs.modelValue
      delete attrs['model-value']
      delete attrs['onUpdate:modelValue']
      delete attrs['onUpdate:model-value']
      return attrs
    },
    valueTitle() {
      return this.$attrs.type === 'password' ? undefined : String(this.value ?? '')
    },
    hasLimit() {
      return (
        this.maxlength !== undefined &&
        Number.isFinite(Number(this.maxlength)) &&
        Number(this.maxlength) >= 0
      )
    },
    characterCount() {
      // Count Unicode code points, matching backend string length validation.
      return Array.from(String(this.value ?? '')).length
    },
    exceedsLimit() {
      return this.hasLimit && this.characterCount > Number(this.maxlength)
    }
  }
}
</script>

<style scoped>
.settings-input__count {
  display: inline-flex;
  flex-shrink: 0;
  margin-inline-start: 6px;
  color: var(--color-text-secondary);
  font-size: 11px;
  line-height: 1.5;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.settings-input__count--exceeded {
  color: var(--el-color-danger);
}

.settings-input.el-textarea :deep(.el-textarea__inner) {
  border: 1px solid var(--el-border-color);
  border-radius: var(--list-corner-radius, 4px);
  box-shadow: none;
}

.settings-input.el-textarea:not(.is-disabled) :deep(.el-textarea__inner:hover) {
  border-color: var(--el-border-color-hover);
}

.settings-input.el-textarea:not(.is-disabled) :deep(.el-textarea__inner:focus) {
  border-color: var(--el-color-primary);
}

.settings-input.el-textarea.is-disabled :deep(.el-textarea__inner) {
  border-color: var(--el-disabled-border-color);
}

:global(.el-form .el-form-item.is-error .settings-input.el-textarea .el-textarea__inner) {
  border-color: var(--el-color-danger);
  box-shadow: none;
}
</style>
