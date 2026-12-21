<template>
  <button
    type="button"
    class="copy-button"
    :class="{ 'is-copied': copied }"
    :aria-label="[action, label].filter(Boolean).join(' ')"
    :title="$hideButtonTooltips ? undefined : action"
    @click.stop="copy"
  >
    <svg-icon :icon-class="copied ? 'tree-check' : 'action-copy'" aria-hidden="true" />
  </button>
</template>

<script>
import { copyText } from '@/utils/common/index'

export default {
  name: 'CopyButton',
  props: {
    value: { type: [String, Number], required: true },
    label: { type: String, default: '' }
  },
  data() {
    return { copied: false, resetTimer: null, requestId: 0 }
  },
  computed: {
    action() {
      return this.copied ? this.$t('CopySuccess') : this.$t('Copy')
    }
  },
  watch: {
    value: 'reset'
  },
  beforeUnmount() {
    this.reset()
  },
  methods: {
    reset() {
      this.requestId++
      clearTimeout(this.resetTimer)
      this.copied = false
    },
    async copy() {
      clearTimeout(this.resetTimer)
      const requestId = ++this.requestId
      const success = await copyText(this.value)
      if (requestId !== this.requestId) return

      this.copied = success
      if (success) this.resetTimer = setTimeout(this.reset, 2000)
    }
  }
}
</script>

<style scoped>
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

.copy-button.is-copied {
  color: var(--el-color-primary);
  font-size: 16px;
}
</style>
