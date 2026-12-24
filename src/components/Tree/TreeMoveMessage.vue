<template>
  <span
    class="x-tree__move-actions"
    role="group"
    :aria-label="$t('NodeMoveConfirmMessage', { src, dst })"
    :aria-busy="submitting"
    title=""
    @click.stop
    @mousedown.stop
    @pointerdown.stop
    @dblclick.stop
  >
    <button
      v-button-tooltip="{ content: $t('Cancel'), shortcut: 'Esc' }"
      class="x-tree__move-cancel"
      type="button"
      aria-keyshortcuts="Escape"
      :aria-label="$t('Cancel')"
      :disabled="submitting"
      @click="$emit('cancel')"
    >
      <svg-icon icon-class="tree-move-cancel" aria-hidden="true" />
    </button>
    <button
      v-button-tooltip="{
        content: [
          { label: $t('NodeMoveConfirmTitle'), value: src, suffix: srcAmount },
          { label: $t('NodeMoveTargetLabel'), value: dst, suffix: dstAmount }
        ]
      }"
      class="x-tree__move-confirm"
      type="button"
      :aria-label="$t('Confirm')"
      :disabled="submitting"
      @click="$emit('confirm')"
    >
      <svg-icon icon-class="tree-move-confirm" aria-hidden="true" />
    </button>
  </span>
</template>

<script setup>
defineProps({
  src: { type: String, required: true },
  dst: { type: String, required: true },
  srcAmount: { type: String, default: '' },
  dstAmount: { type: String, default: '' },
  submitting: Boolean
})
defineEmits(['confirm', 'cancel'])
</script>

<style lang="scss" scoped>
.x-tree__move-actions {
  display: inline-flex;
  flex: none;
  align-items: center;
  margin: 0 calc(5px - var(--x-tree-row-padding-right)) 0 6px;

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 6px;
    background: var(--tree-hover-bg) padding-box;
    color: var(--tree-muted-color);
    cursor: pointer;

    &.x-tree__move-confirm {
      color: var(--el-color-primary);
    }

    &:hover:enabled {
      background: color-mix(in srgb, var(--dropdown-pressed-bg) 70%, transparent) padding-box;
    }

    &:active:enabled {
      background: var(--dropdown-pressed-bg) padding-box;
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }

    &:disabled {
      opacity: 0.5;
      cursor: progress;
    }
  }

  .svg-icon {
    width: 12px;
    height: 12px;
    margin: 0;
  }
}
</style>
