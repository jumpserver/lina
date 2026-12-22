<template>
  <span
    v-if="showToggle || showRefresh || showMenu"
    class="x-tree__root-actions"
    title=""
    @click.stop
    @pointerdown.stop
    @mousedown.stop
    @dblclick.stop
    @keydown.enter.stop
    @keydown.space.stop
    @dragstart.stop.prevent
  >
    <el-tooltip
      v-if="showMenu"
      v-bind="tooltipProps"
      :disabled="$hideButtonTooltips || menuVisible"
      :content="$t('MoreActions')"
    >
      <button
        class="x-tree__node-menu-trigger"
        type="button"
        :aria-label="$t('MoreActions')"
        aria-haspopup="menu"
        :aria-expanded="menuVisible"
        @mousedown.left.prevent
        @click="$emit('menu-click', $event)"
      >
        <svg-icon icon-class="action-more" />
      </button>
    </el-tooltip>
    <el-tooltip
      v-if="showToggle"
      :disabled="$hideButtonTooltips"
      :content="toggleLabel"
      v-bind="tooltipProps"
    >
      <button
        class="x-tree__root-toggle"
        :aria-label="toggleLabel"
        :disabled="loading"
        type="button"
        @click="$emit('command', expanded ? 'collapse' : 'expand-root')"
      >
        <svg-icon :icon-class="expanded ? 'tree-collapse-all' : 'tree-expand-all'" />
      </button>
    </el-tooltip>
    <el-tooltip
      v-if="showRefresh"
      :disabled="$hideButtonTooltips"
      :content="$t('TreeActionRefreshNode')"
      v-bind="tooltipProps"
    >
      <button
        class="x-tree__root-refresh"
        :aria-label="$t('TreeActionRefreshNode')"
        :disabled="loading"
        type="button"
        @click="$emit('command', 'refresh')"
      >
        <svg-icon icon-class="list-refresh" />
      </button>
    </el-tooltip>
  </span>
</template>

<script>
const tooltipProps = {
  showAfter: 350,
  hideAfter: 0,
  triggerKeys: [],
  enterable: false,
  persistent: false,
  placement: 'top'
}

export default {
  props: {
    hasBranches: Boolean,
    expanded: Boolean,
    showRefresh: Boolean,
    showMenu: Boolean,
    menuVisible: Boolean,
    loading: Boolean
  },
  emits: ['command', 'menu-click'],
  setup() {
    return { tooltipProps }
  },
  computed: {
    showToggle() {
      return this.hasBranches && (this.expanded || !this.$store.getters.currentOrgIsRoot)
    },
    toggleLabel() {
      return this.expanded ? this.$t('TreeActionCollapseAll') : this.$t('TreeActionExpandRoot')
    }
  }
}
</script>

<style lang="scss" scoped>
.x-tree__root-actions {
  // Align row actions with the last toolbar button.
  --action-size: 22px;
  --action-scrollbar-offset: var(--x-tree-scrollbar-width, 0px);
  --action-inset: calc(
    var(--x-tree-toolbar-padding-inline, 8px) - var(--x-tree-body-inline-padding, 6px) +
      (var(--tree-tool-size) - var(--action-size)) / 2 - var(--action-scrollbar-offset)
  );
  position: sticky;
  right: var(--action-inset);
  display: var(--row-action-display, none);
  flex: none;
  align-items: center;
  padding-left: var(--tree-row-action-gap);
  margin-right: calc(var(--action-inset) - var(--x-tree-row-padding-right, 0px));

  // Keep the refresh hover surface equally inset when a scrollbar narrows the row.
  &:has(.x-tree__root-refresh) {
    --action-scrollbar-offset: 0px;
  }

  // When the tree has to scroll horizontally, keep the actions clear of the count.
  .x-tree__node & {
    position: static;
  }

  // Only Refresh belongs to the whole node area. Other actions need their own row.
  :is(.x-tree__body, .z-tree__body):hover &:has(.x-tree__root-refresh) {
    display: inline-flex;
  }

  .x-tree__root-toggle,
  .x-tree__node-menu-trigger {
    display: var(--row-action-display, none);
  }

  .is-keyboard-hover &,
  .z-tree__body:focus-within:not(:has(:focus:not(:focus-visible))) &,
  &:has(:focus-visible, [aria-expanded='true']),
  .x-tree__header-actions & {
    --row-action-display: inline-flex;
  }

  @media (hover: hover) {
    // A zTree li also contains its descendants. Match only the row's own controls.
    .x-tree__viewport:not(.is-keyboard) .el-tree-node__content:hover &,
    .ztree li:has(> :is(a, span):hover) > & {
      --row-action-display: inline-flex;
    }
  }

  @media (hover: none) {
    &:has(.x-tree__root-refresh, .x-tree__root-toggle),
    .x-tree__root-toggle {
      display: inline-flex;
    }
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--action-size);
    height: var(--action-size);
    padding: 0;
    // Inset the hover surface without shrinking the click target.
    border: 2px solid transparent;
    border-radius: 6px;
    color: var(--tree-muted-color);
    background: transparent;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: var(--tree-hover-bg) padding-box;
      color: var(--el-text-color-primary);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  }

  .svg-icon {
    width: 10px;
    height: 10px;
    margin: 0;
  }

  // The refresh SVG has more internal padding than the collapse chevrons.
  :is(.x-tree__body, .z-tree__body) & .x-tree__root-refresh .svg-icon {
    --refresh-stroke-width: 1.8;
    width: 12px;
    height: 12px;
  }

  .x-tree__node-menu-trigger .svg-icon {
    width: 12px;
    height: 12px;
    transform: rotate(90deg);
  }

  @media (any-pointer: coarse), (hover: none), (max-width: 767px) {
    .el-tree-node.is-current > .el-tree-node__content &:has(.x-tree__node-menu-trigger) {
      --row-action-display: inline-flex;
      background: var(--tree-active-bg);

      .x-tree__node-menu-trigger {
        position: relative;
        color: var(--tree-active-color);

        // Match the refresh icon visually while accepting taps across the row height.
        &::after {
          content: '';
          position: absolute;
          width: var(--action-size);
          height: var(--x-tree-row-height);
        }
      }
    }
  }

  .x-tree__header-actions & {
    position: static;
    padding-left: 0;
    gap: 2px;
    margin: 0 4px 0 0;

    button {
      width: var(--tree-tool-size);
      height: var(--tree-tool-size);
      border: 0;
      border-radius: var(--list-corner-radius, 4px);
    }

    .svg-icon {
      width: var(--table-tool-icon-size);
      height: var(--table-tool-icon-size);
    }
  }
}
</style>
