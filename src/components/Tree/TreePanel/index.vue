<template>
  <div
    :class="[
      {
        'has-header': showHeader,
        'is-bordered': bordered,
        'is-fill-height': fillHeight
      },
      $attrs.class
    ]"
    :style="$attrs.style"
    class="tree-panel"
  >
    <div v-if="showHeader && !useToolbar" class="tree-panel__header tree-view-header">
      <slot name="header">
        <i v-if="icon" :class="icon" aria-hidden="true" class="tree-panel__header-icon" />
        <span class="tree-panel__header-title">{{ title }}</span>
      </slot>
    </div>

    <slot>
      <component :is="component" v-bind="treeAttrs" ref="AutoDataZTree" class="tree-panel__tree">
        <template v-if="useToolbar" #tree-header>
          <slot name="header" />
        </template>
        <template v-if="$slots['toolbar-prepend']" #toolbar-prepend="slotProps">
          <slot name="toolbar-prepend" v-bind="slotProps" />
        </template>
        <template v-if="$slots['tools-menu']" #tools-menu="slotProps">
          <slot name="tools-menu" v-bind="slotProps" />
        </template>
        <template v-if="$slots['node-icon']" #node-icon="slotProps">
          <slot name="node-icon" v-bind="slotProps" />
        </template>
        <template v-if="$slots['node-actions']" #node-actions="slotProps">
          <slot name="node-actions" v-bind="slotProps" />
        </template>
        <template v-if="$slots.rMenu" #rMenu="slotProps">
          <slot name="rMenu" v-bind="slotProps" />
        </template>
      </component>
    </slot>
  </div>
</template>

<script>
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import XTree from '@/components/Tree/XTree/index.vue'

export default {
  name: 'TreePanel',
  components: { XTree },
  inheritAttrs: false,
  props: {
    component: {
      type: [String, Object],
      default: 'XTree'
    },
    setting: {
      type: Object,
      default: () => ({})
    },
    title: {
      type: String,
      default: ''
    },
    icon: {
      type: String,
      default: 'fa-solid fa-tree'
    },
    showHeader: {
      type: Boolean,
      default: true
    },
    headerActions: {
      type: Boolean,
      default: true
    },
    bordered: {
      type: Boolean,
      default: false
    },
    fillHeight: {
      type: Boolean,
      default: false
    }
  },
  computed: {
    useToolbar() {
      return this.showHeader && this.headerActions && !!this.$slots.header
    },
    treeAttrs() {
      const attrs = { ...this.$attrs }
      delete attrs.class
      delete attrs.style
      // Plain form trees need Element Plus checkbox propagation and native event payloads.
      return this.component === 'el-tree'
        ? { icon: TreeChevron, indent: 10, ...attrs }
        : { ...attrs, setting: this.setting }
    }
  },
  methods: {
    getTree() {
      return this.$refs.AutoDataZTree
    },
    hideRMenu() {
      return this.getTree()?.hideRMenu?.()
    },
    refresh() {
      return this.getTree()?.refresh?.()
    },
    getSelectedNodes() {
      return this.getTree()?.getSelectedNodes?.() || []
    },
    getNodes() {
      return this.getTree()?.getNodes?.() || []
    },
    getAllNodes() {
      const tree = this.getTree()
      return tree?.getAllNodes?.() || tree?.getNodes?.() || []
    },
    getExpandedKeys() {
      return this.getTree()?.getExpandedKeys?.() || []
    },
    getNodePath(id) {
      return this.getTree()?.getNodePath?.(id) || []
    },
    setExpandedKeys(keys) {
      return this.getTree()?.setExpandedKeys?.(keys)
    },
    expandAll() {
      return this.getTree()?.expandAll?.()
    },
    collapseAll() {
      return this.getTree()?.collapseAll?.()
    },
    expandToNode(id) {
      return this.getTree()?.expandToNode?.(id)
    },
    getTreeSnapshot() {
      return this.getTree()?.getTreeSnapshot?.()
    },
    selectNode(node) {
      return this.getTree()?.selectNode?.(node)
    },
    clearSelection() {
      return this.getTree()?.clearSelection?.()
    },
    refreshAssetRelationAmounts(nodeIds) {
      return this.getTree()?.refreshAssetRelationAmounts?.(nodeIds)
    },
    reloadVisibleMetrics(options) {
      return this.getTree()?.reloadVisibleMetrics?.(options)
    },
    invalidateNormalMetrics() {
      return this.getTree()?.invalidateNormalMetrics?.()
    },
    setNodeMetric(id, amount) {
      return this.getTree()?.setNodeMetric?.(id, amount)
    },
    setPermissionScope(scope) {
      return this.getTree()?.setPermissionScope?.(scope)
    },
    showOnlyNodes(nodeIds, options) {
      return this.getTree()?.showOnlyNodes?.(nodeIds, options)
    },
    restoreAllNodes() {
      return this.getTree()?.restoreAllNodes?.()
    }
  }
}
</script>

<style lang="scss" scoped>
.tree-panel {
  --tree-row-height: 28px;
  --tree-indent: 10px;
  width: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--el-bg-color, #fff);

  &.is-bordered {
    border: 1px solid var(--panel-border-color, var(--el-border-color));
    border-radius: var(--el-card-border-radius, 4px);
    overflow: hidden;
  }

  &.is-fill-height {
    height: 100%;
    min-height: 0;

    > .tree-panel__tree {
      flex: 1 1 auto;
      height: auto;
      min-height: 0;
    }
  }
}

.tree-panel__header {
  box-sizing: border-box;
  display: flex;
  flex: none;
  align-items: center;
  height: var(--tree-table-header-height, 42px);
  padding: 0 10px;
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
  background: var(--el-bg-color, #fff);
}

.tree-panel__header-icon {
  flex: none;
  width: 14px;
  margin-right: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}

.tree-panel__header-title {
  overflow: hidden;
  color: var(--tree-text-color);
  font: 400 var(--tree-title-size)/1.5 var(--tree-font-family);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-panel__tree.el-tree {
  --el-tree-node-hover-bg-color: var(--tree-hover-bg);
  font: 400 var(--tree-font-size)/1.5 var(--tree-font-family);
  color: var(--tree-text-color);
  background-color: transparent;

  :deep(.el-tree-node__content) {
    height: var(--tree-row-height);
    border-radius: var(--list-corner-radius, 4px);
    min-width: 0;
    line-height: 1.4;
  }

  :deep(.el-tree-node__content > span:last-child) {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  :deep(.el-tree-node__expand-icon) {
    font-size: 8px;
    padding: 8px;
    color: var(--tree-chevron-color);
    &.is-leaf {
      visibility: hidden;
    }
  }

  :deep(.el-tree-node:focus-visible > .el-tree-node__content) {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }

  :deep(.el-tree-node.is-current > .el-tree-node__content) {
    color: var(--tree-active-color);
    background-color: var(--tree-active-bg);
  }

  :deep(.el-tree-node__label) {
    color: inherit;
  }
}
</style>
