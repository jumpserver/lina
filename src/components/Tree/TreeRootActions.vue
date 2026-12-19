<template>
  <span
    v-if="showToggle || showRefresh || showMenu"
    class="x-tree__root-actions"
    :class="{ 'is-menu-only': !showToggle && !showRefresh }"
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
      v-if="showToggle"
      :disabled="$hideButtonTooltips"
      :content="toggleLabel"
      :show-after="350"
      :trigger-keys="[]"
      :enterable="false"
      placement="top"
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
      :show-after="350"
      :trigger-keys="[]"
      :enterable="false"
      placement="top"
    >
      <button
        :aria-label="$t('TreeActionRefreshNode')"
        :disabled="loading"
        type="button"
        @click="$emit('command', 'refresh')"
      >
        <svg-icon icon-class="list-refresh" />
      </button>
    </el-tooltip>
    <button
      v-if="showMenu"
      class="x-tree__node-menu-trigger"
      type="button"
      :aria-label="$t('MoreActions')"
      aria-haspopup="menu"
      :aria-expanded="menuVisible"
      @click="$emit('menu-click', $event)"
      @contextmenu.stop.prevent
    >
      <svg-icon icon-class="action-more" />
    </button>
  </span>
</template>

<script>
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
  // Center the compact refresh button under the last toolbar button.
  --action-size: 22px;
  --action-inset: calc(
    var(--x-tree-toolbar-padding-inline, 8px) - var(--x-tree-body-inline-padding, 6px) +
      (var(--tree-tool-size) - var(--action-size)) / 2 - var(--x-tree-scrollbar-width, 0px)
  );
  position: sticky;
  right: var(--action-inset);
  display: flex;
  flex: none;
  align-items: center;
  margin-left: 4px;
  margin-right: calc(var(--action-inset) - var(--x-tree-row-padding-right, 0px));
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.12s ease;

  :is(.x-tree__body, .z-tree__body) & {
    --refresh-stroke-width: 2.2;
  }

  // Limit mouse activation to the scrolling node area, excluding the header and search.
  :is(.x-tree__body, .z-tree__body):hover &,
  .is-keyboard-hover &,
  &:has(:focus-visible),
  .x-tree__header-actions & {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: none) {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: hover) {
    // A zTree li also contains its descendants. Match only the row's own controls.
    .el-tree-node__content:not(:hover, .is-keyboard-hover) &,
    .ztree li:not(:has(> :is(a, span):hover)) > & {
      .x-tree__root-toggle:not(:focus-visible) {
        opacity: 0;
        pointer-events: none;
      }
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
    transition: opacity 0.12s ease;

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

  &.is-menu-only,
  .x-tree__node-menu-trigger {
    display: none;
  }

  @media (any-pointer: coarse), (hover: none), (max-width: 767px) {
    &:has(.x-tree__node-menu-trigger) {
      display: flex;
      opacity: 1;
      pointer-events: auto;
      background: var(--tree-active-bg);
    }

    .x-tree__node-menu-trigger {
      position: relative;
      display: inline-flex;
      color: var(--tree-active-color);

      // Match the refresh icon visually while accepting taps across the row height.
      &::after {
        content: '';
        position: absolute;
        width: var(--action-size);
        height: var(--x-tree-row-height);
      }

      .svg-icon {
        transform: rotate(90deg);
      }
    }
  }

  .x-tree__header-actions & {
    position: static;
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
