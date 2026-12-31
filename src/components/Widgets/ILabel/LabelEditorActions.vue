<template>
  <button
    v-if="showCancel"
    type="button"
    class="label-editor__action"
    :aria-label="$t('Cancel')"
    v-button-tooltip="{ content: $t('Cancel'), shortcut: 'Esc' }"
    :disabled="busy"
    @click="$emit('cancel')"
  >
    <el-icon aria-hidden="true"><Close /></el-icon>
  </button>
  <button
    type="submit"
    class="label-editor__action label-editor__submit"
    :aria-label="submitLabel"
    v-button-tooltip="{ content: submitLabel, shortcut: 'Enter' }"
    :disabled="busy || disabled"
  >
    <el-icon v-if="busy" class="is-loading" aria-hidden="true"><Loading /></el-icon>
    <svg-icon v-else icon-class="tree-check" aria-hidden="true" />
  </button>
</template>
<script setup>
defineProps({
  showCancel: { type: Boolean, default: true },
  busy: Boolean,
  disabled: Boolean,
  submitLabel: { type: String, required: true }
})
defineEmits(['cancel'])
</script>
<style lang="scss" scoped>
.label-editor {
  &__action {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--label-action-size, 26px);
    height: var(--label-action-size, 26px);
    padding: 0;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    font-size: var(--label-action-icon-size, 16px);
    background: var(--label-action-bg, var(--el-fill-color));
    color: var(--el-text-color-regular);
    cursor: pointer;

    &:enabled:hover,
    &:focus-visible {
      background: var(--el-fill-color-dark);
      color: var(--el-text-color-primary);
    }
    &:disabled {
      color: var(--el-text-color-disabled);
      cursor: not-allowed;
    }
  }
  &__action[type='button'] {
    margin-inline-start: auto;
  }
  &__submit:enabled {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    &:hover,
    &:focus-visible {
      background: var(--el-color-primary-light-8);
    }
  }
}
</style>
