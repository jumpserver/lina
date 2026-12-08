<template>
  <el-input
    v-bind="inputAttrs"
    ref="input"
    class="settings-input jms-input-spacing"
    :class="{
      'settings-input--inline': isInlineEdit,
      'settings-input--invalid': invalid,
      'settings-input--counted': hasLimit && $attrs.type === 'textarea'
    }"
    :style="textareaCountStyle"
    :model-value="value"
    :title="valueTitle"
    :placeholder="$attrs.placeholder"
    @update:model-value="$emit('input', $event)"
    @change="$emit('change', $event)"
    @focus="handleFocus"
    @blur="handleBlur"
    @keydown="handleKeydown"
  >
    <template v-if="hasLimit && $attrs.type !== 'textarea'" #suffix>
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
    // Opt in per field; existing pages, passwords and textareas stay unchanged.
    inlineEdit: Boolean,
    invalid: Boolean,
    // A soft limit: display the count without truncating typing or pasted text.
    maxlength: { type: [Number, String], default: undefined }
  },
  emits: ['input', 'change', 'focus', 'blur', 'keydown'],
  data() {
    return { focused: false, editStartValue: this.value }
  },
  computed: {
    isInlineEdit() {
      return (
        this.inlineEdit &&
        ['text', 'email', 'url', 'tel'].includes(this.$attrs.type || 'text') &&
        !this.$attrs.showPassword &&
        !this.$attrs['show-password'] &&
        !['readonly', 'readOnly', 'disabled'].some(
          (key) => this.$attrs[key] != null && this.$attrs[key] !== false
        )
      )
    },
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
    },
    textareaCountStyle() {
      // Element Plus has no suffix slot for textareas. Keep the same soft
      // limit as single-line inputs, without truncating pasted text.
      if (!this.focused || !this.hasLimit || this.$attrs.type !== 'textarea') return
      return {
        '--settings-textarea-count': `"${this.characterCount}/${Number(this.maxlength)}"`,
        '--settings-textarea-count-color': this.exceedsLimit ? 'var(--el-color-danger)' : undefined
      }
    }
  },
  methods: {
    handleFocus(event) {
      this.editStartValue = this.value
      this.focused = true
      this.$emit('focus', event)
    },
    handleBlur(event) {
      this.focused = false
      // Keep the same native input and draft while returning to its resting style.
      if (this.isInlineEdit) event.target.scrollLeft = 0
      this.$emit('blur', event)
    },
    async handleKeydown(event) {
      this.$emit('keydown', event)
      if (!this.isInlineEdit || event.isComposing || event.keyCode === 229) return
      if (!['Enter', 'Escape'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        // Cancel this edit only, retaining any draft from earlier edits.
        this.$emit('input', this.editStartValue)
        await this.$nextTick()
      }
      this.$refs.input.blur()
    }
  }
}
</script>

<style scoped>
/* Keep the native editor mounted: its width, focus, validation and draft model
   stay stable between the quiet gray field and the focused white field. */
.settings-input.settings-input--inline:where(:not(.is-disabled)) :deep(.el-input__wrapper) {
  border: 1px solid var(--el-border-color);
  background: var(--settings-control-background, var(--el-fill-color-lighter));
  box-shadow: none;
}

.settings-input--inline :deep(.el-input__inner) {
  text-align: start;
  text-overflow: ellipsis;
}

.settings-input.settings-input--inline:where(:not(.is-disabled):focus-within)
  :deep(.el-input__wrapper) {
  border-color: var(--el-color-primary);
  background: var(--el-fill-color-blank);
}

.settings-input--inline :deep(.el-input__wrapper) {
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}

.settings-input--inline.settings-input--invalid :deep(.el-input__wrapper),
:global(.el-form .el-form-item.is-error .settings-input--inline .el-input__wrapper) {
  border: 1px solid var(--el-color-danger);
  background: var(--el-fill-color-blank);
  box-shadow: none;
}

@media (prefers-reduced-motion: reduce) {
  .settings-input--inline :deep(.el-input__wrapper) {
    transition: none;
  }
}

.settings-input__count {
  display: none;
  flex-shrink: 0;
  margin-inline-start: 6px;
  color: var(--color-text-secondary);
  font-size: 11px;
  line-height: 1.5;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.settings-input:focus-within .settings-input__count {
  display: inline-flex;
}

.settings-input__count--exceeded {
  color: var(--el-color-danger);
}

.settings-input--counted :deep(.el-textarea__inner) {
  /* Reserve the last line for the counter without resizing the editor on focus. */
  padding-bottom: 20px;
}

.settings-input--counted:focus-within::after {
  content: var(--settings-textarea-count, none);
  position: absolute;
  inset-inline-end: 17px;
  bottom: 3px;
  padding-inline: 3px;
  border-radius: 3px;
  color: var(--settings-textarea-count-color, var(--color-text-secondary));
  background: var(--el-fill-color-blank);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  pointer-events: none;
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
