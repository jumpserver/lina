<template>
  <el-tooltip
    v-if="reason"
    :content="reason"
    placement="top"
    :show-after="250"
    :popper-style="hintStyle"
  >
    <span class="form-action-hint" tabindex="0" :aria-label="reason">
      <el-button v-bind="$attrs" disabled :title="undefined"><slot /></el-button>
    </span>
  </el-tooltip>
  <el-button v-else v-bind="$attrs"><slot /></el-button>
</template>

<script>
export default {
  name: 'FormActionButton',
  inheritAttrs: false,
  props: {
    disabledReason: { type: [String, Function], default: '' }
  },
  computed: {
    reason() {
      return typeof this.disabledReason === 'function' ? this.disabledReason() : this.disabledReason
    },
    hintStyle() {
      return { maxWidth: 'min(320px, calc(100vw - 32px))', borderRadius: '6px' }
    }
  }
}
</script>

<style scoped>
.form-action-hint {
  display: inline-flex;
  cursor: not-allowed;
}
.form-action-hint > button {
  pointer-events: none;
}
</style>
