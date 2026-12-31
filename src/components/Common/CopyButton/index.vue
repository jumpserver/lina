<template>
  <component
    :is="as"
    :type="as === 'button' ? 'button' : undefined"
    :class="[
      cell ? 'cell-action' : as === 'button' ? 'copy-button' : 'copy-action',
      { 'is-copied': copied, 'has-label': $slots.default }
    ]"
    :aria-label="[action, label].filter(Boolean).join(' ')"
    v-button-tooltip="$slots.default ? '' : action"
    @click.stop="copy"
  >
    <svg-icon :icon-class="copied ? 'tree-check' : 'action-copy'" aria-hidden="true" />
    <slot />
  </component>
</template>

<script>
import { copyText } from '@/utils/common/index'
import { useCopyFeedback } from './useCopyFeedback'

export default {
  name: 'CopyButton',
  emits: ['copied'],
  props: {
    value: { type: [String, Number, Function], required: true },
    as: { type: String, default: 'button' },
    cell: Boolean,
    label: { type: String, default: '' }
  },
  setup: useCopyFeedback,
  computed: {
    action() {
      return this.copied ? this.$t('CopySuccess') : this.$t('Copy')
    }
  },
  watch: {
    value() {
      this.resetCopy()
    }
  },
  methods: {
    async copy() {
      const success = await this.runCopy(async (isCurrent) => {
        const text = typeof this.value === 'function' ? await this.value() : this.value
        if (!isCurrent() || text == null) return false
        return copyText(text)
      })
      if (success) this.$emit('copied')
    }
  }
}
</script>

<style scoped>
.cell-action {
  font-size: 14px;
}

.copy-button {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-secondary);
  background: transparent;
  cursor: pointer;
  font-size: 15px;
}

.copy-button:hover,
.copy-button:focus-visible {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.copy-button.has-label {
  width: auto;
}
.has-label .svg-icon {
  flex: none;
  margin-inline-end: 5px;
}
.copy-button.is-copied,
.copy-action.is-copied .svg-icon {
  color: var(--el-color-primary);
}
</style>
