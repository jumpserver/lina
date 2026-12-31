<template>
  <button
    type="button"
    tabindex="0"
    class="tree-sidebar-toggle"
    :aria-expanded="expanded"
    aria-keyshortcuts="C"
    :aria-label="expanded ? $t('TreeSidebarCollapse') : $t('TreeSidebarExpand')"
  >
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
    >
      <rect x="1.25" y="1.25" width="13.5" height="13.5" rx="1.75" />
      <path d="M6 2v12" />
      <path
        :d="expanded ? 'M11.5 5.25 9 8 11.5 10.75' : 'M9 5.25 11.5 8 9 10.75'"
        class="tree-toggle__arrow"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </button>
</template>

<script setup>
defineProps({ expanded: Boolean })
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.tree-sidebar-toggle {
  --toggle-size: var(--table-tool-size, 30px);
  --toggle-icon-color: var(--tree-muted-color, var(--el-text-color-regular));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: var(--toggle-size);
  height: var(--toggle-size);
  padding: 0;
  border: 0;
  border-radius: 5px;
  color: var(--toggle-icon-color);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.15s;

  > svg {
    width: var(--table-tool-icon-size);
    height: var(--table-tool-icon-size);
  }

  .tree-toggle__arrow {
    opacity: 0;
    transition: opacity 0.12s;
  }

  &:hover,
  &:focus-visible:not([data-shortcut-focus]) {
    --toggle-icon-color: var(--el-text-color-primary);
    background-color: var(--tree-hover-bg);
  }

  &:hover .tree-toggle__arrow,
  &[aria-expanded='true']:focus-visible:not([data-shortcut-focus]) .tree-toggle__arrow {
    opacity: 1;
  }

  &.tree-toggle {
    @include mixin.table-action-button;

    --el-button-hover-text-color: var(--toggle-icon-color);
    border: 1px solid var(--el-button-border-color);
    border-radius: var(--list-corner-radius, 4px);
    background-color: var(--el-button-bg-color);
    transition:
      background-color 0.1s,
      border-color 0.1s;

    // Returning focus with the tree shortcut should not leave a hover highlight.
    &[data-shortcut-focus]:not(:hover, :active) {
      --el-button-hover-bg-color: var(--el-button-bg-color);
      --el-button-hover-border-color: var(--el-button-border-color);
    }

    &:active {
      background-image: var(--button-pressed-overlay);
      transition-duration: 0s;
    }
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
  }

  &[data-shortcut-focus]:focus {
    outline: none;
  }
}
</style>
