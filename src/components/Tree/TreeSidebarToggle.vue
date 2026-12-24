<template>
  <button
    type="button"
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
.tree-sidebar-toggle {
  --toggle-size: var(--table-tool-size, 30px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: var(--toggle-size);
  height: var(--toggle-size);
  padding: 0;
  border: 0;
  border-radius: 5px;
  color: var(--tree-muted-color, var(--el-text-color-regular));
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
  &:focus-visible:not(.is-shortcut-focus) {
    color: var(--el-text-color-primary);
    background-color: var(--tree-hover-bg);
  }

  &:hover .tree-toggle__arrow,
  &[aria-expanded='true']:focus-visible .tree-toggle__arrow {
    opacity: 1;
  }

  &.tree-toggle {
    border: 1px solid var(--table-control-border-color);
    border-radius: var(--list-corner-radius, 4px);
    color: var(--el-text-color-primary);
    background-color: var(--panel-background-color, var(--el-bg-color));

    &:hover,
    &:active {
      background-color: var(--table-tool-hover-bg, var(--el-fill-color-darker));
    }

    &:active {
      background-image: var(--button-pressed-overlay);
      transition-duration: 0s;
    }
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
  }

  &.is-shortcut-focus:focus {
    outline: none;
  }
}
</style>
