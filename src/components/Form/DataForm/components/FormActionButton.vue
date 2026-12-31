<template>
  <span
    v-if="reason"
    v-button-tooltip="reason"
    class="form-action-hint"
    tabindex="0"
    :aria-label="reason"
  >
    <el-button v-bind="$attrs" disabled :title="undefined"><slot /></el-button>
  </span>
  <el-button
    v-else
    v-bind="$attrs"
    v-button-tooltip="$attrs.title"
    :title="undefined"
    :data-action-hint="$attrs.title"
  >
    <slot />
  </el-button>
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
