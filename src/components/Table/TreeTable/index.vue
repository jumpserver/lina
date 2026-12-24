<template>
  <div
    v-bind="rootAttrs"
    ref="treeTableContent"
    :class="{
      'is-resizing': resizing,
      'has-tree-list': component === 'TabTree',
      'is-tree-overlay': useTreeOverlay
    }"
    class="tree-table-content"
  >
    <Teleport
      v-if="mountTree && (!treeVisible || (narrowView && toolbarTarget))"
      :to="toolbarTarget || 'body'"
      :disabled="!toolbarTarget"
    >
      <span
        v-button-tooltip:bottom-start="
          treeVisible ? $t('TreeSidebarCollapse') : $t('TreeSidebarExpand')
        "
        class="tree-toggle-host"
        :inert="treeMoveLocked || undefined"
        :class="{ 'is-expanded': treeVisible }"
      >
        <TreeSidebarToggle
          ref="sidebarToggle"
          :expanded="treeVisible"
          class="tree-toggle"
          :class="{ 'is-shortcut-focus': expandShortcutFocus }"
          @blur="expandShortcutFocus = false"
          @click.stop="toggleSidebar"
        />
      </span>
    </Teleport>
    <div
      v-show="mountTree && treeVisible"
      ref="treePanel"
      data-tooltip-boundary
      :style="leftStyle"
      class="left"
      @keydown.esc="dismissTreeOverlay"
    >
      <component
        v-if="mountTree"
        v-bind="treeTabConfig"
        :is="component"
        ref="AutoDataZTree"
        :setting="resolvedTreeSetting"
        class="auto-data-ztree"
        @tree-init-finish="handleTreeInitFinish"
        @url-change="handleUrlChange"
        v-on="forwardedListeners"
      >
        <template #rMenu="slotProps">
          <slot name="rMenu" v-bind="slotProps" />
        </template>
      </component>
    </div>
    <button
      v-if="treeOverlayOpen"
      type="button"
      class="tree-overlay-dismiss"
      :disabled="treeMoveLocked"
      :aria-label="$t('TreeSidebarCollapse')"
      @click.stop="dismissTreeOverlay"
      @keydown.esc="dismissTreeOverlay"
    />
    <div
      v-else-if="mountTree && treeVisible"
      class="tree-resizer"
      :inert="treeMoveLocked || undefined"
      role="separator"
      aria-orientation="vertical"
      :aria-valuenow="leftWidth"
      tabindex="0"
      @keydown.enter.prevent="expandTreeToFit"
      @keydown.left.prevent="resizeByKeyboard(-16)"
      @keydown.right.prevent="resizeByKeyboard(16)"
    >
      <span class="tree-resize-handle" @dblclick="expandTreeToFit" @pointerdown="startResize" />
    </div>
    <div
      ref="tableColumn"
      class="right"
      data-tooltip-boundary
      :inert="treeOverlayOpen || undefined"
    >
      <div class="transition-box">
        <slot name="table">
          <ListTable
            ref="ListTable"
            :fill-height="fillHeight"
            :header-actions="headerActions"
            :quick-filters="quickFilters"
            :quick-summary="quickSummary"
            :table-config="iTableConfig"
            :create-drawer="createDrawer"
            v-on="forwardedListeners"
          >
            <template v-if="$slots['search-after']" #search-after>
              <slot name="search-after" />
            </template>
          </ListTable>
        </slot>
      </div>
    </div>
  </div>
</template>

<script>
import IBox from '@/components/Common/IBox/index.vue'
import Dialog from '@/components/Dialog/index.vue'
import ListTable from '@/components/Table/DrawerListTable/index.vue'
import FileTree from '@/components/Table/TreeTable/components/FileTree.vue'
import TreeSidebarToggle from '@/components/Tree/TreeSidebarToggle.vue'
import AutoDataZTree from '@/components/Tree/AutoDataZTree/index.vue'
import { setUrlParam } from '@/utils/common/index'
import { omitVueListeners, pickVueListeners } from '@/utils/vue'
import TabTree from '../TabTree/index.vue'

// Portrait tablets keep the tree beside the list with the navigation icons visible.
const TREE_NARROW_VIEW = '(max-width: 719px)'
const DEFAULT_TREE_WIDTH_RATIO = 0.236
const DEFAULT_TREE_MIN_WIDTH = 240
const TREE_MAX_WIDTH = 620
const TABLE_MIN_WIDTH = 480
const TREE_FIT_MIN_WIDTH = 180
const TREE_CONTENT_HORIZONTAL_PADDING = 20
const TREE_CONTENT_COMFORT_GAP = 16
const TREE_HEADER_GAP = 8

function buildInitialTableConfig(tableConfig, routeQuery = {}) {
  const config = { ...tableConfig }
  let url = config.url || ''

  if (!url) {
    return config
  }
  if (routeQuery.asset) {
    url = setUrlParam(url, 'asset', routeQuery.asset)
  }
  if (routeQuery.node) {
    url = setUrlParam(url, 'node', routeQuery.node)
  }

  return { ...config, url }
}

export default {
  name: 'TreeTable',
  components: {
    ListTable,
    AutoDataZTree,
    TreeSidebarToggle,
    FileTree,
    TabTree,
    IBox,
    Dialog
  },
  inheritAttrs: false,
  props: {
    ...ListTable.props,
    listSearch: { type: Object, default: null },
    mobileTreeOverlay: Boolean,
    fillHeight: {
      type: Boolean,
      default: false
    },
    treeSetting: {
      type: Object,
      default: () => AutoDataZTree.props.setting.default()
    },
    showTree: {
      type: Boolean,
      default: true
    },
    mountTree: {
      type: Boolean,
      default: true
    },
    // 默认引用的Tree组件
    component: {
      type: String,
      default: () => 'AutoDataZTree'
    },
    treeTabConfig: {
      type: Object,
      default: () => ({})
    },
    treeWidth: {
      type: String,
      default: () => '23.6%'
    },
    treeMinWidth: {
      type: Number,
      default: DEFAULT_TREE_MIN_WIDTH
    },
    treeInitialMaxWidth: {
      type: Number,
      default: TREE_MAX_WIDTH
    },
    autoFitTreeWidth: {
      type: Boolean,
      default: false
    },
    quickFilters: {
      type: Array,
      default: null
    },
    quickSummary: {
      type: Array,
      default: null
    },
    headerActions: {
      type: Object,
      default: () => ({})
    },
    title: {
      type: String,
      default: ''
    }
  },
  provide() {
    return {
      treeListSearch: this.listSearch,
      refreshTreeList: this.refreshTreeList,
      registerTreeToolbar: this.registerTreeToolbar,
      // The right-hand list may be supplied through the table slot.
      isTreeTableUrl: (url) => url === this.iTableConfig.url,
      // Trees in the right column or its dialogs don't control this sidebar.
      getTreeSidebarAction: (owner) => {
        if (!this.$refs.treePanel?.contains(owner)) return null
        return {
          toggle: this.toggleSidebar,
          onNodeClick: this.dismissTreeOverlay,
          setMoveLocked: (locked) => {
            this.treeMoveLocked = locked
          },
          // The toolbar stays mounted behind v-show when the sidebar is collapsed.
          getTrigger: () => (this.treeVisible ? owner : this.$refs.sidebarToggle?.$el)
        }
      }
    }
  },
  data() {
    const narrowView = window.matchMedia(TREE_NARROW_VIEW).matches
    return {
      // The table must receive its final URL before its children mount. Updating
      // it from mounted() caused AutoDataSearch and AutoDataTable to initialise
      // once with the base URL and once again with empty asset/node parameters.
      iTableConfig: buildInitialTableConfig(this.tableConfig, this.$route.query),
      iShowTree: this.showTree,
      treeMoveLocked: false,
      narrowView,
      compactTree: false,
      autoCollapsed: narrowView,
      expandShortcutFocus: false,
      toolbarTarget: null,
      leftWidth: null,
      resizing: false,
      resizeStartX: 0,
      resizeStartWidth: 0,
      treeFitFrame: null
    }
  },
  computed: {
    resolvedTreeSetting() {
      if (
        this.component === 'AutoDataZTree' &&
        this.title &&
        !this.treeSetting?.customTreeHeaderName
      ) {
        return { ...this.treeSetting, customTreeHeaderName: this.title }
      }
      return this.treeSetting
    },
    treeVisible() {
      return this.treeMoveLocked || (this.iShowTree && !this.autoCollapsed)
    },
    useTreeOverlay() {
      return this.mobileTreeOverlay && this.narrowView
    },
    treeOverlayOpen() {
      return this.useTreeOverlay && this.mountTree && this.treeVisible
    },
    leftStyle() {
      if (this.useTreeOverlay) return
      return {
        width: this.leftWidth === null ? this.treeWidth : `${this.leftWidth}px`
      }
    },
    rootAttrs() {
      return omitVueListeners(this.$attrs)
    },
    forwardedListeners() {
      return pickVueListeners(this.$attrs)
    }
  },
  watch: {
    treeVisible(visible) {
      if (!visible) {
        this.stopResize()
        this.hideRMenu()
      }
    },
    showTree(val) {
      this.iShowTree = val
    }
  },
  mounted() {
    this.treeMedia = window.matchMedia(TREE_NARROW_VIEW)
    this.treeMedia.addEventListener('change', this.handleTreeBreakpoint)
    this.$nextTick(this.initializeTreeWidth)
  },
  beforeUnmount() {
    this.treeMedia.removeEventListener('change', this.handleTreeBreakpoint)
    this.stopResize()
    if (this.treeFitFrame !== null) {
      window.cancelAnimationFrame(this.treeFitFrame)
    }
  },
  methods: {
    registerTreeToolbar(toolbar, onTreeToggle) {
      // A list passed through the table slot can mount after the tree.
      if (
        !this.$refs.tableColumn?.contains(toolbar) ||
        toolbar.closest('.tree-table-content') !== this.$refs.treeTableContent
      ) {
        return
      }
      this.toolbarTarget = toolbar
      this.onToolbarTreeToggle = onTreeToggle
      return {
        container: this.$refs.treeTableContent,
        expandedWidth: () => {
          if (!this.mountTree || !this.showTree || !this.leftWidth) return 0
          // Keep the expanded width while hidden. Moving the menu in the middle
          // of a drag would pull the splitter out from under the pointer.
          const width = this.resizing ? this.resizeStartWidth : this.leftWidth
          const style = getComputedStyle(this.$refs.treeTableContent)
          return width + parseFloat(style.getPropertyValue('--tree-resizer-width'))
        },
        fit: (compact) => {
          if (this.compactTree === compact) return false
          this.compactTree = compact
          // A manual reopen or drag wins until the next breakpoint crossing.
          if (this.narrowView || this.resizing) return false
          const visible = this.treeVisible
          this.autoCollapsed = compact
          return visible !== this.treeVisible
        },
        release: () => {
          if (this.toolbarTarget !== toolbar) return
          this.toolbarTarget = null
          this.onToolbarTreeToggle = null
        }
      }
    },
    handleTreeBreakpoint(event) {
      this.narrowView = event.matches
      this.autoCollapsed = event.matches || this.compactTree
      if (!event.matches && this.leftWidth === null) this.$nextTick(this.initializeTreeWidth)
    },
    getConfiguredTreeWidth(containerWidth) {
      const configuredWidth = String(this.treeWidth).trim()
      const parsedWidth = Number.parseFloat(configuredWidth)
      const width = configuredWidth.endsWith('%')
        ? (containerWidth * parsedWidth) / 100
        : parsedWidth
      return Number.isFinite(width) ? width : containerWidth * DEFAULT_TREE_WIDTH_RATIO
    },
    initializeTreeWidth() {
      if (this.useTreeOverlay) return
      const containerWidth = this.$refs.treeTableContent?.clientWidth || 0
      if (!containerWidth) {
        return
      }
      const configuredWidth = Math.min(
        this.getConfiguredTreeWidth(containerWidth),
        this.treeInitialMaxWidth
      )
      this.leftWidth = this.clampTreeWidth(configuredWidth)
    },
    clampTreeWidth(width, minimumWidth = this.treeMinWidth) {
      const containerWidth = this.$refs.treeTableContent?.clientWidth || 0
      const minWidth = Math.min(minimumWidth, containerWidth * 0.4)
      const maxWidth = Math.max(
        minWidth,
        Math.min(TREE_MAX_WIDTH, containerWidth - TABLE_MIN_WIDTH)
      )
      return Math.round(Math.min(Math.max(width, minWidth), maxWidth))
    },
    startResize(event) {
      if (!this.treeVisible || event.button !== 0) {
        return
      }
      this.resizing = true
      this.resizeStartX = event.clientX
      this.resizeStartWidth = this.leftWidth || this.$refs.treePanel?.offsetWidth || 0
      document.addEventListener('pointermove', this.handleResize)
      document.addEventListener('pointerup', this.stopResize)
      document.addEventListener('pointercancel', this.stopResize)
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    },
    handleResize(event) {
      if (!this.resizing) {
        return
      }
      const delta = event.clientX - this.resizeStartX
      this.leftWidth = delta
        ? this.clampTreeWidth(this.resizeStartWidth + delta)
        : this.resizeStartWidth
    },
    stopResize(event) {
      if (!this.resizing) {
        return
      }
      // A quick release may arrive before the last pointermove.
      if (event?.type === 'pointerup') this.handleResize(event)
      this.resizing = false
      document.removeEventListener('pointermove', this.handleResize)
      document.removeEventListener('pointerup', this.stopResize)
      document.removeEventListener('pointercancel', this.stopResize)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    },
    resizeByKeyboard(offset) {
      this.leftWidth = this.clampTreeWidth((this.leftWidth || 0) + offset)
    },
    getTreeScrollElement() {
      const panel = this.$refs.treePanel
      return (
        panel?.querySelector('.el-tree-virtual-list') ||
        panel?.querySelector('.x-tree__viewport, .ztree, .tree-panel__tree.el-tree')
      )
    },
    expandTreeToFit() {
      const viewport = this.getTreeScrollElement()
      if (!viewport?.clientWidth) return

      // Rows share the width of the scrollable area. Ellipsized text overflows
      // its own label, so it isn't included in the viewport's scrollWidth.
      let clipped = 0
      const labels = viewport.querySelectorAll(
        '.x-tree__node-label, .node_name, .el-tree-node__label'
      )
      for (const label of labels) {
        let overflow = label.scrollWidth - label.clientWidth
        // Name and address may both be clipped in a narrow asset row.
        if (label.matches('.is-asset .x-tree__node-label')) {
          for (const part of label.children) {
            overflow += part.scrollWidth - part.clientWidth
          }
        }
        clipped = Math.max(clipped, overflow)
      }
      const extra = viewport.scrollWidth - viewport.clientWidth + clipped
      if (extra <= 0) return

      const width = this.$refs.treePanel.offsetWidth
      const target = this.clampTreeWidth(width + extra + TREE_CONTENT_COMFORT_GAP)
      if (target <= width) return
      this.leftWidth = target
      this.$nextTick(() => {
        viewport.scrollLeft = 0
      })
    },
    fitInitialTreeWidth() {
      const containerWidth = this.$refs.treeTableContent?.clientWidth || 0
      const treePanel = this.$refs.treePanel
      const treeBody = treePanel?.querySelector('.x-tree__body')
      if (!containerWidth) {
        return
      }
      if (!treeBody) {
        this.leftWidth = this.clampTreeWidth(this.getConfiguredTreeWidth(containerWidth))
        return
      }

      const scrollElement = this.getTreeScrollElement() || treeBody
      const bodyRect = scrollElement.getBoundingClientRect()
      const scrollLeft = scrollElement.scrollLeft || 0
      const contentElements = treeBody.querySelectorAll('.x-tree__node-amount, .x-tree__node-label')
      let contentWidth = 0
      contentElements.forEach((element) => {
        const rect = element.getBoundingClientRect()
        if (!rect.width || !rect.height) {
          return
        }
        contentWidth = Math.max(contentWidth, rect.right - bodyRect.left + scrollLeft)
      })

      const treeViewSelector = treePanel.querySelector('.tree-view-selector')
      const headerToggle = treePanel.querySelector('.tree-toolbar > .tree-collapse-trigger')
      const headerActions = treePanel.querySelector('.x-tree__header-actions')
      const headerWidth =
        (headerToggle?.offsetWidth || 0) +
        (treeViewSelector?.scrollWidth || 0) +
        (headerActions?.offsetWidth || 0) +
        TREE_HEADER_GAP
      const minimumFitWidth = Math.max(this.treeMinWidth, TREE_FIT_MIN_WIDTH, headerWidth)
      const preferredWidth = Math.max(
        minimumFitWidth,
        contentWidth + TREE_CONTENT_HORIZONTAL_PADDING + TREE_CONTENT_COMFORT_GAP
      )
      this.leftWidth = this.clampTreeWidth(preferredWidth, minimumFitWidth)

      this.$nextTick(() => {
        scrollElement.scrollLeft = 0
      })
    },
    handleTreeInitFinish(tree) {
      if (this.autoFitTreeWidth && !this.useTreeOverlay) {
        this.$nextTick(() => {
          if (this.treeFitFrame !== null) {
            window.cancelAnimationFrame(this.treeFitFrame)
          }
          this.treeFitFrame = window.requestAnimationFrame(() => {
            this.treeFitFrame = null
            this.fitInitialTreeWidth()
          })
        })
      }
      this.$emit('tree-init-finish', tree)
    },
    toggleSidebar(event) {
      if (this.treeMoveLocked) return
      if (this.treeVisible) this.collapseTreeSidebar(event)
      else this.expandTree(event)
      this.onToolbarTreeToggle?.()
    },
    dismissTreeOverlay(event) {
      if (this.treeMoveLocked || !this.treeOverlayOpen || event.defaultPrevented) return
      if (event.key === 'Escape') event.stopPropagation()
      this.collapseTreeSidebar(event)
    },
    collapseTreeSidebar(event) {
      // C sends a keydown. Enter and Space on the button send a click with detail 0.
      this.expandShortcutFocus = event?.type === 'keydown' || event?.detail === 0
      // Closing a phone overlay should not hide the sidebar after rotation.
      if (this.useTreeOverlay) this.autoCollapsed = true
      else this.iShowTree = false
      if (this.expandShortcutFocus) {
        this.$nextTick(() => this.$refs.sidebarToggle?.$el.focus({ preventScroll: true }))
      }
    },
    expandTree(event) {
      this.iShowTree = true
      this.autoCollapsed = false
      if (event.detail === 0) {
        this.$nextTick(() => {
          this.$refs.treePanel
            ?.querySelector('.tree-settings-trigger, .tree-collapse-trigger')
            ?.focus({ preventScroll: true })
        })
      }
    },
    refreshTreeList({ reloadTable }) {
      const url = this.iTableConfig.url
      const tree = this.$refs.AutoDataZTree?.getTree?.()
      if (tree?.getListSelection && !this.treeMoveLocked) {
        this.$emit('list-refresh', tree.getListSelection())
      }
      // Changing the URL already reloads the table, including a slotted list.
      if (url === this.iTableConfig.url) reloadTable()
    },
    handleUrlChange(url) {
      if (!url || url === this.iTableConfig.url) {
        return
      }
      this.iTableConfig = {
        ...this.iTableConfig,
        url
      }
      this.$emit('urlChange', url)
    },
    hideRMenu() {
      return this.$refs.AutoDataZTree?.hideRMenu?.()
    },
    getSelectedNodes: function () {
      return this.$refs.AutoDataZTree?.getSelectedNodes?.() || []
    },
    getNodes: function () {
      return this.$refs.AutoDataZTree?.getNodes?.() || []
    },
    getAllNodes: function () {
      const tree = this.$refs.AutoDataZTree
      return tree?.getAllNodes?.() || tree?.getNodes?.() || []
    },
    getTreeSnapshot: function () {
      return this.$refs.AutoDataZTree?.getTreeSnapshot?.()
    },
    refreshTreeView(treeName) {
      return this.$refs.AutoDataZTree?.refreshTreeView?.(treeName)
    },
    selectNode: function (node) {
      return this.$refs.AutoDataZTree?.selectNode?.(node)
    },
    refreshAssetRelationAmounts(nodeIds) {
      return this.$refs.AutoDataZTree?.refreshAssetRelationAmounts?.(nodeIds)
    },
    reloadVisibleMetrics(options) {
      return this.$refs.AutoDataZTree?.reloadVisibleMetrics?.(options)
    },
    invalidateNormalMetrics() {
      return this.$refs.AutoDataZTree?.invalidateNormalMetrics?.()
    },
    setNodeMetric(id, amount) {
      return this.$refs.AutoDataZTree?.setNodeMetric?.(id, amount)
    },
    setPermissionScope(scope) {
      return this.$refs.AutoDataZTree?.setPermissionScope?.(scope)
    },
    reloadTable() {
      return this.$refs.ListTable?.reloadTable?.()
    },
    toggleRowSelection(row, isSelected) {
      return this.$refs.ListTable?.toggleRowSelection(row, isSelected)
    }
  }
}
</script>

<style lang="scss" scoped>
.tree-table-content {
  --tree-resizer-width: 14px;

  position: relative;
  display: flex;
  flex-wrap: nowrap;
  align-items: stretch;
  width: 100%;

  &.is-resizing {
    cursor: col-resize;
  }

  // Match one toolbar row and the gap above the list, even when filters expand.
  &.has-tree-list {
    --tree-table-header-height: calc(30px + var(--list-toolbar-gap, 8px));
  }

  .left {
    box-sizing: border-box;
    flex: none;
    min-width: 0;
    max-width: max(min(240px, 40%), calc(100% - 480px));
    border: 1px solid var(--panel-border-color, var(--el-border-color));
    border-radius: var(--list-corner-radius, 4px);
    overflow: hidden;
    background: var(--panel-background-color, #fff);
    color: var(--color-border);
    transition: border-color 0.15s ease;

    :deep(.tree-view-selector__icon),
    :deep(.z-tree__title > .el-icon) {
      display: none;
    }

    .auto-data-ztree {
      overflow: auto;
      height: 100%;

      &.tree-tab {
        overflow: hidden;
      }
    }
  }
}

.tree-resizer {
  position: relative;
  z-index: 5;
  flex: 0 0 var(--tree-resizer-width);
}

.tree-resize-handle {
  position: absolute;
  inset: 0 auto 0 -6px;
  width: 11px;
  touch-action: none;
  cursor: col-resize;

  &::before {
    position: absolute;
    inset: 0 4px;
    content: '';
    border-radius: 3px;
    transition: background-color 0.15s;
  }
}

.tree-resize-handle:hover::before {
  background: var(--el-border-color-darker);
}

.tree-table-content.is-resizing .tree-resize-handle::before,
.tree-resizer:focus-visible .tree-resize-handle::before {
  background: var(--el-color-primary);
}

.tree-toggle-host {
  display: inline-flex;
  flex: none;
  order: -1;
  align-self: flex-start;
  margin-inline-end: 4px;
}

// Keep the list toolbar in place behind the phone overlay.
.tree-table-content:not(.is-tree-overlay):has(> .left .tree-collapse-trigger)
  .tree-toggle-host.is-expanded {
  display: none;
}

.right {
  display: flex;
  flex: 1;
  min-width: 0;
}

.transition-box {
  width: 100%;
  min-width: 0;
}

.transition-box.left {
  background: var(--page-background-color, #fff);
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: 2px;
}

@media screen and (max-width: 719px) {
  .tree-table-content:not(.is-tree-overlay) {
    flex-direction: column;
    row-gap: 8px;
    overflow-y: auto;
  }

  .tree-table-content:not(.is-tree-overlay) > .left {
    // A dialog tree is absolutely positioned and cannot size its parent.
    flex: 0 0 clamp(134px, 34%, 240px);
    max-width: none;
    width: 100% !important;
  }

  .tree-table-content.is-tree-overlay {
    overflow: hidden;
    isolation: isolate;

    > .right {
      // Keep sticky table columns and loading masks below the overlay.
      isolation: isolate;
    }

    > .left {
      position: absolute;
      inset: 0 auto 0 0;
      z-index: 2;
      width: calc(100% - clamp(44px, 12%, 64px));
      max-width: none;
      background-color: var(--el-bg-color-overlay);
      box-shadow: var(--el-box-shadow-light);
      overscroll-behavior: contain;
    }
  }

  .tree-overlay-dismiss {
    position: absolute;
    inset: 0;
    z-index: 1;
    padding: 0;
    border: 0;
    border-radius: var(--list-corner-radius);
    background: rgb(0 0 0 / 16%);
    cursor: pointer;
    touch-action: none;
  }

  .tree-resizer {
    display: none;
  }

  .right,
  .transition-box {
    min-height: 0;
    width: 100%;
  }
}
</style>
