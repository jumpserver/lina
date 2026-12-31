<template>
  <div
    :class="{ 'is-search-visible': isPanelSearchVisible || isHeaderSearch }"
    :style="{
      '--x-tree-row-height': `${nodeRowHeight}px`,
      '--tree-scrollbar-size': `${scrollbarSize}px`,
      '--x-tree-content-width': treeContentWidth ? `${treeContentWidth}px` : '100%'
    }"
    class="x-tree"
    data-tooltip-boundary
  >
    <TreeToolbar
      v-if="showToolbar && (hasTreeTools || $slots['tree-header'])"
      ref="toolsDropdown"
      :locked="moveLocked"
      :node-actions="nodeActionSettings"
      :count-status="$slots['count-footer'] ? null : countStatus"
      :show-search="hasSearchToggle"
      :search-visible="searchVisible"
      :show-menu="hasTreeMenu"
      :menu-class="treeSetting.showAssetScope ? 'x-tree-scope-menu' : ''"
      :placement="treeSetting.toolsPlacement"
      :teleported="treeSetting.toolsTeleported"
      @toggle-search="toggleSearch"
      @focus-search="focusSearchInput"
    >
      <template v-if="$slots['tree-header']" #header><slot name="tree-header" /></template>
      <template v-if="isHeaderSearch" #search>
        <el-input
          ref="searchInput"
          aria-keyshortcuts="T"
          v-model="searchValue"
          :placeholder="$t('NodeFilterSearch')"
          class="x-tree__search x-tree__header-search"
          clearable
          @input="handleSearchInput"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
          <template v-if="!searchValue" #suffix>
            <kbd class="x-tree-tools__shortcut" aria-hidden="true">T</kbd>
          </template>
        </el-input>
      </template>
      <template v-if="$slots['toolbar-prepend']" #prepend>
        <slot
          :collapse-disabled="loading || treeData.length === 0"
          :loading="loading"
          name="toolbar-prepend"
        />
      </template>
      <TreeCountMenu v-if="hasCountSetting" v-bind="scopeMenu" @change="setResourceCounts" />
      <slot :close="closeToolsDropdown" name="tools-menu" />
      <TreeSettingsGroup
        v-if="setting.listTreeView === 'labels' && treeListSearch?.supportsLabels"
        v-model:enabled="treeListSearch.showAllLabels"
        divided
        :title="$t('TreeShowAllLabels')"
        toggle-icon="nav-tag"
        :toggle-hint="$t('TreeShowAllLabelsHelp')"
      />
      <template #panel-search>
        <el-input
          ref="searchInput"
          aria-keyshortcuts="T"
          v-model="searchValue"
          :placeholder="$t('NodeFilterSearch')"
          class="x-tree__search"
          clearable
          @keydown.esc.stop.prevent="toggleSearch"
          @input="handleSearchInput"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
          <template v-if="!searchValue" #suffix>
            <kbd class="x-tree-tools__shortcut" aria-hidden="true">T</kbd>
          </template>
        </el-input>
      </template>
    </TreeToolbar>

    <div
      ref="treeBody"
      :aria-busy="loading"
      :class="{
        'is-asset-tree': treeSetting.isAssetTree,
        'is-empty': !loading && treeData.length === 0,
        'is-dragging': !!dragPreview,
        'is-move-locked': moveLocked,
        'is-scrolled': treeScrolled,
        'is-virtual': useVirtualTree
      }"
      class="x-tree__body"
      data-tooltip-boundary
      @click.capture="guardMoveInteraction"
      @contextmenu.capture="guardMoveInteraction"
      @keydown.capture="guardMoveInteraction"
      @scroll.capture.passive="handleTreeAmountScroll"
      @wheel.capture.passive="handleTreeWheelCapture"
    >
      <div
        v-bind="treeRowProps"
        ref="treeViewport"
        :inert="loading || undefined"
        class="x-tree__viewport"
        @dragstart="handleVirtualDragStart"
        @dragenter.capture="handleDragOver"
        @dragover.capture="handleDragOver"
        @dragleave="handleDragLeave"
        @pointermove="moveGripDrag"
        @pointerup="endGripDrag"
        @pointercancel="endGripDrag"
        @lostpointercapture="endGripDrag"
        @keydown.capture="handleTreeKeydown"
      >
        <component
          :is="useVirtualTree ? 'el-tree-v2' : 'el-tree'"
          :key="treeKey"
          ref="tree"
          v-bind="rendererProps"
          :data="treeData"
          empty-text=""
          :expand-on-click-node="!useVirtualTree"
          :icon="treeExpandIcon"
          :indent="nodeIndent"
          :highlight-current="!moveLocked"
          @node-click="handleNodeRowClick"
          @node-contextmenu="handleNodeContextMenu"
          @node-collapse="handleNodeCollapse"
          @node-expand="handleNodeExpand"
        >
          <template #default="{ node, data }">
            <span
              v-draggable-row="useVirtualTree ? canDragData(data) : undefined"
              :inert="(moveLocked && movePreviewId !== data.id) || undefined"
              :title="getNodeTitle(data)"
              :aria-busy="isNodeLoading(data)"
              :class="{
                'is-asset': isAssetNode(data),
                'is-disabled': isNodeDisabled(data),
                'is-drag-source': dragPreview?.sourceId === data.id,
                'is-move-target': moveTargetId === data.id,
                'is-move-preview': movePreviewId === data.id,
                'is-move-dimmed': pendingMove?.dimmed && pendingMove.branch.has(String(data.id)),
                'is-operation-target': isOperationTarget(data)
              }"
              class="x-tree__node"
            >
              <el-checkbox
                v-if="treeSetting.nodeCheckbox?.visible(data)"
                v-bind="treeSetting.nodeCheckbox.props(data, getNodeAmount(data))"
                :aria-label="getNodeLabel(data)"
                class="x-tree__checkbox"
                @click.stop
                @keydown.stop
                @change="treeSetting.nodeCheckbox.change(data, $event)"
              />
              <button
                :aria-label="getNodeLabel(data)"
                class="x-tree__node-toggle"
                :inert="moveLocked || undefined"
                type="button"
                @click.stop="handleNodeLabelClick($event, data)"
              >
                <slot
                  :data="data"
                  :expanded="node.expanded && !node.isLeaf"
                  :leaf="isLeafNode(data)"
                  :node="node"
                  name="node-icon"
                >
                  <TreeFolderIcon
                    :leaf="isLeafNode(data)"
                    :expanded="node.expanded && !node.isLeaf"
                  />
                </slot>
              </button>
              <el-input
                v-if="editingKey === String(data.id)"
                ref="renameInput"
                v-model="editValue"
                class="x-tree__rename"
                size="small"
                @blur="finishRename(data)"
                @click.stop
                @keydown.enter.stop="!$event.isComposing && $event.target.blur()"
                @keydown.esc.stop="!$event.isComposing && cancelRename()"
              />
              <span
                v-else
                class="x-tree__node-select"
                @click.stop="handleNodeLabelClick($event, data)"
              >
                <span class="x-tree__node-label">
                  <span
                    v-for="(text, index) in getNodeLabelParts(data)"
                    :key="index"
                    :class="{ 'x-tree__node-secondary': index === 1 }"
                  >
                    <template v-if="highlightPattern">
                      <template
                        v-for="(part, i) in String(text ?? '').split(highlightPattern)"
                        :key="i"
                      >
                        <mark v-if="i % 2">{{ part }}</mark>
                        <template v-else>{{ part }}</template>
                      </template>
                    </template>
                    <template v-else>{{ text }}</template>
                  </span>
                </span>
                <span
                  v-if="isMoveAmountLoading(data)"
                  class="x-tree__node-amount"
                  aria-busy="true"
                  :aria-label="$t('Loading')"
                  title=""
                  >(<span class="x-tree__amount-loading" aria-hidden="true" />)</span
                >
                <span
                  v-else-if="treeSetting.amountColumns && hasNodeAmount(data)"
                  class="x-tree__node-amount x-tree__node-amounts"
                  title=""
                  @click.stop
                >
                  <span aria-hidden="true">(</span>
                  <template v-for="(column, index) in getNodeAmountColumns(data)" :key="column.key">
                    <span v-if="index" aria-hidden="true">/</span>
                    <button
                      type="button"
                      :data-amount="getNodeAmount(data, column.key)"
                      :aria-label="`${column.label} ${getNodeAmount(data, column.key)}`"
                      :aria-pressed="currentNode?.id === data.id && activeAmountKey === column.key"
                      @click.stop="handleNodeLabelClick($event, data, column.key)"
                      v-button-tooltip="nodeAmountTooltip(data, column)"
                    >
                      {{ getNodeAmount(data, column.key) }}
                    </button>
                  </template>
                  <span aria-hidden="true">)</span>
                </span>
                <span
                  v-else-if="hasNodeAmount(data)"
                  class="x-tree__node-amount"
                  title=""
                  v-button-tooltip="nodeAmountTooltip(data)"
                >
                  (<span class="x-tree__amount-value" :data-amount="getNodeAmount(data)">{{
                    getNodeAmount(data)
                  }}</span
                  >)
                </span>
              </span>
              <span
                v-if="showDragHandle(data)"
                v-button-tooltip:bottom-start="!dragPreview && $t('TreeNodeDragHint')"
                class="x-tree__node-grip"
                :class="{ 'is-touch-draggable': canDragGrip }"
                title=""
                aria-hidden="true"
                @pointerdown="startGripDrag($event, node)"
                @click.stop
              >
                <svg-icon icon-class="tree-node-move" />
              </span>
              <TreeMoveMessage
                v-if="movePreviewId === data.id && pendingMove.confirm"
                :src="getNodeLabel(data)"
                :dst="getNodeLabel(pendingMove.target)"
                :src-amount="getMoveNodeAmount(data)"
                :dst-amount="getMoveNodeAmount(pendingMove.target)"
                :submitting="pendingMove.submitting"
                @confirm="submitNodeMove"
                @cancel="cancelNodeMove"
              />
              <TreeRootActions
                v-else-if="
                  !moveLocked &&
                  (data.id === actionRoot?.id || showMenuButton) &&
                  editingKey !== String(data.id)
                "
                :has-branches="data.id === actionRoot?.id && expandableRoots.length > 0"
                :expanded="hasExpandedRoot"
                :show-refresh="data.id === actionRoot?.id && treeSetting.showRefresh"
                :show-menu="showMenuButton && shouldShowMenu(data)"
                :menu-visible="menuVisible && currentNode?.id === data.id"
                :loading="loading"
                @command="handleTreeToolCommand"
                @menu-click="toggleNodeMenu($event, data)"
              />
              <slot
                :data="data"
                :expanded="node.expanded && !node.isLeaf"
                :node="node"
                :editing="editingKey === String(data.id)"
                name="node-actions"
              />
            </span>
          </template>
        </component>

        <el-empty
          v-if="!loading && treeData.length === 0"
          :description="$t('Empty')"
          :image-size="56"
        />
      </div>
      <span v-if="loading" class="tree-loading" role="status" :aria-label="$t('Loading')" />
    </div>
    <slot name="count-footer" :status="countStatus" />

    <!-- WebKit needs a rendered drag image to suppress its snapshot of the scrolling label. -->
    <span v-if="canMove" ref="dragImage" aria-hidden="true" class="x-tree__drag-image" />
    <div
      v-if="dragPreview"
      ref="dragPreviewPanel"
      class="x-tree-drag-preview"
      aria-hidden="true"
      inert
      :style="{ width: dragPreview.width + 'px' }"
    >
      <div
        v-for="{ node, depth, expanded } in dragPreview.rows"
        :key="node.id"
        class="x-tree-drag-preview__row"
        :style="{ paddingLeft: dragPreview.indent + depth * nodeIndent + 'px' }"
      >
        <el-icon
          class="x-tree-drag-preview__arrow"
          :class="{ expanded, 'is-leaf': isLeafNode(node) }"
        >
          <component :is="treeExpandIcon" />
        </el-icon>
        <span class="x-tree__node">
          <span class="x-tree__node-toggle">
            <slot :data="node" :expanded="expanded" :leaf="isLeafNode(node)" name="node-icon">
              <TreeFolderIcon :leaf="isLeafNode(node)" :expanded="expanded" />
            </slot>
          </span>
          <span class="x-tree__node-select">
            <span class="x-tree__node-label">{{ getNodeLabel(node) }}</span>
            <span v-if="hasNodeAmount(node)" class="x-tree__node-amount"
              >({{ getNodeAmountText(node) }})</span
            >
          </span>
        </span>
      </div>
      <i18n-t
        v-if="treeSetting.showDragHandle"
        keypath="TreeNodeMoveTarget"
        tag="span"
        scope="global"
        class="x-tree-drag-preview__target"
      >
        <template #name>
          <template v-if="dropTarget">
            <span class="x-tree-drag-preview__name">{{ getNodeLabel(dropTarget.data) }}</span>
            <span v-if="hasNodeAmount(dropTarget.data)">
              ({{ getNodeAmountText(dropTarget.data) }})</span
            >
          </template>
        </template>
      </i18n-t>
    </div>

    <div
      v-bind="treeMenuProps"
      v-show="menuVisible"
      ref="contextMenu"
      :data-placement="menuPosition.placement"
      :style="menuStyle"
      class="x-tree-context-menu x-tree-tools-popper"
      role="menu"
      :aria-label="$t('TreeActions')"
      tabindex="-1"
      @contextmenu.prevent
      @pointerdown.stop
      @click="handleContextMenuClick"
      @keydown.tab="hideRMenu"
    >
      <template v-for="item in menu" :key="item.id">
        <TreeContextMenuItem
          :id="item.id"
          :icon="item.icon"
          :label="item.name"
          :danger="item.danger"
          :disabled="checkDisabled(item)"
          :aria-busy="item.pending?.(currentNode)"
          @click="handleMenuItemClick(item)"
        />
        <div v-if="item.divided" class="x-tree-tools__divider" role="separator" />
      </template>
      <slot :close="hideRMenu" :data="currentNode" :tree="this" name="rMenu" />
    </div>
  </div>
</template>

<script>
import { reactive } from 'vue'
import { listTreeLoader, listTreeParams } from '../listSearch'
import TreeContextMenuItem from '@/components/Tree/TreeContextMenuItem.vue'
import TreeFolderIcon from '@/components/Tree/TreeFolderIcon.vue'
import TreeMoveMessage from '@/components/Tree/TreeMoveMessage.vue'
import TreeRootActions from '@/components/Tree/TreeRootActions.vue'
import TreeCountMenu from '../TreeCountMenu.vue'
import { resourceCountMenu, resourceScopeOptions } from '../resourceCounts'
import TreeSettingsGroup from '@/components/Tree/TreeSettingsGroup.vue'
import TreeToolbar from '@/components/Tree/TreeToolbar.vue'
import {
  useTreeCountVisibility,
  useTreeVisibilityPreference
} from '@/components/Tree/countPreference'
import { useTreeLabelScroll } from '@/components/Tree/labelScroll'
import { treeMenuProps } from '@/components/Tree/dropdown'
import { useTreeSearchVisibility } from '@/components/Tree/searchPreference'
import { nodeAssetMetricsPayload } from '@/components/Tree/metrics'
import axiosRetry from 'axios-retry'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import {
  getErrorResponseMsg,
  getShowCurrentAssetValue,
  setShowCurrentAssetValue,
  updateUrlParams
} from '@/utils/common/index'
import {
  createXTreeSetting,
  treeSearchLimit,
  X_TREE_LOAD_MODES,
  X_TREE_SEARCH_PLACEMENTS
} from './config'
import { navigateTree, treeRowProps, updateVirtualRows } from './keyboard'
import * as _ from 'lodash-es'

const DEFAULT_NODE_INDENT = 16
const DEFAULT_NODE_ROW_HEIGHT = 28
const DRAG_PREVIEW_ROW_REDUCTION = 2
const TREE_SCROLLBAR_SIZE = 6
const TREE_SCROLLBAR_GAP = 3
// Space for the leading blank and one ellipsis in the secondary label.
const MIN_SECONDARY_PREVIEW_WIDTH = 15

function canReceiveNode(tree, data) {
  return tree.canMove && data?.meta?.type === 'node' && data.id !== '-12'
}

function canDragNode(tree, data) {
  return (
    !tree.pendingMove &&
    canReceiveNode(tree, data) &&
    tree.editingKey !== String(data.id) &&
    !tree.treeSetting.disableMove?.(data)
  )
}

function getContextMenuPosition(anchor, menu, alignToRow) {
  const padding = 8
  const width = menu.offsetWidth
  const height = menu.offsetHeight
  const right = window.innerWidth - padding
  const bottom = window.innerHeight - padding
  const clamp = (value, limit) => Math.max(padding, Math.min(value, limit))
  const { clientX, clientY, triggerHeight } = anchor
  if (!alignToRow) {
    return { x: clamp(clientX + 4, right - width), y: clamp(clientY + 4, bottom - height) }
  }

  // The mobile tree is stacked below the page header and tabs.
  const overlay = menu.closest('.tree-table-content.is-tree-overlay')?.getBoundingClientRect()
  const top = Math.max(0, overlay?.top ?? 0) + padding
  const row = anchor.target?.closest?.('.el-tree-node__content')
  const rect = row?.getBoundingClientRect()
  const onRow = rect && clientY >= rect.top && clientY <= rect.bottom
  const center = onRow ? rect.top + rect.height / 2 : clientY
  const pointerGap = 25
  const buttonGap = 4
  const rightX = triggerHeight ? anchor.triggerRight + buttonGap : clientX + pointerGap
  const fitsRight = rightX + width <= right
  // Only pointer menus can flip left. Keep the selected label visible on phones.
  if (fitsRight || (!triggerHeight && clientX - pointerGap - width >= padding)) {
    return {
      x: fitsRight ? rightX : clientX - pointerGap - width,
      y: Math.max(top, Math.min(onRow ? rect.top : clientY, bottom - height)),
      maxHeight: bottom - top,
      placement: fitsRight ? 'right' : 'left'
    }
  }

  const gap = triggerHeight ? triggerHeight / 2 + buttonGap : 12
  const below = bottom - center >= center - top
  const maxHeight = (below ? bottom - center : center - top) - gap
  return {
    x: clamp(clientX - width / 2, right - width),
    y: below ? center + gap : center - gap - Math.min(height, maxHeight),
    placement: below ? 'bottom' : 'top',
    maxHeight
  }
}

function appendUrlParam(url, key, value) {
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`
}

function getAssetScopeValue(cookie, setting = {}) {
  const storageKey = setting.assetScopeStorageKey
  if (!storageKey) {
    return getShowCurrentAssetValue(cookie)
  }
  const stored = typeof window !== 'undefined' ? window.localStorage.getItem(storageKey) : null
  return stored === '0' || stored === '1' ? stored : String(setting.defaultAssetScope || '0')
}

function setAssetScopeValue(cookie, setting, value) {
  const storageKey = setting.assetScopeStorageKey
  if (!storageKey) {
    setShowCurrentAssetValue(cookie, value)
    return
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(storageKey, String(value))
  }
}

export default {
  name: 'XTree',
  inject: {
    treeListSearch: { default: null },
    getTreeSidebarAction: { default: null }
  },
  directives: {
    // TreeV2 renders indentation and the chevron outside the scoped slot.
    draggableRow(el, { value, oldValue }) {
      if (value === undefined || value === oldValue) return
      const row = el.closest('.el-tree-node__content')
      if (row) row.draggable = value
    }
  },
  components: {
    TreeFolderIcon,
    get TreeMoveMessage() {
      return TreeMoveMessage
    },
    get TreeContextMenuItem() {
      return TreeContextMenuItem
    },
    get TreeRootActions() {
      return TreeRootActions
    },
    get TreeCountMenu() {
      return TreeCountMenu
    },
    get TreeSettingsGroup() {
      return TreeSettingsGroup
    },
    get TreeToolbar() {
      return TreeToolbar
    }
  },
  props: {
    showToolbar: { type: Boolean, default: true },
    setting: {
      type: Object,
      default: () => ({})
    }
  },
  emits: [
    'action-root-change',
    'refresh',
    'search-state-change',
    'selected',
    'tree-init-finish',
    'url-change'
  ],
  setup({ setting, showToolbar }) {
    return {
      scrollbarSize: TREE_SCROLLBAR_SIZE,
      treeMenuProps,
      treeRowProps: {
        ...treeRowProps,
        ...useTreeLabelScroll(
          '.el-tree-node__content',
          '.x-tree__node:not(.is-asset) .x-tree__node-label, .is-asset .x-tree__node-label > span:first-child',
          {
            tapTarget: '.x-tree__node-select, .x-tree__node-toggle',
            selectedRow: '.el-tree-node.is-current > .el-tree-node__content'
          }
        )
      },
      ...useTreeSearchVisibility(setting),
      nodeActionPreferences: reactive({
        dragHandle: useTreeVisibilityPreference(setting.dragHandlePreferenceKey),
        menuButton: useTreeVisibilityPreference(setting.menuButtonPreferenceKey),
        confirmMove: useTreeVisibilityPreference(setting.moveConfirmationPreferenceKey)
      }),
      ...useTreeCountVisibility(showToolbar ? setting : {})
    }
  },
  data() {
    return {
      treeData: [],
      normalTreeData: [],
      currentNode: null,
      structureLoading: false,
      manualRefreshLoading: false,
      searchLoading: false,
      treeKey: 0,
      treeScrolled: false,
      searchValue: '',
      resultKeyword: '',
      searchFocusFrame: null,
      pendingListTreeRefresh: false,
      lastSearchKeyword: '',
      lastSearchContext: null,
      assetScope: this.setting.initialNode?.scope ?? getAssetScopeValue(this.$cookie, this.setting),
      selectedResourceScope: null,
      searchMode: false,
      localFilterMode: false,
      localFilterNodeIds: new Set(),
      menuVisible: false,
      menuKeyboardTrigger: null,
      menuPosition: { x: 0, y: 0 },
      editingKey: '',
      editValue: '',
      renameSource: '',
      renameAssetsAmount: null,
      searchRequestId: 0,
      searchAbortController: null,
      structureRequestId: 0,
      listSearchRequestId: null,
      structureAbortController: null,
      childrenAbortControllers: new Map(),
      nodeChildrenViewSources: new Map(),
      amountRequestId: 0,
      moveAmountRequestId: null,
      amountWorker: null,
      amountQueue: [],
      amountQueuedIds: new Set(),
      freshAmountNodeIds: new Set(),
      nodeAmounts: new Map(),
      normalNodeAmounts: null,
      normalTreeDeferredBySearch: false,
      pendingCountRequests: 0,
      countErrors: new Map(),
      amountScrollFrame: null,
      amountLoadedRowEnd: 0,
      amountAllRowsScheduled: false,
      nextAmountBatchFresh: false,
      suppressExpandAmountLoading: false,
      expandedNodeIds: new Set(),
      normalExpandedNodeIds: null,
      treeNodeCount: 0,
      normalTreeNodeCount: 0,
      virtualTreeHeight: 500,
      runtimeEffectsActive: false,
      runtimeEffectsGeneration: 0,
      treeResizeObserver: null,
      treeResizeFrame: null,
      treeContentObserver: null,
      treeContentWidth: 0,
      treeContentWidthFrame: null,
      virtualDraggingNode: null,
      gripDrag: null,
      dropTarget: null,
      dragPreview: null,
      dragSourceAncestorNodes: [],
      dragSourcePlacement: null,
      pendingMove: null,
      treeProps: {
        children: 'children',
        label: 'name',
        isLeaf: '_isLeaf'
      },
      virtualTreeProps: {
        children: 'children',
        class: (data) =>
          this.treeSetting.childrenPagination && !data?._isLeaf ? 'x-tree-node--loadable' : '',
        label: 'name',
        value: 'id'
      }
    }
  },
  computed: {
    dualResourceCounts() {
      return this.showToolbar
        ? this.setting.showAssetScope && this.bothCounts && this.countsVisible
        : this.setting.dualResourceCounts
    },
    activeAmountKey() {
      return this.dualResourceCounts ? this.selectedResourceScope : this.treeSetting.activeAmountKey
    },
    listTreeQuery() {
      const scope = this.dualResourceCounts ? '0' : this.assetScope
      const query = listTreeParams(this.treeListSearch, this.setting, scope)
      if (query && this.dualResourceCounts) query.tree_include_direct = 1
      return query
    },
    // A filtered tree can supply inline counts, or load multiple columns separately.
    inlineTreeAmounts() {
      return this.listTreeQuery && !this.setting.amountColumns
    },
    needsNodeAmounts() {
      // A hidden count still determines whether the asset picker checkbox is full.
      return this.treeSetting.amountsEnabled || !!this.treeSetting.nodeCheckbox
    },
    treeRequests() {
      const { amountColumns, initialAmountFilters } = this.setting
      const filters =
        amountColumns && this.treeListSearch?.enabled
          ? this.treeListSearch.filters
          : this.setting.unlinkedAmountFilters
      return {
        query: this.listTreeQuery,
        dual: this.dualResourceCounts,
        scope: this.setting.showAssetScope ? this.assetScope : this.setting.accountScope,
        enabled: this.hasAmountSource && this.needsNodeAmounts,
        revision: this.treeListSearch?.metricsRevision,
        columns: amountColumns?.map(({ key }) => key),
        filters: amountColumns ? (filters ?? initialAmountFilters) : null
      }
    },
    loading() {
      // Structure and search requests have independent generations. Once a
      // search tree is visible, a slower background root request must neither
      // clear nor keep that search result behind its loading overlay.
      return (
        this.manualRefreshLoading ||
        this.searchLoading ||
        (!this.searchMode && this.structureLoading)
      )
    },
    loadingSearchCounts() {
      // A linked list search replaces the root just like a refresh. Only
      // delay that request and its count batches, not later updates to this view.
      return (
        this.searchAbortController !== null ||
        (this.structureLoading && this.listSearchRequestId === this.structureRequestId)
      )
    },
    countStatus() {
      if (!this.countsVisible || !this.treeSetting.amountsEnabled) return null
      const error = this.countErrors.values().next().value
      // Nodes must arrive before we can queue their counts. Keep the same
      // indicator mounted through that handoff, including lazy children and pages.
      const countsOnLoad =
        this.hasAmountSource || this.inlineTreeAmounts || this.treeSetting.amountInLabel
      const loadingChildren = this.childrenAbortControllers.size > 0
      const pending =
        this.amountWorker ||
        this.pendingCountRequests > 0 ||
        (countsOnLoad && (this.loading || loadingChildren))
      if (!pending && !error) return null
      const delayed =
        !this.manualRefreshLoading &&
        (this.loadingSearchCounts ||
          (!this.loading && (loadingChildren || this.amountWorker?.delayed === true)))
      return { error, delayed }
    },
    expandedTreeRowEntries() {
      // Metrics live in a separate map, so count updates do not invalidate
      // the flattened structure used by scroll/pagination calculations.
      return this.collectExpandedTreeRowEntries()
    },
    treeSetting() {
      const merged = createXTreeSetting(
        _.merge(
          {
            showDefaultMenu: true,
            showMenu: false,
            showCreate: true,
            showDelete: true,
            showUpdate: true,
            showSearch: false,
            searchPlacement: X_TREE_SEARCH_PLACEMENTS.PANEL,
            showCollapse: false,
            showRefresh: false,
            showAssetScope: false,
            amountsEnabled: true,
            toolsPlacement: 'bottom-end',
            toolsTeleported: true,
            showAssets: false,
            hasRightMenu: true,
            selectSyncToRoute: true,
            structureUrl: '',
            initialData: null,
            initialAmounts: null,
            initialAssetScope: '',
            countUrl: '',
            countProgressiveBatchSize: 100,
            childrenPagination: false,
            nodeIndent: DEFAULT_NODE_INDENT,
            amountTypes: ['node'],
            amountInLabel: false,
            operationNodeId: '',
            readOnly: false,
            nodeRowHeight: DEFAULT_NODE_ROW_HEIGHT,
            initialExpandedKeys: null,
            lazyLoad: true,
            virtualThreshold: 1000,
            virtualize: true,
            virtualizeSearch: true,
            menu: [],
            callback: {}
          },
          this.setting
        )
      )
      // Lodash merges arrays by index, but amountTypes is a replace-style
      // allowlist. Preserve an explicitly empty list and avoid leaking the
      // default `node` type into a caller's custom list.
      if (Array.isArray(this.setting.amountTypes)) {
        merged.amountTypes = [...this.setting.amountTypes]
      }
      if (this.listTreeQuery) {
        const load = listTreeLoader(this, this.listTreeQuery)
        merged.initialData = null
        merged.initialAmounts = null
        merged.loadRoot = load
        merged.loadChildren = load
        // Eager trees without a search provider already have every visible
        // node in the filtered root. Keep their search local when linked.
        if (merged.lazyLoad || merged.search || merged.dataSource?.search) merged.search = load
        // Filtered counts must never authorize operations on an entire subtree.
        if (merged.prepareMenu || merged.dataSource?.move) merged.readOnly = true
        if (merged.countResource === 'none' && merged.listTreeView !== 'types') {
          merged.amountTypes = ['node', 'asset']
          merged.amountPredicate = undefined
        }
      }
      if (this.dualResourceCounts) {
        merged.amountColumns = resourceScopeOptions(this.$t, merged)
      }
      if (this.showToolbar && !this.countsVisible && !merged.countVisibilityOnly) {
        merged.amountsEnabled = false
      }
      return merged
    },
    isLazyLoad() {
      return this.treeSetting.loadMode === X_TREE_LOAD_MODES.LAZY
    },
    nodeRowHeight() {
      return Math.max(1, Number(this.treeSetting.nodeRowHeight) || DEFAULT_NODE_ROW_HEIGHT)
    },
    nodeIndent() {
      const indent = Number(this.treeSetting.nodeIndent)
      return Number.isFinite(indent) ? Math.max(0, indent) : DEFAULT_NODE_INDENT
    },
    treeExpandIcon() {
      return TreeChevron
    },
    highlightPattern() {
      return this.searchMode && this.resultKeyword
        ? new RegExp(`(${_.escapeRegExp(this.resultKeyword)})`, 'iu')
        : null
    },
    isHeaderSearch() {
      return (
        this.treeSetting.showSearch &&
        this.treeSetting.searchPlacement === X_TREE_SEARCH_PLACEMENTS.HEADER
      )
    },
    hasSearchToggle() {
      return this.treeSetting.showSearch && !this.isHeaderSearch
    },
    isPanelSearchVisible() {
      return this.hasSearchToggle && this.searchVisible
    },
    actionRoot() {
      return this.treeData[0]
    },
    expandableRoots() {
      if (!this.treeSetting.showCollapse) return []
      return this.treeData.filter(
        (root) => !this.isLeafNode(root) && (this.isLazyLoad || root.children?.length)
      )
    },
    hasExpandedRoot() {
      // A different top-level branch can be open while the first one is closed.
      return this.expandableRoots.some((root) => this.expandedNodeIds.has(String(root.id)))
    },
    hasAmountSource() {
      return Boolean(
        this.treeSetting.countUrl ||
        typeof this.treeSetting.loadNodeAmounts === 'function' ||
        typeof this.treeSetting.dataSource?.metrics === 'function'
      )
    },
    hasCountSetting() {
      const { countResource, countTitle, countUrl, showAssetScope, amountInLabel } =
        this.treeSetting
      if (countResource === 'none') return Boolean(countTitle && this.inlineTreeAmounts)
      if (showAssetScope) return true
      return (
        this.showCountToggle &&
        Boolean(
          countUrl ||
          (countTitle && this.inlineTreeAmounts) ||
          ((countTitle || ['asset', 'account'].includes(countResource)) &&
            (this.hasAmountSource || amountInLabel))
        )
      )
    },
    scopeMenu() {
      return resourceCountMenu(this, this.treeSetting.showAssetScope ? this.assetScope : null)
    },
    nodeActionSettings() {
      const { readOnly, showMenuButton, showDragHandle } = this.treeSetting
      if (readOnly || !(showMenuButton || showDragHandle)) return null
      return {
        showMenuButton,
        showDragHandle,
        canMove: this.canMove,
        preferences: this.nodeActionPreferences
      }
    },
    showMenuButton() {
      return this.nodeActionPreferences.menuButton && this.treeSetting.showMenuButton
    },
    hasTreeMenu() {
      return this.hasCountSetting || !!this.nodeActionSettings || Boolean(this.$slots['tools-menu'])
    },
    hasTreeTools() {
      return (
        Boolean(this.$slots['toolbar-prepend']) || this.treeSetting.showSearch || this.hasTreeMenu
      )
    },
    defaultMenu() {
      return [
        {
          id: 'm_create',
          name: this.$t('CreateNode'),
          icon: 'tree-folder-add',
          callback: this.createTreeNode,
          has: (node) =>
            typeof this.treeSetting.showCreate === 'function'
              ? this.treeSetting.showCreate(node)
              : this.treeSetting.showCreate
        },
        {
          id: 'm_edit',
          name: this.$t('EditNode'),
          icon: 'action-edit',
          disabled: this.treeSetting.disableUpdate,
          callback: this.startRename,
          has: (node) =>
            typeof this.treeSetting.showUpdate === 'function'
              ? this.treeSetting.showUpdate(node)
              : this.treeSetting.showUpdate
        },
        {
          id: 'm_del',
          name: this.$t('DeleteNode'),
          icon: 'action-delete',
          danger: true,
          disabled: this.treeSetting.disableDelete,
          pending: this.treeSetting.checkingDelete,
          callback: this.removeTreeNode,
          has: (node) =>
            typeof this.treeSetting.showDelete === 'function'
              ? this.treeSetting.showDelete(node)
              : this.treeSetting.showDelete
        }
      ]
    },
    menu() {
      const items = this.treeSetting.showDefaultMenu ? [...this.defaultMenu] : []
      return items.concat(this.treeSetting.menu || []).filter(this.hasMenuItem)
    },
    menuTarget() {
      const node = this.currentNode
      if (!this.menuVisible || !node || !this.treeSetting.prepareMenu) return null
      return {
        node,
        amount: this.getNodeAmount(node),
        scope: this.dualResourceCounts ? '0' : this.assetScope,
        leaf: !this.searchMode && this.isLeafNode(node)
      }
    },
    moveTargetId() {
      return this.pendingMove?.target.id
    },
    moveLocked() {
      return Boolean(this.pendingMove?.confirm)
    },
    movePreviewId() {
      const move = this.pendingMove
      return move && !move.preparing ? move.source.id : undefined
    },
    canMove() {
      return (
        !this.treeSetting.readOnly &&
        !this.searchMode &&
        this.treeSetting.showUpdate !== false &&
        this.treeSetting.edit?.drag?.isMove !== false
      )
    },
    canDragGrip() {
      return this.useVirtualTree && !!this.treeSetting.dataSource?.move
    },
    useVirtualTree() {
      return (
        this.treeSetting.virtualize !== false &&
        (!this.searchMode || this.treeSetting.virtualizeSearch !== false) &&
        (this.searchMode || !this.treeSetting.showAssets || this.treeSetting.childrenPagination) &&
        ((!this.searchMode && this.treeSetting.childrenPagination) ||
          this.treeNodeCount >= this.treeSetting.virtualThreshold)
      )
    },
    // Element Plus exposes different loading and drag APIs for the two renderers.
    // Both use the same node slot so actions, labels and counts stay in sync.
    rendererProps() {
      if (this.useVirtualTree) {
        return {
          defaultExpandedKeys: this.initialExpandedKeys,
          filterMethod: this.filterNode,
          height: this.virtualTreeHeight,
          itemSize: this.nodeRowHeight,
          props: this.virtualTreeProps,
          onNodeDrop: this.handleVirtualNodeDrop
        }
      }
      return {
        nodeKey: 'id',
        props: this.treeProps,
        lazy: this.isLazyLoad,
        load: this.isLazyLoad ? this.loadNode : undefined,
        filterNodeMethod: this.filterNode,
        draggable: this.canMove,
        allowDrag: this.allowDrag,
        allowDrop: this.allowDrop,
        onNodeDragStart: this.handleNodeDragStart,
        onNodeDragEnd: this.handleNodeDragEnd,
        onNodeDrop: this.handleNodeDrop
      }
    },
    initialExpandedKeys(_vm, previous) {
      // TreeV2 resets expansion whenever this prop gets a new array. Metric
      // settings may change without changing the initial expansion itself.
      const stableKeys = (keys) =>
        Array.isArray(previous) &&
        keys.length === previous.length &&
        keys.every((key, index) => key === previous[index])
          ? previous
          : keys
      if (!this.treeData.length) {
        return stableKeys([])
      }
      if (!this.searchMode) {
        const configuredKeys =
          typeof this.treeSetting.initialExpandedKeys === 'function'
            ? this.treeSetting.initialExpandedKeys({ nodes: this.treeData, tree: this })
            : this.treeSetting.initialExpandedKeys
        if (Array.isArray(configuredKeys)) {
          return stableKeys([...configuredKeys])
        }
        if (
          this.$store.getters.currentOrgIsRoot &&
          this.treeSetting.expandRootInGlobalOrg !== true
        ) {
          return stableKeys([])
        }
        const keys = this.treeData.filter((node) => node.open).map((node) => node.id)
        return stableKeys(keys.length ? keys : [this.treeData[0].id])
      }
      const keys = []
      const stack = [...this.treeData]
      while (stack.length) {
        const node = stack.pop()
        if (node.children?.length) {
          keys.push(node.id)
          stack.push(...node.children)
        }
      }
      return stableKeys(keys)
    },
    menuStyle() {
      const { x, y, maxHeight } = this.menuPosition
      return {
        left: `${x}px`,
        top: `${y}px`,
        '--menu-max-height': maxHeight == null ? undefined : `${maxHeight}px`
      }
    }
  },
  created() {
    this.debouncedSearch = _.debounce(this.searchTree, 200)
  },
  watch: {
    canMove(enabled) {
      if (!enabled) this.cancelNodeMove()
    },
    'nodeActionPreferences.confirmMove'() {
      this.cancelNodeMove()
    },
    moveLocked(locked, previous, onCleanup) {
      if (locked) {
        this.hideRMenu()
        const sidebar = this.getTreeSidebarAction?.(this.$el)
        sidebar?.setMoveLocked(true)
        onCleanup(() => sidebar?.setMoveLocked(false))
      } else if (this.pendingListTreeRefresh && this.runtimeEffectsActive) {
        this.reloadListTree({ fresh: this.nextAmountBatchFresh, keepSelectionPath: true })
      }
    },
    treeRequests(next, last, onCleanup) {
      if (_.isEqual(next, last)) return
      const { query } = next
      const previous = last.query
      const fresh = next.revision !== last.revision
      if (_.isEqual(query, previous) && !(query && fresh)) {
        this.reloadVisibleNodeAmounts({ fresh, resetNormal: true })
        return
      }
      if (!previous && this.treeListSearch?.riskOnly && this.currentNode) {
        this.checkRiskSelection(this.currentNode, onCleanup)
      }
      if (!this.runtimeEffectsActive || this.moveLocked) {
        this.pendingListTreeRefresh = true
        this.nextAmountBatchFresh ||= fresh
        return
      }
      if (
        query?.tree_show_all_labels !== previous?.tree_show_all_labels &&
        this.currentNode?.meta?.data?.key &&
        this.setting.callback?.onLabelVisibilityChange
      ) {
        return this.setting.callback.onLabelVisibilityChange(this, this.currentNode)
      }
      return this.reloadListTree({ fresh })
    },
    menuTarget(target, previous, onCleanup) {
      if (!target) return
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      return this.treeSetting.prepareMenu(target, controller.signal)
    },
    actionRoot(root) {
      this.$emit('action-root-change', root)
    },
    treeKey() {
      this.$nextTick(() => {
        this.treeScrolled = this.getTreeAmountScrollElement()?.scrollTop > 0
      })
      this.scheduleTreeContentWidth()
    }
  },
  mounted() {
    this.setupRuntimeEffects()
    this.loadRoot()
  },
  activated() {
    this.setupRuntimeEffects()
    if (this.pendingListTreeRefresh) this.reloadListTree({ fresh: this.nextAmountBatchFresh })
  },
  deactivated() {
    this.teardownRuntimeEffects({ preserveAmountRefresh: true })
  },
  beforeUnmount() {
    this.teardownRuntimeEffects()
    this.debouncedSearch?.cancel()
    this.searchRequestId += 1
    this.searchAbortController?.abort()
    this.structureAbortController?.abort()
    this.childrenAbortControllers.forEach((controller) => controller.abort())
    this.childrenAbortControllers.clear()
  },
  methods: {
    async checkRiskSelection(node, onCleanup) {
      // Read the previous full-tree counts before the risk-only tree replaces them.
      const key = this.getNodeAmountKey(node)
      const count = this.nodeAmounts.get(key)
      let total = this.dualResourceCounts ? count?.['0'] : count
      if (!Number.isFinite(total)) {
        // Hidden or still loading counts cannot tell us whether this selection
        // belongs in the risk tree. Check just this row, even on a lazy page.
        const controller = new AbortController()
        onCleanup(() => controller.abort())
        try {
          const response = await this.requestNodeAmounts([node], controller.signal)
          if (controller.signal.aborted || this.currentNode !== node) return
          total = response?.results?.find((item) => this.getAmountResultKey(item) === key)?.count
        } catch (error) {
          if (!controller.signal.aborted) {
            this.$log?.warn?.('Check selected risk count failed', error)
          }
          return
        }
      }
      if (total !== 0) return
      this.clearSelection()
      if (this.runtimeEffectsActive) this.setting.callback?.onSelectionClear?.()
    },
    async reloadListTree({ fresh = false, keepSelectionPath = false } = {}) {
      this.pendingListTreeRefresh = false
      this.hideRMenu()
      const keyword = this.searchLoading || this.searchMode ? this.lastSearchKeyword : ''
      const selected = this.currentNode
      const path =
        keepSelectionPath && !keyword && this.useVirtualTree && selected
          ? this.getNodePath(selected.id).map((node) => node.id)
          : []
      this.searchRequestId += 1
      this.searchAbortController?.abort()
      this.searchAbortController = null
      this.searchLoading = false
      this.searchMode = false
      this.normalTreeDeferredBySearch = false
      this.normalNodeAmounts = null
      // A search with no matches has no expanded nodes of its own. Keep
      // the normal tree's expansion when reissuing that search.
      if (!keyword) this.normalExpandedNodeIds = null
      // The search owns the visible view. Refresh the underlying tree in parallel
      // so clearing the left input returns to the new list result.
      // Changing filters replaces the structure, but its counts already have
      // filter-specific cache keys. Bypass that cache only on explicit refresh.
      const root = this.loadRoot(true, !this.setting.amountColumns || fresh)
      const requestId = this.structureRequestId
      this.listSearchRequestId = fresh ? null : requestId
      await Promise.all([root, keyword && this.searchTree(keyword, this.lastSearchContext, fresh)])
      if (requestId !== this.structureRequestId) return false
      if (path.length > 1) {
        const isCurrent = () =>
          requestId === this.structureRequestId &&
          this.currentNode === selected &&
          !this.searchLoading &&
          !this.searchMode &&
          this.runtimeEffectsActive
        const node = await this.loadNodePath(path, isCurrent)
        if (!isCurrent()) return false
        if (node) {
          this.selectNode(node)
          await this.expandToNode(node.id, { reveal: true })
          return true
        }
      }
      if (this.currentNode) this.$refs.tree?.setCurrentKey(this.currentNode.id)
      return true
    },
    getDataSourcePayload(operation, payload = {}) {
      const basePayload = {
        operation,
        ...payload,
        tree: this
      }
      const source = this.treeSetting.dataSourceContext
      const context = typeof source === 'function' ? source(basePayload) : source
      return {
        ...(context || {}),
        ...basePayload
      }
    },
    loadFromDataSource(operation, payload = {}) {
      const loader = this.treeSetting.dataSource?.[operation]
      if (typeof loader !== 'function') {
        return undefined
      }
      return loader(this.getDataSourcePayload(operation, payload))
    },
    setupRuntimeEffects() {
      if (this.runtimeEffectsActive) {
        return
      }
      this.runtimeEffectsActive = true
      const generation = ++this.runtimeEffectsGeneration
      document.addEventListener('pointerdown', this.hideRMenu)
      window.addEventListener('resize', this.hideRMenu)
      document.addEventListener('keydown', this.handleDocumentKeydown, true)
      document.addEventListener('scroll', this.handleContextMenuScroll, true)
      document.addEventListener('scroll', this.handleDocumentAmountScroll, true)
      this.setupTreeResizeObserver(generation)
      this.$nextTick(() => {
        if (
          this.isRuntimeEffectsCurrent(generation) &&
          this.treeData.length &&
          !this.structureLoading
        ) {
          this.rebuildProgressiveAmountWindow()
        }
      })
    },
    teardownRuntimeEffects({ preserveAmountRefresh = false } = {}) {
      this.cancelNodeMove()
      if (this.dragPreview || this.gripDrag) this.handleVirtualDragEnd()
      this.runtimeEffectsActive = false
      this.runtimeEffectsGeneration += 1
      this.hideRMenu()
      document.removeEventListener('pointerdown', this.hideRMenu)
      window.removeEventListener('resize', this.hideRMenu)
      document.removeEventListener('keydown', this.handleDocumentKeydown, true)
      document.removeEventListener('scroll', this.handleContextMenuScroll, true)
      document.removeEventListener('scroll', this.handleDocumentAmountScroll, true)
      this.treeResizeObserver?.disconnect()
      this.treeResizeObserver = null
      this.treeContentObserver?.disconnect()
      this.treeContentObserver = null
      window.cancelAnimationFrame(this.treeResizeFrame)
      window.cancelAnimationFrame(this.treeContentWidthFrame)
      window.cancelAnimationFrame(this.searchFocusFrame)
      this.treeResizeFrame = null
      this.treeContentWidthFrame = null
      this.searchFocusFrame = null
      this.cancelAmountLoading({ preserveFresh: preserveAmountRefresh })
    },
    isRuntimeEffectsCurrent(generation) {
      return this.runtimeEffectsActive && generation === this.runtimeEffectsGeneration
    },
    setupTreeResizeObserver(generation = this.runtimeEffectsGeneration) {
      const updateHeight = () => {
        if (!this.isRuntimeEffectsCurrent(generation)) {
          return
        }
        window.cancelAnimationFrame(this.treeResizeFrame)
        this.treeResizeFrame = window.requestAnimationFrame(() => {
          this.treeResizeFrame = null
          if (!this.isRuntimeEffectsCurrent(generation)) {
            return
          }
          const height = this.$refs.treeViewport?.clientHeight || 0
          if (!height) return
          const nextHeight = Math.max(1, Math.round(height))
          if (nextHeight !== this.virtualTreeHeight) {
            this.virtualTreeHeight = nextHeight
          }
          this.scheduleTreeContentWidth()
        })
      }
      this.$nextTick(() => {
        if (this.isRuntimeEffectsCurrent(generation)) {
          updateHeight()
          this.setupTreeContentObserver(generation)
        }
      })
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(updateHeight)
        this.treeResizeObserver = observer
        this.$nextTick(() => {
          if (
            this.isRuntimeEffectsCurrent(generation) &&
            this.treeResizeObserver === observer &&
            this.$refs.treeBody
          ) {
            observer.observe(this.$refs.treeBody)
          }
        })
      }
    },
    setupTreeContentObserver(generation = this.runtimeEffectsGeneration) {
      this.treeContentObserver?.disconnect()
      this.treeContentObserver = null
      const viewport = this.$refs.treeViewport
      if (!viewport || typeof MutationObserver === 'undefined') {
        this.scheduleTreeContentWidth()
        return
      }
      const observer = new MutationObserver((records) => {
        if (
          this.isRuntimeEffectsCurrent(generation) &&
          records.some((record) => record.type !== 'attributes' || record.target !== viewport)
        ) {
          this.scheduleTreeContentWidth()
        }
      })
      observer.observe(viewport, {
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['style'],
        subtree: true
      })
      this.treeContentObserver = observer
      this.scheduleTreeContentWidth()
    },
    scheduleTreeContentWidth() {
      if (!this.runtimeEffectsActive) {
        return
      }
      window.cancelAnimationFrame(this.treeContentWidthFrame)
      const generation = this.runtimeEffectsGeneration
      this.treeContentWidthFrame = window.requestAnimationFrame(() => {
        this.treeContentWidthFrame = null
        // A pending resize will schedule a fresh measurement after updating the viewport.
        if (this.treeResizeFrame === null && this.isRuntimeEffectsCurrent(generation)) {
          this.updateTreeContentWidth()
        }
      })
    },
    updateTreeContentWidth() {
      const scrollElement = this.getTreeAmountScrollElement()
      const viewport = this.$refs.treeViewport
      if (!scrollElement || !viewport) {
        return
      }
      // The viewport extends into the right padding. Overlay scrollbars don't
      // reduce clientWidth, so reserve their track as well as a gap after the row.
      const nativeWidth = scrollElement.offsetWidth - scrollElement.clientWidth
      const scrolling = scrollElement.scrollHeight > scrollElement.clientHeight
      const inset =
        Math.max(nativeWidth, TREE_SCROLLBAR_SIZE) + (scrolling ? TREE_SCROLLBAR_GAP : 0)
      let nextWidth = Math.max(0, scrollElement.offsetWidth - inset)
      // Measure from the viewport width so collapsed branches and shorter labels
      // can shrink a previously wide tree. CSS preserves each row's minimum content.
      viewport.style.setProperty('--x-tree-content-width', `${nextWidth}px`)
      viewport.querySelectorAll('.el-tree-node__content').forEach((row) => {
        nextWidth = Math.max(nextWidth, row.getBoundingClientRect().width)
      })
      const secondaryLabels = viewport.querySelectorAll('.x-tree__node-secondary')
      const widths = Array.from(secondaryLabels, (label) => label.getBoundingClientRect().width)
      secondaryLabels.forEach((label, i) => {
        label.classList.toggle('is-too-narrow', widths[i] < MIN_SECONDARY_PREVIEW_WIDTH)
      })
      viewport.style.removeProperty('--x-tree-content-width')
      nextWidth = Math.ceil(nextWidth)
      if (nextWidth !== this.treeContentWidth) {
        this.treeContentWidth = nextWidth
      }
    },
    yieldToBrowser() {
      return new Promise((resolve) => {
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(resolve, { timeout: 32 })
        } else {
          window.setTimeout(resolve, 0)
        }
      })
    },
    getNodeKey(node) {
      if (typeof this.treeSetting.getNodeKey === 'function') {
        return this.treeSetting.getNodeKey(node)
      }
      return node?.meta?.data?.key ?? node?.id
    },
    getParentKey(node) {
      return node?.pId ?? node?.parent_key ?? node?.meta?.data?.parent_key
    },
    getRawNodeLabel(node) {
      return node?.name || node?.meta?.data?.value || ''
    },
    getNodeLabelParts(node) {
      if (typeof this.treeSetting.getNodeLabel === 'function') {
        return [this.treeSetting.getNodeLabel(node)]
      }
      return this.treeSetting.getNodeLabelParts?.(node) || [this.getRawNodeLabel(node)]
    },
    getNodeLabel(node) {
      return this.getNodeLabelParts(node).join('')
    },
    getMoveNodeAmount(node) {
      return this.hasNodeAmount(node) ? `(${this.getNodeAmountText(node)})` : ''
    },
    getNodeTitle(node) {
      const label = this.getNodeLabel(node)
      if (this.treeSetting.amountColumns) return label
      const amount =
        this.countsVisible && this.treeSetting.amountsEnabled ? this.getNodeAmount(node) : null
      return Number.isFinite(amount) ? `${label} (${amount})` : label
    },
    showDragHandle(node) {
      return (
        this.nodeActionPreferences.dragHandle &&
        this.treeSetting.showDragHandle &&
        this.canDragData(node)
      )
    },
    isAssetNode(node) {
      return node?.meta?.type === 'asset'
    },
    getNodeAmountTitle(node) {
      if (typeof this.treeSetting.getNodeAmountTitle === 'function') {
        const title = this.treeSetting.getNodeAmountTitle(node, this.getNodeAmount(node))
        if (title) {
          return title
        }
      }
      const typeLabels = { category: 'Category', type: 'Type', platform: 'Platform' }
      const typeLabel = typeLabels[node?.meta?.type]
      if (typeLabel) {
        const params = { type: this.$t(typeLabel) }
        const resource = this.treeSetting.countResource
        if (resource === 'account_risk') {
          return this.$t('TreeAmountTipAccountRiskType', params)
        }
        if (resource === 'gathered_account') {
          return this.$t('TreeAmountTipDiscoveredAccountType', params)
        }
        if (resource === 'account') return this.$t('TreeAmountTipAccountType', params)
        return this.$t('TreeAmountTipAssetType', params)
      }
      if (this.treeSetting.assetIconMode === 'type' || this.treeSetting.listTreeView === 'types') {
        return (
          this.treeSetting.countTitle ||
          this.$t(this.treeSetting.countResource === 'account' ? 'TreeAccountScope' : 'AssetAmount')
        )
      }
      if (this.treeSetting.countResource === 'account') {
        return this.$t(
          String(this.assetScope) === '1'
            ? 'NodeTreeAmountTipAccountDirect'
            : 'NodeTreeAmountTipAccountAll'
        )
      }
      return this.$t(
        String(this.assetScope) === '1'
          ? 'NodeAssetTreeAmountTipAssetDirect'
          : 'NodeAssetTreeAmountTipAssetAll'
      )
    },
    nodeAmountTooltip(node, column) {
      if (!this.runtimeEffectsActive || this.dragPreview) return null
      return {
        hideOnScroll: true,
        content: () => {
          if (column && !(this.dualResourceCounts && this.isAssetNode(node))) {
            return column.helpByType?.[node.meta?.type] || column.help || column.label
          }
          return this.getNodeAmountTitle(node)
        }
      }
    },
    isNodeLoading(data) {
      // TreeV2's temporary row copies the children but loading belongs to the real node.
      if (this.moveTargetId === data.id) data = this.pendingMove.target
      // Virtual rows with no loaded children can keep their previous slot props.
      if (this.useVirtualTree && !this.expandedNodeIds.has(String(data.id))) return false
      return Boolean(
        data._childrenLoading || (!data.children?.length && data._childrenPagination?.loading)
      )
    },
    isLeafNode(node) {
      if (typeof this.treeSetting.isLeaf === 'function') {
        return Boolean(this.treeSetting.isLeaf(node))
      }
      return Boolean(node?._isLeaf)
    },
    isNodeDisabled(node) {
      if (typeof this.treeSetting.isNodeDisabled === 'function') {
        return Boolean(this.treeSetting.isNodeDisabled(node))
      }
      return Boolean(node?.disabled || node?.chkDisabled || node?.valid === false)
    },
    isNodeSelectable(node) {
      if (typeof this.treeSetting.selectPredicate === 'function') {
        return Boolean(this.treeSetting.selectPredicate(node))
      }
      return true
    },
    isNodeChildrenProjection(node) {
      if (typeof this.treeSetting.childrenProjectionPredicate === 'function') {
        return Boolean(this.treeSetting.childrenProjectionPredicate(node))
      }
      return Boolean(node?._childrenProjection)
    },
    getNodeAmountKey(node) {
      if (typeof this.treeSetting.getAmountKey === 'function') {
        const key = this.treeSetting.getAmountKey(node)
        return key === undefined || key === null ? '' : String(key)
      }
      const nodeId =
        typeof node === 'string' || typeof node === 'number'
          ? node
          : (node?.meta?.data?.id ?? node?.id)
      return nodeId === undefined || nodeId === null ? '' : String(nodeId)
    },
    getNodeAmountResourceId(node) {
      if (typeof this.treeSetting.getNodeAmountResourceId === 'function') {
        return this.treeSetting.getNodeAmountResourceId(node)
      }
      return node?.meta?.data?.id ?? node?.id
    },
    getAmountResultKey(item) {
      if (typeof this.treeSetting.getAmountResultKey === 'function') {
        const key = this.treeSetting.getAmountResultKey(item)
        return key === undefined || key === null ? '' : String(key)
      }
      const id = item?.id ?? item?.node_id ?? item?.resource_id
      return id === undefined || id === null ? '' : String(id)
    },
    getNodeAmountColumns(node) {
      if (this.dualResourceCounts && this.isAssetNode(node)) {
        return this.treeSetting.amountColumns.slice(-1)
      }
      return this.treeSetting.getAmountColumns?.(node) ?? this.treeSetting.amountColumns
    },
    getNodeAmount(node, columnKey) {
      const key = this.getNodeAmountKey(node)
      if (this.dualResourceCounts) {
        // Linked rows keep the counts returned with the filtered structure.
        // Non-UI consumers (e.g. node operations) need the subtree total.
        if (this.inlineTreeAmounts) {
          return columnKey === '1' ? node.direct_count : node.assets_amount
        }
        return this.nodeAmounts.get(key)?.[columnKey ?? '0']
      }
      // Lazy child pages carry inline search counts, roots use the amount map.
      if (this.inlineTreeAmounts && Number.isFinite(node?.assets_amount)) return node.assets_amount
      const value = this.nodeAmounts.get(key)
      const column = columnKey || this.getNodeAmountColumns(node)?.[0]?.key
      return column ? value?.[column] : value
    },
    getNodeAmountText(node) {
      const columns = this.getNodeAmountColumns(node)
      return columns?.length
        ? columns.map(({ key }) => this.getNodeAmount(node, key)).join('/')
        : this.getNodeAmount(node)
    },
    shouldHandleNodeAmount(node) {
      return this.needsNodeAmounts && this.matchesAmountType(node)
    },
    matchesAmountType(node) {
      const predicate = this.treeSetting.amountPredicate || this.treeSetting.showAmount
      if (typeof predicate === 'function') {
        return Boolean(predicate(node))
      }
      // The "All types" root has an ID but no meta.type in the structure response.
      if (this.treeSetting.assetIconMode === 'type' && node?.id === 'ROOT') return true
      const amountTypes = Array.isArray(this.treeSetting.amountTypes)
        ? this.treeSetting.amountTypes
        : ['node']
      return amountTypes.includes(node?.meta?.type)
    },
    isMoveAmountLoading(node) {
      return (
        this.countsVisible &&
        this.moveAmountRequestId === this.amountRequestId &&
        this.amountQueuedIds.has(this.getNodeAmountKey(node)) &&
        this.freshAmountNodeIds.has(String(this.getNodeAmountResourceId(node)))
      )
    },
    hasNodeAmount(node) {
      return (
        this.countsVisible &&
        this.treeSetting.amountsEnabled &&
        this.matchesAmountType(node) &&
        Number.isFinite(this.getNodeAmount(node))
      )
    },
    setNodeAmount(node, amount) {
      const key = this.getNodeAmountKey(node)
      if (!key) {
        return
      }
      if (
        Number.isFinite(amount) ||
        this.getNodeAmountColumns(node)?.every(({ key }) => Number.isFinite(amount?.[key]))
      ) {
        this.nodeAmounts.set(key, amount)
        if (this.localFilterMode && this.normalNodeAmounts) {
          this.normalNodeAmounts.set(key, amount)
        }
      } else {
        this.nodeAmounts.delete(key)
        if (this.localFilterMode && this.normalNodeAmounts) {
          this.normalNodeAmounts.delete(key)
        }
      }
    },
    setNodeMetric(id, amount) {
      const visibleNode = this.findTreeNodeIn(this.treeData, id)
      const normalNode = this.findTreeNodeIn(this.normalTreeData, id)
      const nodes = [visibleNode, normalNode].filter(Boolean)
      const uniqueNodes = [...new Set(nodes)]
      uniqueNodes.forEach((node) => this.setNodeAmount(node, amount))

      const normalKey = normalNode ? this.getNodeAmountKey(normalNode) : ''
      if (normalKey && this.normalNodeAmounts) {
        if (Number.isFinite(amount)) {
          this.normalNodeAmounts.set(normalKey, amount)
        } else {
          this.normalNodeAmounts.delete(normalKey)
        }
      }
      return uniqueNodes.length > 0
    },
    collectInitialNodeAmounts(nodes) {
      const amounts = new Map()
      if (this.treeSetting.amountColumns) return amounts
      const stack = [...nodes]
      while (stack.length) {
        const node = stack.pop()
        if (this.matchesAmountType(node)) {
          const amount = node.assets_amount ?? node.meta?.data?.assets_amount
          const key = this.getNodeAmountKey(node)
          if (key && Number.isFinite(amount)) {
            amounts.set(key, Number(amount))
          }
        }
        delete node.assets_amount
        if (node.children?.length) {
          stack.push(...node.children)
        }
      }
      if (String(this.treeSetting.initialAssetScope) === String(this.assetScope)) {
        const initialAmounts = this.treeSetting.initialAmounts
        const entries =
          initialAmounts instanceof Map ? initialAmounts : Object.entries(initialAmounts || {})
        for (const [key, amount] of entries) {
          const value = Number(amount)
          if (Number.isFinite(value)) {
            amounts.set(String(key), value)
          }
        }
      }
      return amounts
    },
    initializeNodeAmounts(nodes) {
      this.nodeAmounts = this.collectInitialNodeAmounts(nodes)
    },
    normalizeNode(node, children = []) {
      const type = node.meta?.type
      const hasChildren = node.hasChildren ?? node.meta?.data?.has_children
      const label = this.getRawNodeLabel(node)
      // Type-tree APIs append counts to labels instead of returning a field.
      // Only configured category/type/platform rows follow this contract.
      const labelAmount =
        this.treeSetting.amountInLabel && ['category', 'type', 'platform'].includes(type)
          ? label.match(/^(.*)\s+\((\d+)\)$/)
          : null
      const amount = node.assets_amount ?? node.meta?.data?.assets_amount ?? labelAmount?.[2]
      const isLeaf =
        children.length === 0 &&
        (hasChildren === false ||
          node.isParent === false ||
          type === 'asset' ||
          type === 'platform')
      return {
        ...node,
        id: this.getNodeKey(node),
        name: labelAmount ? labelAmount[1].trimEnd() : label,
        children,
        assets_amount: amount === undefined || amount === null ? null : Number(amount),
        _isLeaf: isLeaf
      }
    },
    getResponseNodes(response) {
      return Array.isArray(response) ? response : response?.results || response?.tree || []
    },
    flattenRawNodes(nodes) {
      const entries = []
      const stack = []
      for (let index = nodes.length - 1; index >= 0; index -= 1) {
        stack.push({ raw: nodes[index], inheritedParentKey: undefined })
      }
      while (stack.length) {
        const entry = stack.pop()
        const raw = entry.raw
        const children = raw.children || []
        const explicitParentKey = this.getParentKey(raw)
        entries.push({
          raw,
          parentKey:
            explicitParentKey === undefined || explicitParentKey === null
              ? entry.inheritedParentKey
              : explicitParentKey
        })
        const parentKey = this.getNodeKey(raw)
        for (let index = children.length - 1; index >= 0; index -= 1) {
          stack.push({ raw: children[index], inheritedParentKey: parentKey })
        }
      }
      return entries
    },
    buildTreeFromEntries(entries) {
      const normalized = entries.map(({ raw, parentKey }) => ({
        ...this.normalizeNode(raw),
        _treeParentKey: parentKey
      }))
      return this.linkNormalizedNodes(normalized)
    },
    linkNormalizedNodes(normalized) {
      const nodeMap = new Map()
      normalized.forEach((node) => nodeMap.set(String(node.id), node))
      const roots = []
      normalized.forEach((node) => {
        const parent = nodeMap.get(String(node._treeParentKey))
        delete node._treeParentKey
        if (parent && parent !== node) {
          parent.children.push(node)
          parent._isLeaf = false
        } else {
          roots.push(node)
        }
      })
      return roots
    },
    normalizeTree(response) {
      const entries = this.flattenRawNodes(this.getResponseNodes(response))
      return this.buildTreeFromEntries(entries)
    },
    getNodeChildrenPagination(response) {
      if (!this.treeSetting.childrenPagination) {
        return null
      }
      const pagination = response?.node_pagination
      if (!pagination) {
        return null
      }
      const next = pagination.next || ''
      return {
        hasMore: Boolean(pagination.has_more ?? next),
        loading: false,
        next
      }
    },
    applyNodeChildrenPagination(parent, response) {
      if (!parent) {
        return null
      }
      const pagination = this.getNodeChildrenPagination(response)
      if (pagination) {
        parent._childrenPagination = pagination
      } else {
        delete parent._childrenPagination
      }
      return pagination
    },
    applyRootChildrenPagination(roots, response) {
      const pagination = this.getNodeChildrenPagination(response)
      if (!pagination || !roots.length) {
        return
      }
      const parentKey = response.node_pagination?.parent_key
      const parent =
        roots.find((node) => String(node.id) === String(parentKey)) ||
        this.findTreeNodeIn(roots, parentKey) ||
        roots[0]
      parent._childrenPagination = pagination
    },
    normalizeNodeChildrenResponse(response, parent) {
      const normalized = this.normalizeTree(response)
      const projectedParent = normalized.find((node) => String(node.id) === String(parent?.id))
      return projectedParent ? projectedParent.children || [] : normalized
    },
    async normalizeTreeAsync(response, isCurrent = () => true) {
      const entries = this.flattenRawNodes(this.getResponseNodes(response))
      if (entries.length < 2000) {
        return { roots: this.buildTreeFromEntries(entries), count: entries.length }
      }

      const normalized = []
      const chunkSize = 2000
      for (let offset = 0; offset < entries.length; offset += chunkSize) {
        if (!isCurrent()) {
          return null
        }
        const chunk = entries.slice(offset, offset + chunkSize)
        chunk.forEach(({ raw, parentKey }) => {
          normalized.push({ ...this.normalizeNode(raw), _treeParentKey: parentKey })
        })
        await this.yieldToBrowser()
      }

      const nodeMap = new Map()
      for (let offset = 0; offset < normalized.length; offset += chunkSize) {
        if (!isCurrent()) {
          return null
        }
        normalized
          .slice(offset, offset + chunkSize)
          .forEach((node) => nodeMap.set(String(node.id), node))
        await this.yieldToBrowser()
      }

      const roots = []
      for (let offset = 0; offset < normalized.length; offset += chunkSize) {
        if (!isCurrent()) {
          return null
        }
        normalized.slice(offset, offset + chunkSize).forEach((node) => {
          const parent = nodeMap.get(String(node._treeParentKey))
          delete node._treeParentKey
          if (parent && parent !== node) {
            parent.children.push(node)
            parent._isLeaf = false
          } else {
            roots.push(node)
          }
        })
        await this.yieldToBrowser()
      }
      return { roots, count: normalized.length }
    },
    cancelAmountLoading({ preserveFresh = false } = {}) {
      this.cancelAmountScrollFrame()
      this.amountRequestId += 1
      this.pendingCountRequests = 0
      this.countErrors.clear()
      this.amountWorker?.controller.abort()
      this.amountWorker = null
      this.amountQueue = []
      this.amountQueuedIds.clear()
      if (!preserveFresh) {
        this.freshAmountNodeIds.clear()
        this.nextAmountBatchFresh = false
      }
    },
    clearNodeAmounts() {
      this.nodeAmounts.clear()
    },
    clearNormalNodeAmounts() {
      // Search renders an isolated amount map and keeps the normal tree's map
      // as a restore snapshot. Any scope/relation mutation must invalidate
      // that snapshot too, otherwise clearing search resurrects finite but
      // stale values that the progressive loader intentionally skips.
      this.normalNodeAmounts?.clear()
    },
    invalidateNormalMetrics() {
      this.clearNormalNodeAmounts()
    },
    hasNodeAmountLoader() {
      return !this.inlineTreeAmounts && this.needsNodeAmounts && this.hasAmountSource
    },
    reloadVisibleNodeAmounts(options = {}) {
      if (this.listTreeQuery) {
        if (options.fresh || options === true) return this.reloadListTree({ fresh: true })
        if (this.inlineTreeAmounts) return
      }
      const normalizedOptions = typeof options === 'boolean' ? { fresh: options } : options || {}
      if (normalizedOptions.resetNormal && this.normalNodeAmounts) {
        this.clearNormalNodeAmounts()
      }
      this.cancelAmountLoading()
      this.clearNodeAmounts()
      if (normalizedOptions.allLoaded) {
        const nodes = this.collectLoadedTreeRows(this.treeData)
        this.resetProgressiveAmountLoading()
        this.amountLoadedRowEnd = this.collectExpandedTreeRows(this.treeData).length
        this.amountAllRowsScheduled = true
        if (normalizedOptions.fresh) {
          nodes.forEach((node) => {
            const nodeId = this.getNodeAmountResourceId(node)
            if (nodeId && this.shouldHandleNodeAmount(node)) {
              this.freshAmountNodeIds.add(String(nodeId))
            }
          })
        }
        this.enqueueNodeAmounts(nodes)
        return
      }
      this.startProgressiveAmountLoading(Boolean(normalizedOptions.fresh))
    },
    reloadVisibleMetrics(options = {}) {
      return this.reloadVisibleNodeAmounts(options)
    },
    resetProgressiveAmountLoading() {
      this.amountLoadedRowEnd = 0
      this.amountAllRowsScheduled = false
    },
    collectExpandedTreeRows(roots, limit = Number.POSITIVE_INFINITY) {
      const rows = []
      const stack = [{ index: 0, nodes: roots }]
      while (stack.length) {
        const frame = stack[stack.length - 1]
        if (frame.index >= frame.nodes.length) {
          stack.pop()
          continue
        }
        const node = frame.nodes[frame.index]
        frame.index += 1
        rows.push(node)
        if (rows.length >= limit) {
          break
        }
        if (!this.expandedNodeIds.has(String(node.id)) || !node.children?.length) {
          continue
        }
        stack.push({ index: 0, nodes: node.children })
      }
      return rows
    },
    collectLoadedTreeRows(roots) {
      const rows = []
      const stack = [...roots].reverse()
      while (stack.length) {
        const node = stack.pop()
        rows.push(node)
        for (let index = (node.children?.length || 0) - 1; index >= 0; index -= 1) {
          stack.push(node.children[index])
        }
      }
      return rows
    },
    collectExpandedTreeRowEntries(roots = this.treeData) {
      const entries = []
      const stack = []
      for (let index = roots.length - 1; index >= 0; index -= 1) {
        stack.push({ depth: 0, node: roots[index] })
      }
      while (stack.length) {
        const entry = stack.pop()
        entries.push(entry)
        if (!this.expandedNodeIds.has(String(entry.node.id)) || !entry.node.children?.length) {
          continue
        }
        for (let index = entry.node.children.length - 1; index >= 0; index -= 1) {
          stack.push({ depth: entry.depth + 1, node: entry.node.children[index] })
        }
      }
      return entries
    },
    getExpandedSubtreeBoundaries(entries) {
      const boundaries = new Map()
      const stack = []
      entries.forEach((entry, index) => {
        while (stack.length && stack.at(-1).depth >= entry.depth) {
          boundaries.set(stack.pop().index, index - 1)
        }
        stack.push({ depth: entry.depth, index })
      })
      while (stack.length) {
        boundaries.set(stack.pop().index, entries.length - 1)
      }
      return boundaries
    },
    getTreeVisibleRowCount(scrollElement) {
      const hasInternalOverflow =
        Number(scrollElement?.scrollHeight) > Number(scrollElement?.clientHeight) + 1
      const viewportHeight = hasInternalOverflow
        ? Number(scrollElement?.clientHeight) || 0
        : typeof window !== 'undefined'
          ? window.innerHeight
          : 0
      return Math.max(1, Math.ceil(viewportHeight / this.nodeRowHeight))
    },
    maybeLoadNextNodeChildrenPage(scrollElement) {
      if (!this.treeSetting.childrenPagination) {
        return
      }
      const entries = this.expandedTreeRowEntries
      if (!entries.length) {
        return
      }
      const firstVisibleIndex = this.getTreeAmountScrollIndex(scrollElement)
      const prefetchEnd = firstVisibleIndex + this.getTreeVisibleRowCount(scrollElement) + 20
      const boundaries = this.getExpandedSubtreeBoundaries(entries)
      const candidate = entries
        .map((entry, index) => ({
          ...entry,
          endIndex: boundaries.get(index) ?? index
        }))
        .filter(({ endIndex, node }) => {
          const pagination = node._childrenPagination
          return (
            this.expandedNodeIds.has(String(node.id)) &&
            pagination?.hasMore &&
            !pagination.loading &&
            !node._childrenLoading &&
            endIndex >= firstVisibleIndex &&
            endIndex <= prefetchEnd
          )
        })
        .sort((left, right) => left.endIndex - right.endIndex || right.depth - left.depth)[0]
      if (candidate) {
        this.loadNextNodeChildrenPage(candidate.node)
      }
    },
    collapseEmptyVirtualBranch(data) {
      // TreeV2 expands before its request resolves. Release this key so a
      // failed first load can be retried with one click.
      if (
        this.useVirtualTree &&
        this.moveTargetId !== data.id &&
        !data.children?.length &&
        this.expandedNodeIds.delete(String(data.id))
      ) {
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
      }
    },
    async loadNextNodeChildrenPage(parent) {
      // The restored path and scroll prefetch can need the same page.
      if (parent?._nextPageLoading) return parent._nextPageLoading
      const pagination = parent?._childrenPagination
      if (
        !pagination?.hasMore ||
        pagination.loading ||
        parent._childrenLoading ||
        !pagination.next
      ) {
        return
      }
      parent._nextPageLoading = this.fetchNextNodeChildrenPage(parent, pagination)
      try {
        await parent._nextPageLoading
      } finally {
        parent._nextPageLoading = null
      }
    },
    async fetchNextNodeChildrenPage(parent, pagination) {
      const requestKey = `next:${parent.id}`
      this.childrenAbortControllers.get(requestKey)?.abort()
      const controller = new AbortController()
      this.childrenAbortControllers.set(requestKey, controller)
      pagination.loading = true
      try {
        const { children: page, response } = await this.requestFirstPopulatedNodeChildren(parent, {
          next: pagination.next,
          signal: controller.signal
        })
        if (controller.signal.aborted) {
          return
        }
        const loadedChildren =
          this.nodeChildrenViewSources.get(String(parent.id))?.children || parent.children || []
        // A moved node can appear on a later page with a different path key.
        const pageKey = (node) =>
          node.meta?.type === 'node' && node.meta.data?.id
            ? `node:${node.meta.data.id}`
            : String(node.id)
        const existingIds = new Set(loadedChildren.map(pageKey))
        const appended = page.filter((node) => !existingIds.has(pageKey(node)))
        const nextPagination = this.applyNodeChildrenPagination(parent, response)
        if (nextPagination) {
          // Keep the replacement cursor state locked while the rendered tree
          // is being updated. Tree DOM updates can emit scroll events before
          // this request finishes and must not start overlapping next pages.
          nextPagination.loading = true
        }
        if (!appended.length) {
          if (nextPagination) {
            nextPagination.hasMore = false
          }
          if (!loadedChildren.length) {
            parent._isLeaf = true
            this.collapseEmptyVirtualBranch(parent)
          }
          return
        }
        const children = [...loadedChildren, ...appended]
        this.rememberNodeChildrenViewSource(parent, children, { replace: true })
        await this.setNodeChildrenView(parent)
        this.enqueueNodeAmounts(appended, { fromChildren: true })
        this.scheduleProgressiveAmountLoading()
      } catch (error) {
        if (error?.code !== 'ERR_CANCELED' && error?.name !== 'AbortError') {
          if (!controller.signal.aborted) this.collapseEmptyVirtualBranch(parent)
          this.$log?.warn?.('Load next tree node page failed', error)
        }
      } finally {
        pagination.loading = false
        if (parent?._childrenPagination) {
          parent._childrenPagination.loading = false
        }
        if (this.childrenAbortControllers.get(requestKey) === controller) {
          this.childrenAbortControllers.delete(requestKey)
        }
      }
    },
    getTreeAmountScrollElement() {
      const treeBody = this.$refs.treeBody
      if (!treeBody) {
        return null
      }
      if (this.useVirtualTree) {
        return treeBody.querySelector('.el-tree-virtual-list') || treeBody
      }
      return this.$refs.treeViewport || treeBody
    },
    handleTreeWheelCapture(event) {
      if (this.useVirtualTree) {
        event.stopPropagation()
      }
    },
    getProgressiveAmountBatchSize() {
      return Math.max(1, Number(this.treeSetting.countProgressiveBatchSize) || 100)
    },
    collectProgressiveAmountNodes(startIndex, endIndex) {
      return this.collectExpandedTreeRows(this.treeData, endIndex).slice(startIndex, endIndex)
    },
    getTreeAmountScrollIndex(scrollElement = this.getTreeAmountScrollElement()) {
      const rowHeight = this.nodeRowHeight
      const internalScrollTop = Math.max(0, Number(scrollElement?.scrollTop) || 0)
      const hasInternalOverflow =
        Number(scrollElement?.scrollHeight) > Number(scrollElement?.clientHeight) + 1
      if (internalScrollTop > 0 || hasInternalOverflow) {
        return Math.floor(internalScrollTop / rowHeight)
      }
      // Some TreeTable pages grow with their content instead of making the
      // tree body the scroll container. In that layout scrollTop is always 0;
      // derive the first visible row from the body's viewport position.
      const bodyTop = scrollElement?.getBoundingClientRect?.().top
      const scrollTop = Number.isFinite(bodyTop) ? Math.max(0, -bodyTop) : 0
      return Math.floor(scrollTop / rowHeight)
    },
    rebuildProgressiveAmountWindow() {
      if (!this.runtimeEffectsActive || !this.hasNodeAmountLoader()) {
        return
      }
      if (this.treeSetting.childrenPagination) {
        // Expanding, paging and collapsing must not abort independent metrics.
        this.startProgressiveAmountLoading(this.nextAmountBatchFresh)
        return
      }
      const scrollElement = this.getTreeAmountScrollElement()
      const batchSize = this.getProgressiveAmountBatchSize()
      const firstVisibleIndex = this.getTreeAmountScrollIndex(scrollElement)
      // Rebase to the batch containing the first visible row. Never use the
      // body's clientHeight here: on auto-height pages it is the full rendered
      // tree height and would enqueue thousands of off-screen siblings.
      const windowEnd = Math.max(
        batchSize,
        Math.ceil((firstVisibleIndex + 1) / batchSize) * batchSize
      )
      const windowNodes = this.collectProgressiveAmountNodes(0, windowEnd + 1)
      const nodes = windowNodes.slice(0, windowEnd)
      const pendingFreshNodeIds = new Set(this.freshAmountNodeIds)
      const refreshWindow = this.nextAmountBatchFresh

      this.cancelAmountLoading()
      this.resetProgressiveAmountLoading()
      this.amountLoadedRowEnd = nodes.length
      this.amountAllRowsScheduled = windowNodes.length <= windowEnd
      // Expanding while an explicit refresh batch is in flight must not turn
      // its retried request back into an ordinary cacheable read.
      nodes.forEach((node) => {
        const nodeId = this.getNodeAmountResourceId(node)
        if (!nodeId || !this.shouldHandleNodeAmount(node)) {
          return
        }
        if (refreshWindow) {
          this.setNodeAmount(node, null)
          this.freshAmountNodeIds.add(String(nodeId))
        } else if (pendingFreshNodeIds.has(String(nodeId))) {
          this.freshAmountNodeIds.add(String(nodeId))
        }
      })
      this.enqueueNodeAmounts(nodes)
    },
    enqueueDirectChildAmounts(children) {
      const batchSize = this.getProgressiveAmountBatchSize()
      const directChildren = (children || []).filter((node) => this.shouldHandleNodeAmount(node))
      const firstBatch = this.treeSetting.childrenPagination
        ? directChildren
        : directChildren.slice(0, batchSize)
      if (!firstBatch.length) {
        return
      }
      this.enqueueNodeAmounts(firstBatch, { fromChildren: true })

      // Inserted children shift the flattened row indexes. Move the scheduled
      // boundary to the last direct child in this first batch so the ordinary
      // scroll trigger loads the next 100 only after half of this batch has
      // passed through the viewport.
      const rows = this.collectExpandedTreeRows(this.treeData)
      const lastChildKey = this.getNodeAmountKey(firstBatch.at(-1))
      const lastChildIndex = rows.findIndex((node) => this.getNodeAmountKey(node) === lastChildKey)
      if (lastChildIndex >= 0) {
        this.amountLoadedRowEnd = Math.max(this.amountLoadedRowEnd, lastChildIndex + 1)
        this.amountAllRowsScheduled = rows.length <= this.amountLoadedRowEnd
      }
    },
    // A page can carry counts alongside its children or fetch them in separate batches.
    // Retrying one branch must not erase a failure on another branch.
    async trackCountRequest(keys, signal, load) {
      const generation = this.amountRequestId
      if (this.countErrors.size) keys.forEach((key) => this.countErrors.delete(key))
      this.pendingCountRequests++
      try {
        return await load()
      } catch (error) {
        if (
          generation === this.amountRequestId &&
          !signal?.aborted &&
          error?.code !== 'ERR_CANCELED' &&
          error?.name !== 'AbortError'
        ) {
          const detail = getErrorResponseMsg(
            error?.response ? error : error?.message || error || ''
          )
          const title = this.$t('TreeCountFailed')
          const message = detail ? `${title} · ${detail}` : title
          keys.forEach((key) => this.countErrors.set(key, message))
        }
        throw error
      } finally {
        if (generation === this.amountRequestId) this.pendingCountRequests--
      }
    },
    async requestNodeAmounts(nodes, signal) {
      const nodeIds = nodes.map((node) => this.getNodeAmountResourceId(node)).filter(Boolean)
      if (!nodeIds.length) {
        return { results: [] }
      }
      const includeDescendants = this.dualResourceCounts || this.assetScope !== '1'
      const fresh = nodeIds.some((nodeId) => this.freshAmountNodeIds.has(String(nodeId)))
      if (typeof this.treeSetting.loadNodeAmounts === 'function') {
        return this.treeSetting.loadNodeAmounts(nodeIds, {
          fresh,
          filters: this.treeRequests.filters,
          includeDescendants,
          nodes,
          signal
        })
      }
      if (typeof this.treeSetting.dataSource?.metrics === 'function') {
        return this.loadFromDataSource('metrics', {
          fresh,
          includeDescendants,
          nodeIds,
          nodes,
          signal
        })
      }
      return this.$axios.post(
        this.treeSetting.countUrl,
        nodeAssetMetricsPayload(nodeIds, {
          fresh,
          includeDescendants,
          includeDirect: this.dualResourceCounts
        }),
        { signal, disableFlashErrorMsg: true }
      )
    },
    enqueueNodeAmounts(nodes, { fromChildren = false } = {}) {
      if (!this.runtimeEffectsActive || !this.hasNodeAmountLoader()) {
        return
      }
      nodes.forEach((node) => {
        const queueKey = this.getNodeAmountKey(node)
        if (
          !queueKey ||
          !this.shouldHandleNodeAmount(node) ||
          Number.isFinite(this.getNodeAmount(node)) ||
          this.amountQueuedIds.has(queueKey)
        ) {
          return
        }
        this.amountQueuedIds.add(queueKey)
        this.amountQueue.push(node)
      })
      if (this.amountQueue.length && !this.amountWorker) {
        this.processAmountQueue(fromChildren || this.loadingSearchCounts)
      }
    },
    enqueueNextProgressiveAmountBatch() {
      if (this.amountAllRowsScheduled || !this.hasNodeAmountLoader()) {
        return
      }
      const batchSize = this.getProgressiveAmountBatchSize()
      const startIndex = this.amountLoadedRowEnd
      const endIndex = startIndex + batchSize
      const nodes = this.collectProgressiveAmountNodes(startIndex, endIndex)
      if (!nodes.length) {
        this.amountAllRowsScheduled = true
        return
      }
      this.amountLoadedRowEnd = startIndex + nodes.length
      this.amountAllRowsScheduled = nodes.length < batchSize
      if (this.nextAmountBatchFresh) {
        nodes.forEach((node) => {
          if (!this.shouldHandleNodeAmount(node)) {
            return
          }
          this.setNodeAmount(node, null)
          const resourceId = this.getNodeAmountResourceId(node)
          if (resourceId) {
            this.freshAmountNodeIds.add(String(resourceId))
          }
        })
        this.nextAmountBatchFresh = false
      }
      this.enqueueNodeAmounts(nodes)
    },
    startProgressiveAmountLoading(fresh = false) {
      if (this.inlineTreeAmounts) return
      if (!this.runtimeEffectsActive) {
        this.nextAmountBatchFresh ||= Boolean(fresh)
        return
      }
      this.resetProgressiveAmountLoading()
      this.nextAmountBatchFresh = Boolean(fresh)
      if (this.treeSetting.childrenPagination) {
        const nodes = this.collectExpandedTreeRows(this.treeData)
        if (fresh) {
          nodes.forEach((node) => {
            const nodeId = this.getNodeAmountResourceId(node)
            if (!nodeId || !this.shouldHandleNodeAmount(node)) {
              return
            }
            this.setNodeAmount(node, null)
            this.freshAmountNodeIds.add(String(nodeId))
          })
        }
        this.amountLoadedRowEnd = nodes.length
        this.amountAllRowsScheduled = true
        this.nextAmountBatchFresh = false
        this.enqueueNodeAmounts(nodes)
        return
      }
      this.enqueueNextProgressiveAmountBatch()
    },
    maybeEnqueueNextProgressiveAmountBatch(scrollElement) {
      if (
        this.amountAllRowsScheduled ||
        this.amountLoadedRowEnd === 0 ||
        this.amountWorker ||
        this.amountQueue.length
      ) {
        return
      }
      const batchSize = this.getProgressiveAmountBatchSize()
      const triggerIndex = Math.max(0, this.amountLoadedRowEnd - Math.ceil(batchSize / 2))
      if (this.getTreeAmountScrollIndex(scrollElement) >= triggerIndex) {
        this.enqueueNextProgressiveAmountBatch()
      }
    },
    cancelAmountScrollFrame() {
      if (this.amountScrollFrame === null) {
        return
      }
      window.cancelAnimationFrame(this.amountScrollFrame)
      this.amountScrollFrame = null
    },
    scheduleProgressiveAmountLoading(scrollElement) {
      if (!this.runtimeEffectsActive || this.amountScrollFrame !== null) {
        return
      }
      this.amountScrollFrame = window.requestAnimationFrame(() => {
        this.amountScrollFrame = null
        const target = scrollElement || this.getTreeAmountScrollElement()
        this.maybeEnqueueNextProgressiveAmountBatch(target)
        this.maybeLoadNextNodeChildrenPage(target)
      })
    },
    handleTreeAmountScroll(event) {
      if (event.target === this.getTreeAmountScrollElement()) {
        this.treeScrolled = event.target.scrollTop > 0
      }
      this.scheduleProgressiveAmountLoading(event.target)
    },
    handleDocumentAmountScroll(event) {
      // The tree handles its own scrolling. Only scrolling an ancestor can
      // move it into view, so a sibling table never needs a tree page check.
      if (!event.target.contains(this.$el)) return
      const scrollElement = this.getTreeAmountScrollElement()
      if (!scrollElement) {
        return
      }
      const rect = scrollElement.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
        return
      }
      this.scheduleProgressiveAmountLoading(scrollElement)
    },
    forceRefreshNodeAmounts(nodes) {
      const uniqueNodes = []
      const nodeKeys = new Set()
      nodes.forEach((node) => {
        const key = this.getNodeAmountKey(node)
        if (!key || nodeKeys.has(key)) {
          return
        }
        nodeKeys.add(key)
        uniqueNodes.push(node)
      })
      if (!uniqueNodes.length) {
        return
      }

      if (this.searchMode) {
        // Callers may provide only a changed leaf and not all affected
        // ancestors. Clearing the bounded snapshot is conservative and keeps
        // restoration correct; visible rows are progressively reloaded.
        this.clearNormalNodeAmounts()
      }

      const pendingLoadedNodes = this.collectProgressiveAmountNodes(
        0,
        this.amountLoadedRowEnd
      ).filter((node) => !Number.isFinite(this.getNodeAmount(node)))
      this.cancelAmountLoading()
      uniqueNodes.forEach((node) => {
        this.setNodeAmount(node, null)
        const nodeId = this.getNodeAmountResourceId(node)
        if (nodeId) {
          this.freshAmountNodeIds.add(String(nodeId))
        }
      })
      this.enqueueNodeAmounts([...uniqueNodes, ...pendingLoadedNodes])
    },
    refreshAssetRelationAmounts(affectedNodeIds) {
      const affectedIds = new Set((affectedNodeIds || []).map(String))
      if (!affectedIds.size) {
        return
      }

      const matchedWithAncestors = []
      const visited = new Set()
      const stack = this.normalTreeData.map((node) => ({ node, ancestors: [] }))
      while (stack.length) {
        const { node, ancestors } = stack.pop()
        const nodeId = this.getNodeAmountResourceId(node)
        if (nodeId && affectedIds.has(String(nodeId))) {
          for (const item of [...ancestors, node]) {
            const key = this.getNodeAmountKey(item)
            if (key && !visited.has(key)) {
              visited.add(key)
              matchedWithAncestors.push(item)
            }
          }
        }
        const nextAncestors = [...ancestors, node]
        for (const child of node.children || []) {
          stack.push({ node: child, ancestors: nextAncestors })
        }
      }

      this.forceRefreshNodeAmounts(matchedWithAncestors)
    },
    async processAmountQueue(delayed) {
      if (!this.runtimeEffectsActive || this.amountWorker) {
        return
      }
      const requestId = this.amountRequestId
      const controller = new AbortController()
      this.amountWorker = { controller, delayed }

      try {
        while (this.amountQueue.length) {
          if (requestId !== this.amountRequestId) {
            return
          }
          await this.yieldToBrowser()
          if (requestId !== this.amountRequestId) {
            return
          }
          const batch = this.amountQueue.splice(
            0,
            this.treeSetting.amountBatchSize || this.amountQueue.length
          )
          if (!batch.length) {
            continue
          }
          const response = await this.trackCountRequest(
            batch.map((node) => this.getNodeAmountKey(node)),
            controller.signal,
            () => this.requestNodeAmounts(batch, controller.signal)
          ).catch((error) => {
            if (
              controller.signal.aborted ||
              error?.code === 'ERR_CANCELED' ||
              error?.name === 'AbortError'
            ) {
              throw error
            }
            // A failed batch should leave these counts blank without discarding
            // other queued pages. Release its keys so a later refresh can retry.
            this.$log?.warn?.('Load tree node amounts failed', error)
            return []
          })
          if (requestId !== this.amountRequestId) {
            return
          }
          const results = Array.isArray(response) ? response : response?.results || []
          const amountMap = new Map(
            results.map((item) => [
              this.getAmountResultKey(item),
              this.dualResourceCounts
                ? { 0: item.count, 1: item.direct_count }
                : this.treeSetting.amountColumns
                  ? item.metrics
                  : Number(item.assets_amount ?? item.amount ?? item.count ?? item.value)
            ])
          )
          batch.forEach((node) => {
            const nodeId = String(this.getNodeAmountResourceId(node))
            const amountKey = this.getNodeAmountKey(node)
            const amount = amountMap.get(amountKey) ?? amountMap.get(nodeId)
            if (amount != null) {
              this.setNodeAmount(node, amount)
            }
            this.amountQueuedIds.delete(amountKey)
            this.freshAmountNodeIds.delete(nodeId)
          })
        }
      } catch (error) {
        if (requestId !== this.amountRequestId) {
          return
        }
        if (error?.code !== 'ERR_CANCELED' && error?.name !== 'AbortError') {
          this.$log?.warn?.('Load tree node amounts failed', error)
        }
        this.amountQueue = []
        this.amountQueuedIds.clear()
        this.freshAmountNodeIds.clear()
      } finally {
        if (requestId === this.amountRequestId) {
          this.amountWorker = null
          if (this.amountQueue.length) {
            this.processAmountQueue(delayed)
          } else {
            this.scheduleProgressiveAmountLoading()
          }
        }
      }
    },
    async requestTree(url, params = {}, options = {}) {
      return this.$axios.get(url, {
        params,
        signal: options.signal,
        'axios-retry': {
          retries: 20,
          retryCondition: (error) =>
            axiosRetry.isNetworkOrIdempotentRequestError(error) || error.response?.status === 409,
          shouldResetTimeout: true,
          retryDelay: () => 5000
        }
      })
    },
    getRefreshUrl(refresh) {
      const url = this.treeSetting.structureUrl || this.treeSetting.treeUrl || ''
      if (refresh && url.includes('/perms/') && !url.includes('rebuild_tree')) {
        return appendUrlParam(url, 'rebuild_tree', 1)
      }
      return url
    },
    reconcileExpandedSnapshot(roots, source) {
      if (!(source instanceof Set)) {
        return null
      }
      const knownKeys = new Set()
      const stack = [...roots]
      while (stack.length) {
        const node = stack.pop()
        knownKeys.add(String(node.id))
        if (node.children?.length) {
          stack.push(...node.children)
        }
      }
      return new Set([...source].filter((key) => knownKeys.has(String(key))))
    },
    async expandSearchTree(requestId, expandedKeys) {
      await this.$nextTick()
      if (requestId !== this.searchRequestId) return false
      await this.expandInitialNodes(expandedKeys)
      return requestId === this.searchRequestId
    },
    async restoreDeferredNormalTree(requestId) {
      if (!this.normalTreeDeferredBySearch || this.searchMode) {
        return false
      }
      const restoredCurrentNode = this.currentNode
        ? this.findTreeNodeIn(this.normalTreeData, this.currentNode.id)
        : null
      const expandedKeys = this.normalExpandedNodeIds ? [...this.normalExpandedNodeIds] : null
      this.nodeAmounts = this.normalNodeAmounts || new Map()
      this.normalNodeAmounts = null
      this.treeData = this.normalTreeData
      this.treeNodeCount = this.normalTreeNodeCount
      this.normalTreeDeferredBySearch = false
      this.treeKey += 1
      if (!(await this.expandSearchTree(requestId, expandedKeys))) return false
      this.currentNode = restoredCurrentNode
      this.$refs.tree?.setCurrentKey(restoredCurrentNode?.id ?? null)
      this.normalExpandedNodeIds = null
      return true
    },
    loadRoot(refresh = false, freshAmounts = refresh) {
      this.cancelNodeMove()
      this.rootLoadPromise = this.fetchRoot(refresh, freshAmounts)
      return this.rootLoadPromise
    },
    async fetchRoot(refresh, freshAmounts) {
      const requestId = ++this.structureRequestId
      const searchGenerationAtStart = this.searchRequestId
      const searchOwnedTreeAtStart = this.searchMode || this.searchLoading
      const previousNormalTreeHadNodes = this.normalTreeData.length > 0
      const previousExpandedSnapshot =
        this.normalExpandedNodeIds ??
        (!this.searchMode && (previousNormalTreeHadNodes || this.expandedNodeIds.size)
          ? new Set(this.expandedNodeIds)
          : null)
      this.structureAbortController?.abort()
      this.childrenAbortControllers.forEach((item) => item.abort())
      this.childrenAbortControllers.clear()
      const controller = new AbortController()
      this.structureAbortController = controller
      if (!searchOwnedTreeAtStart) {
        this.cancelAmountLoading()
        this.resetProgressiveAmountLoading()
      }
      const staticMode = this.treeSetting.loadMode === X_TREE_LOAD_MODES.STATIC
      const url = staticMode ? '' : this.getRefreshUrl(refresh)
      const initialData = staticMode
        ? this.treeSetting.initialData
        : refresh
          ? null
          : this.treeSetting.initialData
      const hasInitialData =
        initialData != null && (staticMode || !Array.isArray(initialData) || initialData.length > 0)
      const rootLoader = staticMode ? null : this.treeSetting.loadRoot
      const dataSourceRoot = staticMode ? null : this.treeSetting.dataSource?.root
      if (
        !url &&
        !hasInitialData &&
        typeof rootLoader !== 'function' &&
        typeof dataSourceRoot !== 'function'
      ) {
        this.structureAbortController = null
        this.structureLoading = false
        this.normalTreeData = []
        this.normalTreeNodeCount = 0
        if (this.searchMode || this.searchLoading) {
          this.normalNodeAmounts = new Map()
          this.normalExpandedNodeIds = null
          this.normalTreeDeferredBySearch = true
        } else {
          this.nodeAmounts.clear()
          this.treeData = []
          this.treeNodeCount = 0
          this.normalTreeDeferredBySearch = false
        }
        return
      }
      this.structureLoading = true
      try {
        const response = hasInitialData
          ? initialData
          : typeof rootLoader === 'function'
            ? await rootLoader({ refresh, signal: controller.signal, tree: this })
            : typeof dataSourceRoot === 'function'
              ? await this.loadFromDataSource('root', {
                  refresh,
                  signal: controller.signal
                })
              : await this.requestTree(url, {}, { signal: controller.signal })
        const normalized = await this.normalizeTreeAsync(
          response,
          () => requestId === this.structureRequestId
        )
        if (!normalized || requestId !== this.structureRequestId) {
          return
        }
        this.applyRootChildrenPagination(normalized.roots, response)
        this.nodeChildrenViewSources.clear()
        const normalAmounts = this.collectInitialNodeAmounts(normalized.roots)
        this.normalTreeData = normalized.roots
        this.normalTreeNodeCount = normalized.count
        const searchGenerationChanged = this.searchRequestId !== searchGenerationAtStart
        const searchOwnsVisibleTree =
          (this.searchMode || this.searchLoading) &&
          (searchOwnedTreeAtStart || searchGenerationChanged)
        if (searchOwnsVisibleTree) {
          // Root and search requests deliberately run independently. Keep the
          // new normal structure/metrics as a restore snapshot, but never let
          // a slow root response replace (or clear amounts from) a pending or
          // already-visible search tree.
          this.normalNodeAmounts = normalAmounts
          this.normalExpandedNodeIds = this.reconcileExpandedSnapshot(
            normalized.roots,
            previousExpandedSnapshot
          )
          this.normalTreeDeferredBySearch = true
          this.$emit('tree-init-finish', this)
          return
        }
        this.nodeAmounts = normalAmounts
        this.treeData = this.normalTreeData
        this.treeNodeCount = normalized.count
        this.normalNodeAmounts = null
        this.normalExpandedNodeIds = null
        this.normalTreeDeferredBySearch = false
        this.searchMode = false
        this.treeKey += 1
        await this.$nextTick()
        await this.expandInitialNodes()
        this.$emit('tree-init-finish', this)
        this.startProgressiveAmountLoading(freshAmounts)
        this.scheduleProgressiveAmountLoading()
      } catch (error) {
        if (
          requestId !== this.structureRequestId ||
          error?.code === 'ERR_CANCELED' ||
          error?.name === 'AbortError'
        ) {
          return
        }
        throw error
      } finally {
        if (requestId === this.structureRequestId) {
          this.structureAbortController = null
          this.structureLoading = false
        }
      }
    },
    async expandInitialNodes(expandedKeysOverride = null) {
      this.suppressExpandAmountLoading = true
      try {
        this.expandedNodeIds.clear()
        if (this.useVirtualTree) {
          const keys = expandedKeysOverride || this.initialExpandedKeys
          keys.forEach((key) => this.expandedNodeIds.add(String(key)))
          this.$refs.tree?.setExpandedKeys(keys)
          if (!this.searchMode) {
            // TreeV2's setExpandedKeys does not emit node-expand. Load the
            // initial branches without blocking tree initialization or metrics.
            keys.forEach((key) => {
              const data = this.$refs.tree?.getNode(key)?.data
              if (data) {
                this.loadVirtualNodeChildren(data)
              }
            })
          }
          await this.revealOperationNode()
          return
        }
        if (this.searchMode) {
          const stack = [...this.treeData]
          while (stack.length) {
            const item = stack.pop()
            if (item.children?.length) {
              this.expandedNodeIds.add(String(item.id))
              this.$refs.tree?.getNode(item.id)?.expand()
              stack.push(...item.children)
            }
          }
          await this.revealOperationNode()
          return
        }
        const keys = expandedKeysOverride || this.initialExpandedKeys
        keys.forEach((key) => {
          this.expandedNodeIds.add(String(key))
          this.$refs.tree?.getNode(key)?.expand()
        })
        await this.revealOperationNode()
      } finally {
        await this.$nextTick()
        this.suppressExpandAmountLoading = false
      }
    },
    getOperationNodePath() {
      const operationNodeId = this.treeSetting.operationNodeId
      if (operationNodeId === undefined || operationNodeId === null || operationNodeId === '') {
        return []
      }

      const stack = this.normalTreeData.map((node) => ({ node, parent: null }))
      while (stack.length) {
        const entry = stack.pop()
        if (this.isOperationTarget(entry.node)) {
          const path = []
          let current = entry
          while (current) {
            path.unshift(current.node)
            current = current.parent
          }
          return path
        }
        for (const child of entry.node.children || []) {
          stack.push({ node: child, parent: entry })
        }
      }
      return []
    },
    async revealOperationNode() {
      const path = this.getOperationNodePath()
      if (!path.length) {
        return
      }

      const target = path.at(-1)
      path.slice(0, -1).forEach((node) => {
        this.expandedNodeIds.add(String(node.id))
        if (!this.useVirtualTree) {
          this.$refs.tree?.getNode(node.id)?.expand()
        }
      })

      if (this.useVirtualTree) {
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
        await this.$nextTick()
        this.$refs.tree?.scrollToNode(target.id, 'center')
        return
      }

      await this.$nextTick()
      const container = this.getTreeAmountScrollElement()
      const element = container?.querySelector('.x-tree__node.is-operation-target')
      if (!container || !element) {
        return
      }
      const containerRect = container.getBoundingClientRect()
      const elementRect = element.getBoundingClientRect()
      container.scrollTop +=
        elementRect.top - containerRect.top - (containerRect.height - elementRect.height) / 2
    },
    requestNodeChildren(parent, options = {}) {
      const { level = 0, next = '', signal } = options
      const payload = {
        append: Boolean(next),
        level,
        next,
        parent,
        signal,
        tree: this
      }
      const childrenLoader = this.treeSetting.loadChildren
      const dataSourceChildren = this.treeSetting.dataSource?.children
      if (typeof childrenLoader === 'function') {
        return childrenLoader(payload)
      }
      if (typeof dataSourceChildren === 'function') {
        return this.loadFromDataSource('children', payload)
      }
      if (parent._movedNodeId && (!next || !/[?&]id=/.test(next))) {
        // The asset API resolves id before parent_key, including on old cursor URLs.
        return this.requestTree(
          next || this.treeSetting.treeUrl,
          { id: parent._movedNodeId },
          { signal }
        )
      }
      if (next) {
        return this.requestTree(next, {}, { signal })
      }
      return this.requestTree(
        this.treeSetting.treeUrl,
        this.treeSetting.treeUrl.includes('/api/v1/assets/nodes/')
          ? { parent_key: parent.meta?.data?.tree_key ?? parent.id }
          : { key: parent.id, n: parent.name, lv: level },
        { signal }
      )
    },
    async requestFirstPopulatedNodeChildren(parent, options = {}) {
      let response = await this.requestNodeChildren(parent, options)
      let children = this.normalizeNodeChildrenResponse(response, parent)
      let pagination = this.getNodeChildrenPagination(response)
      const visitedCursors = new Set()
      while (
        !options.signal?.aborted &&
        !children.length &&
        pagination?.hasMore &&
        pagination.next
      ) {
        const cursorKey =
          typeof pagination.next === 'string' ? pagination.next : JSON.stringify(pagination.next)
        if (visitedCursors.has(cursorKey)) {
          break
        }
        visitedCursors.add(cursorKey)
        response = await this.requestNodeChildren(parent, {
          ...options,
          next: pagination.next
        })
        children = this.normalizeNodeChildrenResponse(response, parent)
        pagination = this.getNodeChildrenPagination(response)
      }
      return { children, response }
    },
    storeLoadedNodeChildren(parent, response, normalizedChildren = null) {
      const children = normalizedChildren || this.normalizeNodeChildrenResponse(response, parent)
      const pagination = this.applyNodeChildrenPagination(parent, response)
      // Keep successfully loaded children on the data object. Besides
      // avoiding duplicate lazy requests, this lets an async search swap the
      // visible tree out and later restore the exact expanded structure.
      parent.children = children
      parent._childrenProjection = false
      parent._reloadProjectedChildren = false
      parent._isLeaf = children.length === 0 && !pagination?.hasMore
      this.rememberNodeChildrenViewSource(parent, children, { replace: true })
      return children
    },
    registerLoadedNodeChildren(children) {
      if (!children.length) {
        return
      }
      this.treeNodeCount += children.length
      if (!this.searchMode) {
        this.normalTreeNodeCount = this.treeNodeCount
      }
    },
    async loadNode(node, resolve, reject) {
      if (node.level === 0) {
        resolve(this.treeData)
        return
      }
      const reloadProjectedChildren = Boolean(
        this.isNodeChildrenProjection(node.data) && node.data?._reloadProjectedChildren
      )
      if ((node.data?.children?.length && !reloadProjectedChildren) || node.data?._isLeaf) {
        if (node.data?.children?.length) {
          this.rememberNodeChildrenViewSource(node.data, node.data.children)
        }
        resolve(node.data?.children || [])
        return
      }
      // A drop onto a branch that is already opening must join its lazy load.
      const next = reloadProjectedChildren ? undefined : node.data._childrenPagination?.next
      node.data._childrenLoading = this.fetchLazyNodeChildren(node, resolve, reject, next)
      return node.data._childrenLoading
    },
    async fetchLazyNodeChildren(node, resolve, reject, next) {
      const requestKey = String(node.data.id)
      this.childrenAbortControllers.get(requestKey)?.abort()
      const controller = new AbortController()
      this.childrenAbortControllers.set(requestKey, controller)
      try {
        const { children: normalizedChildren, response } =
          await this.requestFirstPopulatedNodeChildren(node.data, {
            level: node.level,
            next,
            signal: controller.signal
          })
        if (controller.signal.aborted) {
          reject?.()
          node.loading = false
          return
        }
        const children = this.storeLoadedNodeChildren(node.data, response, normalizedChildren)
        resolve(children)
        this.registerLoadedNodeChildren(children)
        await this.$nextTick()
        this.scheduleProgressiveAmountLoading()
        if (
          children.length &&
          this.expandedNodeIds.has(String(node.data.id)) &&
          !this.suppressExpandAmountLoading
        ) {
          // Expanding a node owns only its direct children. Do not rebuild the
          // whole flattened window, which would also enqueue later siblings.
          this.enqueueDirectChildAmounts(children)
        }
      } catch {
        // Resolving an error as [] marks Element Plus' lazy node as loaded and
        // permanently prevents retries. reject() only clears its loading state;
        // it does not throw or surface an error when refresh/unmount aborts the
        // request, and a real network/5xx failure can be retried by expanding.
        if (typeof reject === 'function') {
          reject()
        } else {
          node.loading = false
        }
      } finally {
        if (this.childrenAbortControllers.get(requestKey) === controller) {
          node.data._childrenLoading = false
          this.childrenAbortControllers.delete(requestKey)
        }
      }
    },
    async loadVirtualNodeChildren(data) {
      if (data?._childrenLoading) return data._childrenLoading
      const reloadProjectedChildren = Boolean(
        this.isNodeChildrenProjection(data) && data?._reloadProjectedChildren
      )
      // The root response may already contain an empty first child page.
      // Its pagination cursor must own the next request, not a second lazy load.
      if (
        !this.isLazyLoad ||
        data?._isLeaf ||
        ((data?.children?.length || data?._childrenPagination?.hasMore) && !reloadProjectedChildren)
      ) {
        return
      }
      data._childrenLoading = this.fetchVirtualNodeChildren(data)
      try {
        await data._childrenLoading
      } finally {
        data._childrenLoading = false
      }
    },
    async fetchVirtualNodeChildren(data) {
      const requestKey = String(data.id)
      this.childrenAbortControllers.get(requestKey)?.abort()
      const controller = new AbortController()
      this.childrenAbortControllers.set(requestKey, controller)
      try {
        const { children: normalizedChildren, response } =
          await this.requestFirstPopulatedNodeChildren(data, {
            signal: controller.signal
          })
        if (controller.signal.aborted) {
          return
        }
        const children = this.storeLoadedNodeChildren(data, response, normalizedChildren)
        this.registerLoadedNodeChildren(children)
        if (data._isLeaf && this.moveTargetId !== data.id) this.expandedNodeIds.delete(requestKey)
        updateVirtualRows(this, this.virtualMoveRows())
        await this.$nextTick()
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
        if (this.expandedNodeIds.has(String(data.id))) {
          // Initial expansion calls this loader without a node-expand event.
          // Queue its children here as well; the amount queue deduplicates them.
          this.enqueueDirectChildAmounts(children)
        }
        this.scheduleProgressiveAmountLoading()
      } catch (error) {
        if (error?.code !== 'ERR_CANCELED' && error?.name !== 'AbortError') {
          if (!controller.signal.aborted) this.collapseEmptyVirtualBranch(data)
          this.$log?.warn?.('Load tree node children failed', error)
        }
      } finally {
        if (this.childrenAbortControllers.get(requestKey) === controller) {
          this.childrenAbortControllers.delete(requestKey)
        }
      }
    },
    async handleNodeExpand(data) {
      if (data?.id !== undefined && data?.id !== null) {
        this.expandedNodeIds.add(String(data.id))
      }
      if (this.suppressExpandAmountLoading) {
        return
      }
      if (this.useVirtualTree) {
        await this.loadVirtualNodeChildren(data)
      }
      await this.$nextTick()
      this.enqueueDirectChildAmounts(data?.children)
      this.scheduleProgressiveAmountLoading()
    },
    async handleNodeCollapse(data) {
      if (this.pendingMove?.targetAncestors.some((parent) => parent.id === data.id)) {
        this.cancelNodeMove()
      }
      this.clearCollapsedBranchState(data)
      if (this.searchMode && this.isNodeChildrenProjection(data)) {
        const node = this.$refs.tree?.getNode?.(data.id)
        if (node?.loaded) {
          data._reloadProjectedChildren = true
          node.loaded = false
        }
      }
      if (this.suppressExpandAmountLoading) {
        return
      }
      await this.$nextTick()
      this.rebuildProgressiveAmountWindow()
    },
    clearCollapsedBranchState(data) {
      if (data?.id === undefined || data?.id === null) {
        return
      }
      const visited = new Set()
      const stack = [data]
      while (stack.length) {
        const node = stack.pop()
        const key = String(node?.id ?? '')
        if (!key || visited.has(key)) {
          continue
        }
        visited.add(key)
        this.expandedNodeIds.delete(key)

        // A filtered child view may hide part of the loaded branch. Clear both
        // the visible children and their remembered source so a hidden expanded
        // descendant cannot make Element Plus reopen this collapsed ancestor.
        const sourceChildren = this.nodeChildrenViewSources.get(key)?.children || []
        stack.push(...(node.children || []), ...sourceChildren)
      }
    },
    filterNode(query, node) {
      return this.getNodeLabel(node).toLocaleLowerCase().includes(query.toLocaleLowerCase())
    },
    handleSearchInput(value) {
      if (!value.trim()) {
        this.debouncedSearch.cancel()
        return this.searchTree('')
      }
      this.debouncedSearch(value.trim())
    },
    async handleTreeToolCommand(command) {
      if (command === 'collapse') return this.collapseAll()
      if (command === 'expand-root') return this.expandRoot()
      if (command === 'refresh') {
        // Programmatic refreshes must never run a user-initiated mutation.
        const beforeRefresh = this.treeSetting.callback?.beforeManualRefresh
        if (!beforeRefresh && !this.treeListSearch) {
          return this.showToolbar ? this.refresh() : this.$emit('refresh')
        }
        if (this.manualRefreshLoading) return
        this.manualRefreshLoading = true
        try {
          await beforeRefresh?.()
          // Keep both search inputs. Refreshing the tree alone must not
          // replay the previous selection or implicitly reload the list.
          this.clearSelection()
          if (this.runtimeEffectsActive) {
            await this.reloadListTree({ fresh: true })
          } else this.pendingListTreeRefresh = true
        } catch (error) {
          if (!error.response) this.$message.error(this.$t('LoadFailed'))
        } finally {
          this.manualRefreshLoading = false
        }
      }
    },
    closeToolsDropdown() {
      this.$nextTick(() => this.$refs.toolsDropdown?.handleClose?.())
    },
    toggleSearch() {
      this.toggleSearchVisibility()
      if (!this.searchVisible) {
        this.searchValue = ''
        this.debouncedSearch.cancel()
        // Closing an unused search field must preserve manually expanded branches.
        if (this.searchMode || this.searchLoading) this.searchTree('')
      }
    },
    focusSearchInput() {
      const generation = this.runtimeEffectsGeneration
      this.$nextTick(() => {
        if (!this.isRuntimeEffectsCurrent(generation)) {
          return
        }
        window.cancelAnimationFrame(this.searchFocusFrame)
        this.searchFocusFrame = window.requestAnimationFrame(() => {
          this.searchFocusFrame = null
          if (!this.isRuntimeEffectsCurrent(generation)) {
            return
          }
          const input = this.$refs.searchInput
          input?.focus?.()
          const nativeInput = input?.input || input?.$el?.querySelector?.('input')
          nativeInput?.focus?.({ preventScroll: true })
        })
      })
    },
    async filterTreeByPredicate(matches, isCurrent, limit) {
      const entries = []
      const stack = []
      const matchedIds = new Map()
      let truncated = false
      const chunkSize = 2000
      for (let index = this.normalTreeData.length - 1; index >= 0; index -= 1) {
        stack.push({ node: this.normalTreeData[index], parentIndex: -1 })
      }

      while (stack.length) {
        const { node, parentIndex } = stack.pop()
        const entryIndex = entries.length
        // Count a resource once across mounts, keeping every path to it.
        let matched = Boolean(matches(node))
        if (matched && limit) {
          const type = node.meta?.type
          const id = node.meta?.data?.resource_id ?? node.meta?.data?.id ?? node.id
          if (!matchedIds.has(type)) matchedIds.set(type, new Set())
          const ids = matchedIds.get(type)
          if (ids.size < limit || ids.has(id)) ids.add(id)
          else {
            matched = false
            truncated = true
          }
        }
        entries.push({
          matches: matched,
          node,
          parentIndex
        })
        const children = node.children || []
        for (let index = children.length - 1; index >= 0; index -= 1) {
          stack.push({ node: children[index], parentIndex: entryIndex })
        }
        if (entries.length % chunkSize === 0) {
          await this.yieldToBrowser()
          if (!isCurrent()) {
            return null
          }
        }
      }

      const visibleIndexes = new Set()
      for (let index = 0; index < entries.length; index += 1) {
        if (entries[index].matches) {
          let cursor = index
          while (cursor >= 0 && !visibleIndexes.has(cursor)) {
            visibleIndexes.add(cursor)
            cursor = entries[cursor].parentIndex
          }
        }
        if ((index + 1) % chunkSize === 0) {
          await this.yieldToBrowser()
          if (!isCurrent()) {
            return null
          }
        }
      }

      const clones = new Map()
      const roots = []
      for (let index = 0; index < entries.length; index += 1) {
        if (!visibleIndexes.has(index)) {
          continue
        }
        const entry = entries[index]
        const clone = {
          ...entry.node,
          children: []
        }
        clones.set(index, clone)
        const parent = clones.get(entry.parentIndex)
        if (parent) {
          parent.children.push(clone)
        } else {
          roots.push(clone)
        }
        if ((index + 1) % chunkSize === 0) {
          await this.yieldToBrowser()
          if (!isCurrent()) {
            return null
          }
        }
      }
      let cloneIndex = 0
      for (const node of clones.values()) {
        node._isLeaf = node.children.length === 0
        cloneIndex += 1
        if (cloneIndex % chunkSize === 0) {
          await this.yieldToBrowser()
          if (!isCurrent()) {
            return null
          }
        }
      }
      return { count: visibleIndexes.size, roots, truncated }
    },
    filterTreeLocally(keyword, isCurrent, limit) {
      const query = keyword.toLocaleLowerCase()
      return this.filterTreeByPredicate(
        (node) => this.getNodeLabel(node).toLocaleLowerCase().includes(query),
        isCurrent,
        limit
      )
    },
    async showOnlyNodes(nodeIds, options = {}) {
      this.cancelNodeMove()
      const includedIds = new Set(
        Array.from(nodeIds || [])
          .filter((id) => id !== undefined && id !== null && id !== '')
          .map(String)
      )
      const query = String(options.keyword ?? this.searchValue)
        .trim()
        .toLocaleLowerCase()
      const requestId = ++this.searchRequestId
      this.debouncedSearch.cancel()
      this.searchAbortController?.abort()
      this.searchAbortController = null
      this.searchLoading = false
      this.cancelAmountLoading()

      const filtered = await this.filterTreeByPredicate(
        (node) => {
          const ids = [this.getNodeAmountResourceId(node), node?.id]
          const selected = ids.some(
            (id) => id !== undefined && id !== null && includedIds.has(String(id))
          )
          return selected && (!query || this.getNodeLabel(node).toLocaleLowerCase().includes(query))
        },
        () => requestId === this.searchRequestId,
        query && (options.context?.limit ?? this.treeSetting.searchLimit)
      )
      if (!filtered || requestId !== this.searchRequestId) {
        return
      }
      this.cancelAmountLoading()
      if (!this.searchMode && !this.normalTreeDeferredBySearch) {
        this.normalNodeAmounts = new Map(this.nodeAmounts)
        this.normalExpandedNodeIds = new Set(this.expandedNodeIds)
      } else if (!this.localFilterMode && this.normalNodeAmounts) {
        this.nodeAmounts.forEach((amount, key) => this.normalNodeAmounts.set(key, amount))
        this.nodeAmounts = new Map(this.normalNodeAmounts)
      }

      this.localFilterMode = true
      this.localFilterNodeIds = includedIds
      this.resultKeyword = query
      this.searchMode = true
      this.treeData = filtered.roots
      this.treeNodeCount = filtered.count
      this.treeKey += 1
      if (!(await this.expandSearchTree(requestId))) return
      const currentNode = this.currentNode
        ? this.findTreeNodeIn(this.treeData, this.currentNode.id)
        : null
      this.currentNode = currentNode
      this.$refs.tree?.setCurrentKey(currentNode?.id ?? null)
      this.notifySearchState({
        active: Boolean(query),
        keyword: query,
        resultCount: filtered.count,
        selectedOnly: true,
        truncated: filtered.truncated,
        ...options.context
      })
      this.startProgressiveAmountLoading()
    },
    restoreAllNodes({ preserveSearch = false } = {}) {
      this.localFilterMode = false
      this.localFilterNodeIds.clear()
      if (!preserveSearch) this.searchValue = ''
      this.debouncedSearch.cancel()
      return this.searchTree(this.searchValue.trim())
    },
    notifySearchState(state) {
      this.treeSetting.callback?.onSearchStateChange?.(state)
      this.$emit('search-state-change', state)
    },
    async searchTree(keyword, context = {}, freshAmounts = false) {
      this.cancelNodeMove()
      if (keyword) {
        const limit = Math.min(this.treeSetting.searchLimit, treeSearchLimit(context.limit))
        context = { ...context, limit }
      }
      this.lastSearchKeyword = keyword
      this.lastSearchContext = context
      if (this.localFilterMode) {
        return this.showOnlyNodes(this.localFilterNodeIds, { context, keyword })
      }
      const requestId = ++this.searchRequestId
      this.searchAbortController?.abort()
      const controller = new AbortController()
      this.searchAbortController = controller
      this.cancelAmountLoading()
      this.searchLoading = Boolean(keyword)
      try {
        await this.runTreeSearch({ keyword, context, freshAmounts, controller, requestId })
      } finally {
        if (requestId === this.searchRequestId) {
          this.searchAbortController = null
          this.searchLoading = false
        }
      }
    },
    async runTreeSearch({ keyword, context, freshAmounts, controller, requestId }) {
      if (!keyword) {
        const restoredCurrentNode = this.currentNode
          ? this.findTreeNodeIn(this.normalTreeData, this.currentNode.id)
          : null
        const expandedKeys = this.normalExpandedNodeIds ? [...this.normalExpandedNodeIds] : null
        if (this.normalNodeAmounts) {
          this.nodeAmounts = this.normalNodeAmounts
          this.normalNodeAmounts = null
        }
        this.searchMode = false
        this.treeData = this.normalTreeData
        this.treeNodeCount = this.normalTreeNodeCount
        this.treeKey += 1
        if (!(await this.expandSearchTree(requestId, expandedKeys))) return
        this.currentNode = restoredCurrentNode
        this.$refs.tree?.setCurrentKey(restoredCurrentNode?.id ?? null)
        this.normalExpandedNodeIds = null
        this.normalTreeDeferredBySearch = false
        this.notifySearchState({ active: false, keyword: '', ...context })
        this.startProgressiveAmountLoading()
        return
      }

      const searchLoader = this.treeSetting.search
      const dataSourceSearch = this.treeSetting.dataSource?.search
      const remoteSearch =
        typeof searchLoader === 'function' || typeof dataSourceSearch === 'function'
      let filtered
      let metadata = {}
      try {
        if (remoteSearch) {
          const payload = {
            ...context,
            keyword,
            signal: controller.signal,
            tree: this
          }
          const response =
            typeof searchLoader === 'function'
              ? await searchLoader(payload)
              : await this.loadFromDataSource('search', payload)
          const normalized = await this.normalizeTreeAsync(
            response,
            () => requestId === this.searchRequestId
          )
          if (!normalized) {
            return
          }
          filtered = normalized
          metadata = Array.isArray(response)
            ? {}
            : {
                assetLimit: response?.asset_limit,
                assetTruncated: Boolean(response?.asset_truncated),
                hasMore: Boolean(response?.has_more),
                limit: response?.limit ?? context.limit,
                matchedAssetCount: response?.matched_asset_count,
                matchedCount: response?.matched_count,
                matchedNodeCount: response?.matched_node_count,
                nodeLimit: response?.node_limit,
                nodeTruncated: Boolean(response?.node_truncated),
                returnedAssetCount: response?.returned_asset_count,
                returnedCount: response?.returned_count,
                returnedNodeCount: response?.returned_node_count,
                total: response?.total,
                truncated: Boolean(response?.truncated || response?.has_more)
              }
        } else {
          // Initial loading and list-filter changes can overlap local search.
          // Filter the new snapshot, never a previous list's results.
          if (this.structureLoading) {
            await this.rootLoadPromise
            if (requestId !== this.searchRequestId) return
          }
          filtered = await this.filterTreeLocally(
            keyword,
            () => requestId === this.searchRequestId,
            context.limit
          )
          metadata.truncated = filtered?.truncated
        }
      } catch (error) {
        if (
          requestId !== this.searchRequestId ||
          error?.code === 'ERR_CANCELED' ||
          error?.name === 'AbortError'
        ) {
          return
        }
        this.$log?.warn?.('Search tree failed', error)
        this.notifySearchState({
          active: this.searchMode,
          error,
          keyword,
          ...context
        })
        // Search starts by stopping the existing progressive worker. A real
        // failure keeps the previous tree visible, so resume its unfinished
        // metric batches before returning. Superseded/aborted requests are
        // handled by the newer request and exit above.
        await this.restoreDeferredNormalTree(requestId)
        if (requestId === this.searchRequestId) this.startProgressiveAmountLoading(freshAmounts)
        return
      }
      if (!filtered || requestId !== this.searchRequestId) {
        return
      }
      if (!this.searchMode && !this.normalTreeDeferredBySearch) {
        this.normalNodeAmounts = new Map(this.nodeAmounts)
        this.normalExpandedNodeIds ??= new Set(this.expandedNodeIds)
      }
      this.resultKeyword = keyword
      this.searchMode = true
      this.treeData = filtered.roots
      this.treeNodeCount = filtered.count
      // Normalization moves inline totals off the nodes into a separate map.
      // Local filtering only changes visibility, so reuse the same totals.
      if (remoteSearch) this.initializeNodeAmounts(filtered.roots)
      else this.nodeAmounts = new Map(this.normalNodeAmounts)
      this.treeKey += 1
      if (!(await this.expandSearchTree(requestId))) return
      this.notifySearchState({
        active: true,
        keyword,
        resultCount: filtered.count,
        ...context,
        ...metadata
      })
      this.startProgressiveAmountLoading(freshAmounts)
    },
    async refresh() {
      this.hideRMenu()
      this.debouncedSearch.cancel()
      this.searchValue = ''
      this.searchRequestId += 1
      this.searchAbortController?.abort()
      this.searchAbortController = null
      this.searchLoading = false
      this.searchMode = false
      this.localFilterMode = false
      this.localFilterNodeIds.clear()
      this.normalTreeDeferredBySearch = false
      this.normalNodeAmounts = null
      this.normalExpandedNodeIds = null
      this.treeSetting.callback?.beforeRefresh?.()
      await this.treeSetting.callback?.refresh?.()
      await this.loadRoot(true)
    },
    setResourceCounts(values) {
      this.countsVisible = values.length > 0
      if (!this.treeSetting.showAssetScope) return
      const previousScope = this.selectedResourceScope ?? this.assetScope
      this.bothCounts = values.length > 1
      this.selectedResourceScope = this.bothCounts && this.currentNode ? previousScope : null
      // Adding a column does not change which list the user is reading.
      if (values.length !== 1) return
      this.assetScope = values[0]
      setAssetScopeValue(this.$cookie, this.treeSetting, this.assetScope)
      if (previousScope === this.assetScope) return
      this.treeSetting.callback?.onAssetScopeChange?.(this.assetScope, this.currentNode)
      if (this.currentNode) this.handleNodeLabelClick(null, this.currentNode)
    },
    guardMoveInteraction(event) {
      if (!this.moveLocked || event.key === 'Tab') return
      if (event.type === 'click' && event.target.closest('.x-tree__move-actions')) return
      // A focused button would otherwise turn Enter or Space into a move.
      event.preventDefault()
      event.stopPropagation()
    },
    handleTreeKeydown(event) {
      if (this.moveLocked) return
      return navigateTree(event, this)
    },
    handleNodeRowClick(data, node, ...args) {
      if (this.isLeafNode(data)) {
        // Both tree components pass the mouse event last, after different node arguments.
        this.handleNodeLabelClick(args.at(-1), data)
      } else if (this.useVirtualTree) {
        // TreeV2's automatic row expansion also toggles leaves, so only toggle branches here.
        const tree = this.$refs.tree
        if (node.expanded) {
          tree?.collapseNode(node)
        } else {
          tree?.expandNode(node)
        }
      }
    },
    handleNodeLabelClick(event, data, amountKey, refresh = false) {
      if (
        typeof this.treeSetting.beforeNodeSelect === 'function' &&
        this.treeSetting.beforeNodeSelect(event, data, { tree: this }) === false
      ) {
        return
      }
      if (!this.isNodeSelectable(data)) {
        this.toggleNodeExpansion(data)
        return
      }
      this.currentNode = data
      this.$refs.tree?.setCurrentKey(data.id)
      let assetScope = this.assetScope
      if (this.dualResourceCounts) {
        const columns = this.getNodeAmountColumns(data)
        const first = columns.find(({ key }) => this.getNodeAmount(data, key) > 0) || columns[0]
        assetScope = amountKey ?? first.key
        this.selectedResourceScope = assetScope
      }
      this.$emit('selected', data, { assetScope })
      const onSelected = this.treeSetting.callback?.onSelected
      if (onSelected) {
        onSelected(event, data, { assetScope, amountKey, refresh })
      } else {
        this.emitSelectedUrl(data, assetScope)
      }
      // Scope changes can reapply the selection without a user click.
      if (event) this.getTreeSidebarAction?.(this.$el)?.onNodeClick(event)
    },
    toggleNodeExpansion(data) {
      if (!data || this.isLeafNode(data)) {
        return
      }
      const tree = this.$refs.tree
      const node = tree?.getNode?.(data.id)
      if (!node) {
        return
      }
      if (this.useVirtualTree) {
        if (node.expanded) {
          tree.collapseNode?.(node)
        } else {
          tree.expandNode?.(node)
        }
      } else if (node.expanded) {
        node.collapse?.()
      } else {
        node.expand?.()
      }
    },
    emitSelectedUrl(treeNode, showCurrentAsset = this.assetScope) {
      if (!this.treeSetting.url) {
        return
      }
      const separator = this.treeSetting.url.includes('?') ? '&' : '?'
      let url = ''
      if (treeNode.meta?.type === 'node') {
        url = `${this.treeSetting.url}${separator}node_id=${treeNode.meta.data.id}&show_current_asset=${showCurrentAsset}`
      } else if (treeNode.meta?.type === 'asset') {
        url = `${this.treeSetting.url}${separator}asset_id=${treeNode.meta.data?.id || treeNode.id}&show_current_asset=${showCurrentAsset}`
      }
      if (url) {
        this.$emit('url-change', url)
      }
    },
    shouldShowMenu(data) {
      if (this.treeSetting.readOnly || this.pendingMove) {
        return false
      }
      let showMenu = this.treeSetting.showMenu
      if (typeof showMenu === 'function') {
        showMenu = showMenu(data)
      }
      return Boolean(showMenu && this.treeSetting.hasRightMenu && data.id !== '-12')
    },
    handleNodeContextMenu(event, data) {
      event.preventDefault()
      this.openNodeMenu(data, event)
    },
    toggleNodeMenu(event, data) {
      if (this.menuVisible && this.currentNode?.id === data.id) {
        this.hideRMenu()
        return
      }
      const rect = event.currentTarget.getBoundingClientRect()
      this.openNodeMenu(data, {
        target: event.currentTarget,
        keyboardTrigger: event.detail === 0 ? event.currentTarget : null,
        triggerRight: rect.right,
        triggerHeight: rect.height,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2
      })
    },
    openNodeMenu(data, anchor) {
      if (!this.shouldShowMenu(data)) {
        this.hideRMenu()
        return
      }
      this.selectNode(data)
      this.menuVisible = true
      this.menuKeyboardTrigger = anchor.keyboardTrigger
      this.menuPosition = { x: anchor.clientX, y: anchor.clientY }
      this.$nextTick(() => {
        const menu = this.$refs.contextMenu
        if (!menu || !this.menuVisible) return
        menu.scrollTop = 0
        this.menuPosition = getContextMenuPosition(
          anchor,
          menu,
          this.treeSetting.alignContextMenuToRow
        )
        menu.focus({ preventScroll: true })
      })
    },
    hideRMenu() {
      this.menuVisible = false
      this.menuKeyboardTrigger = null
    },
    handleContextMenuScroll(event) {
      // Selecting a label can reset the adjacent table's scroll position.
      // Only scrolling the tree or an ancestor moves the menu's anchor.
      if (this.menuVisible && event.target.contains(this.getTreeAmountScrollElement())) {
        this.hideRMenu()
      }
    },
    handleDocumentKeydown(event) {
      if (this.gripDrag && event.key === 'Escape') {
        this.handleVirtualDragEnd()
        return
      }
      if (this.moveLocked) {
        if (event.key === 'Escape' && !this.pendingMove.submitting) {
          event.preventDefault()
          event.stopPropagation()
          this.cancelNodeMove()
        }
        return
      }
      const overTree = event.target === document.body && this.$refs.treeViewport?.matches(':hover')
      if (!this.menuVisible && overTree) {
        return this.handleTreeKeydown(event)
      }
      if (!this.menuVisible || event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      this.menuKeyboardTrigger?.focus({ preventScroll: true })
      this.hideRMenu()
    },
    handleContextMenuClick(event) {
      const menuItem = event.target?.closest?.('.rmenu')
      if (!menuItem || menuItem.classList.contains('disabled')) {
        return
      }
      this.hideRMenu()
    },
    hasMenuItem(item) {
      return typeof item.has === 'function' ? item.has(this.currentNode) : item.has !== false
    },
    checkDisabled(item) {
      return typeof item.disabled === 'function'
        ? item.disabled(this.currentNode)
        : Boolean(item.disabled)
    },
    handleMenuItemClick(item) {
      if (this.checkDisabled(item)) {
        return
      }
      item.callback?.(this.currentNode)
      this.hideRMenu()
    },
    async ensureExpanded(data) {
      const node = this.$refs.tree?.getNode(data.id)
      if (!node) return
      if (this.useVirtualTree) {
        if (!node.expanded) this.$refs.tree.expandNode(node)
        // The first child page replaces parent.children. Wait before inserting the new row.
        return data._childrenLoading
      }
      if (node.expanded) return
      await new Promise((resolve) => {
        const timer = window.setTimeout(resolve, 1200)
        node.expand(() => {
          window.clearTimeout(timer)
          resolve()
        })
      })
    },
    async createTreeNode(parent = this.currentNode) {
      if (!parent) {
        return
      }
      await this.ensureExpanded(parent)
      const url = `${this.treeSetting.nodeUrl}${parent.meta.data.id}/children/`
      try {
        const response =
          typeof this.treeSetting.dataSource?.create === 'function'
            ? await this.loadFromDataSource('create', { parent })
            : await this.$axios.post(url, {})
        const node = this.insertCreatedNode(parent, response)
        await this.activateCreatedNode(parent, node)
      } catch (error) {
        this.$message.error(`${this.$tc('CreateErrorMsg')} ${error}`)
      }
    },
    insertCreatedNode(parent, response) {
      const node = this.normalizeNode({
        id: response.key,
        resourceId: response.resourceId ?? response.resource_id ?? response.id,
        name: response.value,
        pId: parent.id,
        hasChildren: false,
        isParent: false,
        assets_amount: 0,
        meta: { data: { ...response, has_children: false }, type: 'node' }
      })
      delete node.assets_amount
      this.setNodeAmount(node, this.dualResourceCounts ? { 0: 0, 1: 0 } : 0)
      if (this.useVirtualTree) {
        this.prependRawTreeNode(parent, node)
        // Rebuild the flattened index locally so the tree keeps its scroll position.
        this.$refs.tree?.setData(this.treeData)
      } else {
        const firstChild = parent.children?.[0]
        if (firstChild) {
          this.$refs.tree?.insertBefore(node, firstChild)
        } else {
          this.$refs.tree?.append(node, parent)
        }
        this.setTreeNodeLeafState(node, true)
        this.setTreeNodeLeafState(this.$refs.tree?.getNode(parent.id) || parent, false)
      }
      this.prependNodeToNormalTreeWhenSearching(parent, node)
      this.treeNodeCount += 1
      this.normalTreeNodeCount += 1
      return node
    },
    async activateCreatedNode(parent, node) {
      await this.$nextTick()
      // Programmatic expansion doesn't always emit node-expand. Include the
      // new child in the same visible count window as its siblings.
      this.expandedNodeIds.add(String(parent.id))
      if (this.useVirtualTree) {
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
        this.$refs.tree?.scrollToNode(node.id)
        await this.$nextTick()
      } else {
        await this.ensureExpanded(parent)
      }
      this.currentNode = node
      this.$refs.tree?.setCurrentKey(node.id)
      this.$message.success(this.$tc('CreateSuccessMsg'))
      this.startRename(node)
    },
    startRename(node = this.currentNode) {
      if (!node) {
        return
      }
      const match = this.getNodeLabel(node).match(/^(.+?)\s*\((\d+)\)$/)
      this.currentNode = node
      this.editingKey = String(node.id)
      this.renameSource = node.meta?.data?.value || match?.[1] || this.getNodeLabel(node)
      const amount = this.getNodeAmount(node)
      this.renameAssetsAmount = Number.isFinite(amount) ? amount : match ? Number(match[2]) : null
      if (!Number.isFinite(amount) && this.renameAssetsAmount !== null) {
        this.setNodeAmount(node, this.renameAssetsAmount)
      }
      this.editValue = this.renameSource
      this.hideRMenu()
      this.$nextTick(() => {
        const input = Array.isArray(this.$refs.renameInput)
          ? this.$refs.renameInput[0]
          : this.$refs.renameInput
        input?.focus?.()
        input?.select?.()
      })
    },
    cancelRename() {
      this.editingKey = ''
      this.editValue = ''
    },
    async finishRename(node) {
      if (this.editingKey !== String(node.id)) {
        return
      }
      const value = this.editValue.trim()
      this.editingKey = ''
      if (!value || value === this.renameSource) {
        return
      }
      try {
        const response =
          typeof this.treeSetting.dataSource?.update === 'function'
            ? await this.loadFromDataSource('update', { node, value })
            : await this.$axios.patch(`${this.treeSetting.nodeUrl}${node.meta.data.id}/`, { value })
        node.meta.data = { ...node.meta.data, ...response }
        node.name = value
        this.$message.success(this.$tc('UpdateSuccessMsg'))
      } finally {
        this.renameSource = ''
        this.renameAssetsAmount = null
      }
    },
    async removeTreeNode() {
      const node = this.currentNode
      if (!node) {
        return
      }
      if (
        typeof this.treeSetting.beforeRemove === 'function' &&
        (await this.treeSetting.beforeRemove(node, { amount: this.getNodeAmount(node) })) === false
      ) {
        return
      }
      const normalNode = this.searchMode
        ? this.findTreeNodeIn(this.normalTreeData, node.id) || node
        : node
      const visibleRemovedCount = this.countTreeNodes(node)
      const normalRemovedCount = this.countTreeNodes(normalNode)
      const wasVirtualTree = this.useVirtualTree
      if (typeof this.treeSetting.dataSource?.remove === 'function') {
        await this.loadFromDataSource('remove', { node })
      } else {
        await this.$axios.delete(`${this.treeSetting.nodeUrl}${node.meta.data.id}/`)
      }

      if (wasVirtualTree) {
        this.removeRawTreeNode(this.treeData, node.id)
      } else {
        const treeNode = this.$refs.tree?.getNode(node.id)
        const parentNode = treeNode?.parent
        this.$refs.tree?.remove(node)
        if (parentNode?.level > 0 && parentNode.childNodes.length === 0) {
          this.setTreeNodeLeafState(parentNode, true)
        }
      }

      if (this.searchMode && normalNode !== node) {
        this.removeRawTreeNode(this.normalTreeData, normalNode.id)
      }
      this.removeNodeState(normalNode)
      this.treeNodeCount = Math.max(0, this.treeNodeCount - visibleRemovedCount)
      this.normalTreeNodeCount = Math.max(0, this.normalTreeNodeCount - normalRemovedCount)
      this.currentNode = null
      if (wasVirtualTree) {
        // Update only the virtual tree's local flattened index. Do not request
        // the complete node structure again after a successful deletion.
        this.$refs.tree?.setData(this.treeData)
      }
      this.$message.success(this.$tc('DeleteSuccessMsg'))
    },
    allowDrag(node) {
      return canDragNode(this, node.data)
    },
    canDragData(data) {
      return canDragNode(this, data)
    },
    getDragRowNode(key) {
      const tree = this.$refs.tree
      return key && (tree.getNode(key) ?? tree.getNode(Number(key)))
    },
    startGripDrag(event, node) {
      // Only the grip captures touch. Swiping a label should still scroll the tree.
      if (
        !this.canDragGrip ||
        event.pointerType === 'mouse' ||
        !event.isPrimary ||
        this.dragPreview
      ) {
        return
      }
      event.preventDefault()
      this.$refs.treeViewport.setPointerCapture(event.pointerId)
      this.gripDrag = { start: event, node, scroll: this.getTreeAmountScrollElement() }
    },
    moveGripDrag(event) {
      if (event.pointerId !== this.gripDrag?.start.pointerId) return
      const { start, node } = this.gripDrag
      const { clientX, clientY } = event
      if (!this.dragPreview) {
        if (Math.hypot(clientX - start.clientX, clientY - start.clientY) < 5) return
        if (!this.canDragData(node.data) || !start.target.isConnected) return
        this.beginVirtualDrag(start, node)
        if (!this.dragPreview) return
      }
      this.positionDragPreview(event)
      this.gripDrag.pointer = event
      this.trackGripTarget(event)
    },
    trackGripTarget(event) {
      if (this.gripDrag?.pointer !== event) return
      const { clientX, clientY } = event
      const row = document.elementFromPoint(clientX, clientY)?.closest('.el-tree-node')
      const { scroll } = this.gripDrag
      if (!row || !scroll?.contains(row)) return this.setDropTarget(null)
      this.setDropTarget(row)

      // Pointer capture disables native edge scrolling. Keep hit-testing as
      // the virtual list recycles rows under a stationary finger.
      const { top, bottom } = scroll.getBoundingClientRect()
      const edge = this.nodeRowHeight
      const offset = clientY - _.clamp(clientY, top + edge, bottom - edge)
      if (!offset) return
      const previous = scroll.scrollTop
      scroll.scrollTop += Math.sign(offset) * Math.ceil(Math.abs(offset) / 4)
      if (scroll.scrollTop !== previous) requestAnimationFrame(() => this.trackGripTarget(event))
    },
    endGripDrag(event) {
      if (event.pointerId !== this.gripDrag?.start.pointerId) return
      this.gripDrag = null
      if (event.type === 'pointerup' && this.dropTarget) {
        const node = this.getDragRowNode(this.dropTarget.key)
        if (node) return this.handleVirtualNodeDrop(node.data, node)
      }
      this.handleVirtualDragEnd()
    },
    handleVirtualDragStart(event) {
      if (!this.useVirtualTree || !event.target.matches('.el-tree-node__content')) return
      event.stopPropagation()
      const node = this.getDragRowNode(event.target.closest('.el-tree-node')?.dataset.key)
      if (this.gripDrag || !node || !this.canDragData(node.data)) {
        event.preventDefault()
        return
      }
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', String(node.data.id))
      this.beginVirtualDrag(event, node)
    },
    beginVirtualDrag(event, node) {
      const { data } = node
      this.virtualDraggingNode = data
      this.dragSourceAncestorNodes = this.collectAncestorNodeData(node)
      this.dragSourcePlacement = null
      this.setDragPreview(event, data)
    },
    handleVirtualDragEnd() {
      this.gripDrag = null
      this.virtualDraggingNode = null
      this.dragSourceAncestorNodes = []
      this.dragSourcePlacement = null
      this.removeDragPreview()
    },
    setDropTarget(item) {
      const row = item?.firstElementChild
      const key = item?.dataset.key
      if (this.dropTarget?.row === row && this.dropTarget?.key === key) return

      const node = row && this.getDragRowNode(key)
      const source = this.dragPreview.rows[0].node
      const allowed = node && this.allowDrop({ data: source }, node, 'inner')
      if (!allowed && !this.dropTarget) return

      // Binding the target in the shared node slot re-renders every mounted row on each move.
      this.dropTarget?.row.classList.remove('is-drop-target')
      this.dropTarget = allowed ? { row, key, data: node.data } : null
      if (allowed) row.classList.add('is-drop-target')
    },
    isOperationTarget(data) {
      const operationNodeId = this.treeSetting.operationNodeId
      if (
        operationNodeId === undefined ||
        operationNodeId === null ||
        operationNodeId === '' ||
        data?.meta?.type !== 'node'
      ) {
        return false
      }
      return this.getNodeAmountKey(data) === String(operationNodeId)
    },
    handleDragOver(event) {
      if (!this.dragPreview) return
      this.setDropTarget(event.target.closest('.el-tree-node'))

      // The regular tree handles the native drag event itself.
      if (!this.virtualDraggingNode) return
      // TreeV2 accepts dragover across the whole row, including the indent and chevron
      // outside the node slot. Reject invalid destinations before its handler runs.
      if (!this.dropTarget) {
        event.stopPropagation()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
        return
      }
      event.preventDefault()
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'move'
      }
    },
    handleDragLeave(event) {
      if (this.dropTarget && !event.currentTarget.contains(event.relatedTarget)) {
        this.setDropTarget(null)
      }
    },
    handleNodeDragStart(node, event) {
      this.dragSourceAncestorNodes = this.collectAncestorNodeData(node)
      const siblings = node.parent?.childNodes || []
      const sourceIndex = siblings.indexOf(node)
      this.dragSourcePlacement = {
        parentNode: node.parent?.level > 0 ? node.parent : null,
        parentData: node.parent?.level > 0 ? node.parent.data : null,
        previousSiblingData: siblings[sourceIndex - 1]?.data || null,
        nextSiblingData: siblings[sourceIndex + 1]?.data || null
      }
      this.setDragPreview(event, node.data)
    },
    handleNodeDragEnd(draggingNode, dropNode, type) {
      this.removeDragPreview(!dropNode || type === 'none')
      if (!dropNode || type === 'none') {
        this.dragSourceAncestorNodes = []
        this.dragSourcePlacement = null
      }
    },
    collectAncestorNodeData(node, includeSelf = false) {
      const ancestors = []
      let current = includeSelf ? node : node?.parent
      while (current) {
        if (current.data?.meta?.type === 'node') {
          ancestors.push(current.data)
        }
        current = current.parent
      }
      return ancestors
    },
    setDragPreview(event, data) {
      const row = event.target
        .closest('.el-tree-node')
        ?.querySelector(':scope > .el-tree-node__content')
      if (!row) return

      event.dataTransfer?.setDragImage(this.$refs.dragImage, 0, 0)
      const rect = row.getBoundingClientRect()
      const entries = this.collectExpandedTreeRowEntries([data])
      const previewRowHeight = Math.max(1, this.nodeRowHeight - DRAG_PREVIEW_ROW_REDUCTION)
      const scale = previewRowHeight / this.nodeRowHeight
      const limit = Math.ceil(window.innerHeight / previewRowHeight)
      this.dragPreview = {
        scale,
        sourceId: data.id,
        sourceElement: event.target,
        width: rect.width,
        indent: parseFloat(row.style.paddingLeft) || 0,
        // Preserve the grab point whether the drag starts on the name or the handle.
        offsetX: (event.clientX - rect.left) * scale,
        offsetY: previewRowHeight / 2,
        rows: entries.slice(0, limit).map(({ node, depth }) => ({
          node,
          depth,
          expanded: this.expandedNodeIds.has(String(node.id))
        }))
      }
      if (event.dataTransfer) {
        // Crossing a row can emit dragenter before the next dragover.
        document.addEventListener('dragenter', this.positionDragPreview, true)
        document.addEventListener('dragover', this.positionDragPreview, true)
        document.addEventListener('drop', this.finishDragPreview, true)
        // After a virtual row scrolls out of the DOM its dragend cannot reach the viewport.
        event.target.addEventListener('dragend', this.finishDragPreview, true)
      }
      this.$nextTick(() => this.positionDragPreview(event))

      // Fold only the renderer after native dragstart. Keep the user's expansion state intact.
      if (!this.dragPreview.rows[0].expanded) return
      const preview = this.dragPreview
      requestAnimationFrame(() => {
        if (this.dragPreview !== preview) return
        if (this.useVirtualTree) {
          const branch = new Set(entries.map(({ node }) => String(node.id)))
          this.$refs.tree?.setExpandedKeys(
            [...this.expandedNodeIds].filter((id) => !branch.has(id))
          )
        } else {
          this.$refs.tree?.getNode(data.id)?.collapse()
        }
      })
    },
    positionDragPreview({ clientX, clientY }) {
      const panel = this.$refs.dragPreviewPanel
      if (!panel || !this.dragPreview) return
      const { offsetX, offsetY, width, scale } = this.dragPreview
      const left = _.clamp(clientX - offsetX, 0, Math.max(0, window.innerWidth - width * scale))
      panel.classList.toggle('is-near-top', clientY - offsetY < 36)
      panel.style.transform = `translate3d(${left}px, ${clientY - offsetY}px, 0) scale(${scale})`
    },
    finishDragPreview(event) {
      if (event.type === 'dragend' && event.target !== this.dragPreview?.sourceElement) return
      if (
        event.type === 'drop' &&
        this.dragSourcePlacement &&
        this.$refs.treeViewport?.contains(event.target)
      ) {
        this.dragSourcePlacement.dropKey = event.target.closest('.el-tree-node')?.dataset.key
      }
      // Let the row's drop handler read the source and destination first.
      const preview = this.dragPreview
      requestAnimationFrame(() => {
        if (preview && this.dragPreview === preview) this.handleVirtualDragEnd()
      })
    },
    removeDragPreview(restore = true) {
      if (!this.dragPreview) return
      document.removeEventListener('dragenter', this.positionDragPreview, true)
      document.removeEventListener('dragover', this.positionDragPreview, true)
      document.removeEventListener('drop', this.finishDragPreview, true)
      const { sourceElement, sourceId, rows } = this.dragPreview
      sourceElement.removeEventListener('dragend', this.finishDragPreview, true)
      this.setDropTarget(null)
      this.dragPreview = null
      if (!restore || !rows[0].expanded) return
      if (this.useVirtualTree) {
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
      } else {
        this.$refs.tree?.getNode(sourceId)?.expand()
      }
    },
    restoreDraggedNode(data) {
      if (this.useVirtualTree || !this.dragSourcePlacement) {
        return
      }
      const tree = this.$refs.tree
      const { parentData, previousSiblingData, nextSiblingData } = this.dragSourcePlacement
      tree?.remove(data)
      if (nextSiblingData && tree?.getNode(nextSiblingData)) {
        tree.insertBefore(data, nextSiblingData)
      } else if (previousSiblingData && tree?.getNode(previousSiblingData)) {
        tree.insertAfter(data, previousSiblingData)
      } else {
        tree?.append(data, parentData)
      }
      this.restoreMovedBranchState(data)
    },
    restoreMovedBranchState(data) {
      const tree = this.$refs.tree
      return this.$nextTick(() => {
        if (String(this.currentNode?.id) === String(data.id)) {
          tree?.setCurrentKey(data.id)
        }
        const stack = [data]
        while (stack.length) {
          const node = stack.pop()
          if (this.expandedNodeIds.has(String(node.id))) {
            tree?.getNode(node.id)?.expand()
          }
          if (node.children?.length) {
            stack.push(...node.children)
          }
        }
      })
    },
    // Only copy the two paths for TreeV2. Lazy loads and pagination still write
    // to the original tree, so a cancelled move never enters its child caches.
    virtualMoveRows() {
      const move = this.pendingMove
      if (!move || move.preparing) return this.treeData
      const { source, target, sourceAncestors, targetAncestors } = move
      const paths = new Set([...sourceAncestors, ...targetAncestors].map((node) => node.id))
      const project = (rows) =>
        rows
          .filter((node) => node.id !== source.id)
          .map((node) => {
            if (!paths.has(node.id)) return node
            const children = project(node.children || [])
            if (node.id === target.id) children.unshift(source)
            return {
              ...node,
              children,
              _isLeaf: children.length === 0 && !node._childrenPagination?.hasMore
            }
          })
      return project(this.treeData)
    },
    async previewNodeMove(move) {
      const { source, target, dropNode } = move
      const tree = this.$refs.tree
      let ready = true
      // Both lazy loaders use this flag to queue counts for the new children.
      this.expandedNodeIds.add(String(target.id))
      if (this.useVirtualTree) {
        if (this.isLazyLoad && !target._isLeaf && !target.children?.length) {
          tree.setExpandedKeys([...this.expandedNodeIds])
          if (target._childrenPagination?.hasMore) {
            await this.loadNextNodeChildrenPage(target)
          } else {
            await this.loadVirtualNodeChildren(target)
          }
          // A successful empty page marks the branch as a leaf. A failed load
          // must leave it retryable, without presenting a partial destination.
          ready = target._isLeaf || target.children?.length > 0
        }
      } else if (this.isLazyLoad && !dropNode.loaded) {
        // ElTree moves the node before emitting drop. Put it back while the
        // destination loads so the temporary child cannot replace a real page.
        this.restoreDraggedNode(source)
        if (!dropNode.loading) dropNode.loadData()
        await target._childrenLoading
        ready = dropNode.loaded
      }
      if (this.pendingMove !== move) return
      if (!ready || !this.canMove || move.treeKey !== this.treeKey) {
        this.cancelNodeMove()
        if (!ready) this.$message.error(this.$t('LoadFailed'))
        return
      }
      move.preparing = false
      move.wasLeaf = target._isLeaf
      if (this.useVirtualTree) {
        tree.setData(this.virtualMoveRows())
        tree.setExpandedKeys([...this.expandedNodeIds])
        tree.scrollToNode(source.id)
      } else {
        tree.remove(source)
        this.insertMovedNode(source, dropNode)
        this.setTreeNodeLeafState(dropNode, false)
        dropNode.expand()
        await this.restoreMovedBranchState(source)
      }
      await this.$nextTick()
      if (this.pendingMove !== move) return
      const rows = this.getRenderedMoveRows()
      const row = rows.get(String(source.id))
      row?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      this.flashMoveRows(move, rows, row)
      if (!move.confirm) return this.submitNodeMove()
      row?.querySelector('.x-tree__move-confirm')?.focus({ preventScroll: true })
    },
    getRenderedMoveRows() {
      const rows = this.$refs.treeViewport?.querySelectorAll(
        '.el-tree-node[data-key] > .el-tree-node__content'
      )
      return new Map(Array.from(rows || [], (row) => [row.parentElement.dataset.key, row]))
    },
    flashMoveRows(move, rows, row) {
      if (!row || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        move.dimmed = move.confirm
        return
      }
      const frames = [
        { opacity: 1, easing: 'ease-in-out' },
        { opacity: 0.45, easing: 'ease-in-out' },
        { opacity: 1 }
      ]
      const timing = { duration: 680, iterations: 2 }
      // Animate row contents rather than nested tree containers so depth never
      // compounds the opacity. Virtual trees only mount part of the branch.
      move.rowFlashes = []
      for (const [id, element] of rows) {
        if (element === row) continue
        const node = id === String(move.target.id) ? move.target : move.branch.get(id)
        if (node) move.rowFlashes.push({ node, animation: element.animate(frames, timing) })
      }
      if (!move.confirm) {
        move.flash = row.animate(frames, timing)
        return
      }
      // Animate only the row contents, keeping both controls fully visible.
      const [first, ...rest] = row.querySelectorAll(
        ':scope > .el-tree-node__expand-icon, :scope > .x-tree__node > :not(.x-tree__move-actions)'
      )
      move.flash = first.animate(frames, timing)
      move.contentFlashes = rest.map((part) => part.animate(frames, timing))
      move.flash.onfinish = () => {
        if (this.pendingMove === move) move.dimmed = true
      }
    },
    cancelNodeMove() {
      if (!this.pendingMove || this.pendingMove.submitting) return
      this.restoreNodeMove(this.pendingMove)
    },
    restoreNodeMove(move) {
      const { source, target, dropNode, wasExpanded, wasLeaf } = move
      move.flash?.cancel()
      move.rowFlashes?.forEach(({ animation }) => animation.cancel())
      move.contentFlashes?.forEach((animation) => animation.cancel())
      this.pendingMove = null
      if (!wasExpanded) this.expandedNodeIds.delete(String(target.id))
      if (this.useVirtualTree) {
        this.$refs.tree?.setData(this.treeData)
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
      } else if (!move.preparing) {
        this.restoreDraggedNode(source)
        if (!wasExpanded) dropNode.collapse()
        this.setTreeNodeLeafState(dropNode, wasLeaf)
      }
      this.dragSourcePlacement = null
    },
    handleVirtualNodeDrop(data, node) {
      if (!this.virtualDraggingNode) return
      if (this.dropTarget?.key !== String(data.id)) {
        this.handleVirtualDragEnd()
        return
      }
      const draggingNode = { data: this.virtualDraggingNode }
      this.virtualDraggingNode = null
      this.removeDragPreview()
      this.handleNodeDrop(draggingNode, node, 'inner')
    },
    moveVirtualTreeNode(node, target, sourceAncestors) {
      const sourceParent = sourceAncestors[0]
      const sourceChildren = sourceParent?.children || this.treeData
      const sourceIndex = sourceChildren.findIndex((item) => String(item.id) === String(node.id))
      if (sourceIndex === -1) {
        return
      }
      sourceChildren.splice(sourceIndex, 1)
      if (
        sourceParent &&
        !sourceParent.children.length &&
        !sourceParent._childrenPagination?.hasMore
      ) {
        this.setTreeNodeLeafState(sourceParent, true)
      }
      target.children ||= []
      if (!target.children.some((child) => child.id === node.id)) target.children.unshift(node)
      this.setTreeNodeLeafState(target, false)
      // Rebuild only el-tree-v2's flattened index. Replacing treeData would
      // trigger its data watcher and reset the current expansion state.
      this.$refs.tree?.setData(this.treeData)
      this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
      if (this.currentNode) {
        this.$refs.tree?.setCurrentKey(this.currentNode.id)
      }
    },
    setTreeNodeLeafState(node, isLeaf) {
      const data = node?.data || node
      if (!data) {
        return
      }
      data._isLeaf = isLeaf
      data.hasChildren = !isLeaf
      data.isParent = !isLeaf
      if (data.meta?.data) {
        data.meta.data.has_children = !isLeaf
      }
      if (node?.data) {
        node.isLeafByUser = isLeaf
        node.isLeaf = isLeaf
        node.updateLeafState?.()
      }
    },
    syncMovedNodeLeafStates(dropNode, sourcePlacement) {
      this.setTreeNodeLeafState(dropNode, false)
      const sourceParentNode = sourcePlacement?.parentNode
      if (sourceParentNode && sourceParentNode.childNodes.length === 0) {
        this.setTreeNodeLeafState(sourceParentNode, true)
      }
    },
    allowDrop(draggingNode, dropNode, type) {
      if (
        type !== 'inner' ||
        !canDragNode(this, draggingNode.data) ||
        !canReceiveNode(this, dropNode.data)
      ) {
        return false
      }
      // The regular tree reparents the node before emitting node-drop.
      const parent = this.dragSourceAncestorNodes[0] ?? draggingNode.parent?.data
      const parentKey = parent?.id ?? this.getParentKey(draggingNode.data)
      if (parentKey != null && String(parentKey) === String(dropNode.data.id)) return false

      // Walk the destination path instead of scanning the whole branch on every dragover.
      for (let target = dropNode; target; target = target.parent) {
        if (String(target.data?.id) === String(draggingNode.data.id)) return false
      }
      return true
    },
    handleNodeDrop(draggingNode, dropNode, type) {
      const sourceAncestors = [...this.dragSourceAncestorNodes]
      const sourcePlacement = this.dragSourcePlacement
      // Element Plus can emit node-drop for its last hover even on Escape or a release outside.
      if (
        (sourcePlacement && sourcePlacement.dropKey !== String(dropNode.data.id)) ||
        !this.allowDrop(draggingNode, dropNode, type)
      ) {
        this.dragSourceAncestorNodes = []
        this.restoreDraggedNode(draggingNode.data)
        this.dragSourcePlacement = null
        return
      }
      this.dragSourceAncestorNodes = []
      this.pendingMove = {
        source: draggingNode.data,
        branch: new Map(
          this.collectExpandedTreeRows([draggingNode.data]).map((node) => [String(node.id), node])
        ),
        target: dropNode.data,
        dropNode,
        sourceAncestors,
        targetAncestors: this.collectAncestorNodeData(dropNode, true),
        wasExpanded: this.expandedNodeIds.has(String(dropNode.data.id)),
        confirm: this.nodeActionPreferences.confirmMove,
        preparing: true,
        submitting: false,
        treeKey: this.treeKey
      }
      return this.previewNodeMove(this.pendingMove)
    },
    insertMovedNode(source, dropNode) {
      const tree = this.$refs.tree
      const first = dropNode.childNodes[0]
      if (first) tree.insertBefore(source, first.data)
      else tree.append(source, dropNode.data)
    },
    async getMovedNodeKey(source) {
      // The write returns only an acknowledgement. Only the server knows the
      // new child key, which need not use the original sibling number.
      const id = source.meta.data.id
      try {
        const detail = await this.$axios.get(`${this.treeSetting.nodeUrl}${id}/`, {
          params: { fields: 'id,key' }
        })
        if (detail?.id === id && detail.key) return detail.key
      } catch (error) {
        this.$log?.warn?.('Could not refresh moved node key', error)
      }
      return null
    },
    updateMovedBranchKeys(move, newKey) {
      const { source, dropNode } = move
      const oldKey = String(source.meta.data.key ?? source.id)
      // ElTree indexes by id on insertion. Detach before changing those ids.
      if (newKey && !this.useVirtualTree) this.$refs.tree.remove(source)
      for (const node of this.collectLoadedTreeRows([source])) {
        const data = node.meta?.data
        if (node.meta?.type !== 'node') continue
        const key = String(data.key ?? node.id)
        if (!newKey || (key !== oldKey && !key.startsWith(`${oldKey}:`))) {
          // The move is already committed. Load by UUID if the lookup failed.
          node._movedNodeId = data.id
          continue
        }
        const next = newKey + key.slice(oldKey.length)
        const previousId = String(node.id)
        data.key = next
        if (data.tree_key != null) data.tree_key = next
        if (node.key != null) node.key = next
        node.id = this.getNodeKey(node)
        delete node._movedNodeId
        const id = String(node.id)
        if (this.expandedNodeIds.delete(previousId)) this.expandedNodeIds.add(id)
        const view = this.nodeChildrenViewSources.get(previousId)
        if (view) {
          this.nodeChildrenViewSources.delete(previousId)
          this.nodeChildrenViewSources.set(id, view)
        }
        const page = node._childrenPagination
        if (page?.next) page.next = updateUrlParams(page.next, { parent_key: next })
        for (const child of node.children || []) {
          child.pId = node.id
          child.parent_key = node.id
          if (child.meta?.data) child.meta.data.parent_key = next
        }
      }
      if (newKey && !this.useVirtualTree) this.insertMovedNode(source, dropNode)
    },
    async submitNodeMove() {
      const move = this.pendingMove
      if (!move || move.preparing || move.submitting) return
      if (!this.canMove || move.treeKey !== this.treeKey) return this.cancelNodeMove()
      move.submitting = true
      const { source, target, sourceAncestors, targetAncestors, dropNode } = move
      try {
        if (typeof this.treeSetting.dataSource?.move === 'function') {
          await this.loadFromDataSource('move', { node: source, sourceAncestors, target })
        } else {
          await this.$axios.put(`${this.treeSetting.nodeUrl}${target.meta.data.id}/children/add/`, {
            nodes: [source.meta.data.id]
          })
        }
      } catch (error) {
        if (this.treeKey === move.treeKey) this.restoreNodeMove(move)
        else this.pendingMove = null
        this.$message.error(`${this.$tc('UpdateErrorMsg')} ${getErrorResponseMsg(error)}`)
        return
      }
      const assetMove =
        !this.treeSetting.dataSource?.move &&
        this.treeSetting.treeUrl?.includes('/api/v1/assets/nodes/')
      if (this.treeKey === move.treeKey && this.runtimeEffectsActive) {
        // A preview changes only the tree layout. Switch the selection and
        // list together once the move is committed, even for the same URL.
        const scope = this.dualResourceCounts ? (this.selectedResourceScope ?? '0') : undefined
        this.handleNodeLabelClick(null, target, scope, true)
        // Refresh both parent paths and the loaded branch by UUID. Shared
        // ancestors are deduplicated by forceRefreshNodeAmounts.
        this.forceRefreshNodeAmounts([
          ...targetAncestors,
          ...sourceAncestors,
          ...this.collectLoadedTreeRows([source])
        ])
        this.moveAmountRequestId = this.amountRequestId
      }
      const newKey = assetMove ? await this.getMovedNodeKey(source) : null
      this.pendingMove = null
      if (this.treeKey === move.treeKey) {
        source.pId = target.id
        source.parent_key = target.id
        if (source.meta?.data) source.meta.data.parent_key = target.id
        if (assetMove) this.updateMovedBranchKeys(move, newKey)
        if (this.useVirtualTree) {
          this.moveVirtualTreeNode(source, target, sourceAncestors)
        } else {
          this.syncMovedNodeLeafStates(dropNode, this.dragSourcePlacement)
          await this.restoreMovedBranchState(source)
        }
        for (const parent of [sourceAncestors[0], target]) {
          if (parent) {
            this.rememberNodeChildrenViewSource(parent, parent.children, { replace: true })
          }
        }
        // Re-keying can replace the row before a fast submission finishes
        // flashing. Keep the original animation's progress on its replacement.
        if (move.flash?.playState === 'running') {
          this.$nextTick(() => {
            move.contentFlashes?.forEach((animation) => animation.cancel())
            const rows = this.getRenderedMoveRows()
            move.flash.effect.target = rows.get(String(source.id)) ?? null
            for (const { node, animation } of move.rowFlashes) {
              animation.effect.target = rows.get(String(node.id)) ?? null
            }
          })
        }
      }
      this.dragSourcePlacement = null
      this.$message.success(this.$tc('UpdateSuccessMsg'))
    },
    getSelectedNodes() {
      return this.currentNode ? [this.currentNode] : []
    },
    getListSelection() {
      // A search or root reload can replace the rendered tree while
      // currentNode still refers to a node in the previous data set.
      const node = this.$refs.tree?.getCurrentNode()
      if (!node || node.id !== this.currentNode?.id) {
        this.clearSelection()
        return null
      }
      const assetScope = this.dualResourceCounts
        ? (this.selectedResourceScope ?? '0')
        : (this.treeSetting.accountScope ?? this.assetScope)
      return { node, assetScope }
    },
    clearSelection() {
      const previous = this.currentNode
      this.selectedResourceScope = null
      this.currentNode = null
      this.$refs.tree?.setCurrentKey(null)
      return previous
    },
    getNodes() {
      return this.treeData
    },
    getAllNodes() {
      return this.normalTreeData
    },
    rememberNodeChildrenViewSource(parent, children, options = {}) {
      const key = String(parent?.id ?? '')
      if (!key) {
        return
      }
      const existing = this.nodeChildrenViewSources.get(key)
      if (existing && !options.replace) {
        existing.parent = parent
        return
      }
      this.nodeChildrenViewSources.set(key, {
        children: [...(children || [])],
        parent
      })
    },
    getNodeChildrenViewParents() {
      return [...this.nodeChildrenViewSources.values()].map((item) => item.parent)
    },
    async setNodeChildrenView(parent, options = {}) {
      options = { ...this.treeSetting.getChildrenViewOptions?.(parent), ...options }
      const key = String(parent?.id ?? '')
      if (!key) {
        return []
      }
      if (!this.nodeChildrenViewSources.has(key)) {
        this.rememberNodeChildrenViewSource(parent, parent.children || [])
      }
      const source = this.nodeChildrenViewSources.get(key)?.children || []
      const ordered = typeof options.sort === 'function' ? options.sort([...source]) : [...source]
      const visible =
        typeof options.filter === 'function' ? ordered.filter(options.filter) : ordered
      parent._isLeaf =
        visible.length === 0 && source.length === 0 && !parent._childrenPagination?.hasMore

      if (this.useVirtualTree) {
        parent.children = visible
        updateVirtualRows(this, this.virtualMoveRows())
      } else if (this.$refs.tree?.getNode?.(parent.id) && this.$refs.tree?.updateKeyChildren) {
        // Element Plus removes the current child nodes before appending the
        // replacement list. That removal mutates parent.children in place, so
        // assigning `visible` to parent.children before this call would also
        // empty the replacement array and render an incomplete/blank view.
        this.$refs.tree.updateKeyChildren(parent.id, visible)
      } else {
        // The parent may be temporarily hidden by an ancestor's local view.
        // Keep its data object current so the right view is restored when that
        // ancestor becomes visible again.
        parent.children = visible
      }
      if (!options.defer) {
        await this.finalizeNodeChildrenViews()
      }
      return visible
    },
    async finalizeNodeChildrenViews() {
      this.treeNodeCount = this.countTreeNodes({ children: this.treeData }) - 1
      if (!this.searchMode) {
        this.normalTreeNodeCount = this.treeNodeCount
      }
      await this.$nextTick()
      if (this.useVirtualTree) {
        this.$refs.tree?.setExpandedKeys([...this.expandedNodeIds])
      } else {
        const stack = [...this.treeData]
        while (stack.length) {
          const node = stack.pop()
          if (this.expandedNodeIds.has(String(node.id))) {
            this.$refs.tree?.getNode(node.id)?.expand()
          }
          if (node.children?.length) {
            stack.push(...node.children)
          }
        }
      }
      this.rebuildProgressiveAmountWindow()
    },
    getTreeSnapshot() {
      return {
        nodes: this.normalTreeData,
        amounts: Object.fromEntries(
          this.dualResourceCounts
            ? Array.from(this.nodeAmounts, ([id, counts]) => [
                id,
                counts[this.selectedResourceScope ?? '0']
              ])
            : this.nodeAmounts
        ),
        assetScope: this.dualResourceCounts ? (this.selectedResourceScope ?? '0') : this.assetScope
      }
    },
    prependRawTreeNode(parent, node) {
      parent.children ||= []
      if (!parent.children.some((item) => String(item.id) === String(node.id))) {
        parent.children.unshift(node)
      }
      this.setTreeNodeLeafState(node, true)
      this.setTreeNodeLeafState(parent, false)
    },
    countTreeNodes(root) {
      let count = 0
      const stack = root ? [root] : []
      while (stack.length) {
        const node = stack.pop()
        count += 1
        if (node.children?.length) {
          stack.push(...node.children)
        }
      }
      return count
    },
    removeNodeState(root) {
      const stack = root ? [root] : []
      while (stack.length) {
        const node = stack.pop()
        this.setNodeAmount(node, null)
        this.expandedNodeIds.delete(String(node.id))
        if (node.children?.length) {
          stack.push(...node.children)
        }
      }
    },
    removeRawTreeNode(roots, id) {
      const target = String(id)
      const stack = [{ parent: null, siblings: roots }]
      while (stack.length) {
        const { parent, siblings } = stack.pop()
        const index = siblings.findIndex((item) => String(item.id) === target)
        if (index !== -1) {
          const [removed] = siblings.splice(index, 1)
          if (parent && siblings.length === 0) {
            this.setTreeNodeLeafState(parent, true)
          }
          return removed
        }
        for (const node of siblings) {
          if (node.children?.length) {
            stack.push({ parent: node, siblings: node.children })
          }
        }
      }
      return null
    },
    prependNodeToNormalTreeWhenSearching(parent, node) {
      if (!this.searchMode) {
        return
      }
      const normalParent = this.findTreeNodeIn(this.normalTreeData, parent.id)
      if (normalParent && normalParent !== parent) {
        this.prependRawTreeNode(normalParent, node)
      }
      // Keep the new branch visible and included in count requests after clearing search.
      if (normalParent && this.normalExpandedNodeIds) {
        for (const ancestor of this.getNodePath(parent.id)) {
          this.normalExpandedNodeIds.add(String(ancestor.id))
        }
      }
    },
    findTreeNodeIn(roots, id) {
      const target = String(id)
      const stack = [...roots]
      while (stack.length) {
        const node = stack.pop()
        if (String(node.id) === target) {
          return node
        }
        if (node.children?.length) {
          stack.push(...node.children)
        }
      }
      return null
    },
    findTreeNode(id) {
      return this.findTreeNodeIn(this.treeData, id)
    },
    getExpandedKeys() {
      return [...this.expandedNodeIds]
    },
    getNodePath(id) {
      const target = String(id)
      const stack = this.treeData.map((node) => ({ node, path: [node] }))
      while (stack.length) {
        const { node, path } = stack.pop()
        if (String(node.id) === target) {
          return path
        }
        for (const child of node.children || []) {
          stack.push({ node: child, path: [...path, child] })
        }
      }
      return []
    },
    async setExpandedKeys(keys = []) {
      this.cancelNodeMove()
      const tree = this.$refs.tree
      if (!tree) {
        return
      }
      const normalizedKeys = [...new Set(keys.map((key) => String(key)))]
      this.suppressExpandAmountLoading = true
      try {
        if (this.useVirtualTree) {
          tree.setExpandedKeys(normalizedKeys)
        } else {
          const renderedNodes = []
          const stack = [...(tree.store?.root?.childNodes || [])]
          while (stack.length) {
            const node = stack.pop()
            renderedNodes.push(node)
            if (node.childNodes?.length) {
              stack.push(...node.childNodes)
            }
          }
          renderedNodes.reverse().forEach((node) => node.collapse())
          normalizedKeys.forEach((key) => tree.getNode(key)?.expand())
        }
        await this.$nextTick()
        this.expandedNodeIds = new Set(normalizedKeys)
      } finally {
        this.suppressExpandAmountLoading = false
      }
      this.rebuildProgressiveAmountWindow()
    },
    async expandRoot() {
      // Granted assets can put the ungrouped folder before the organization root.
      const roots = this.expandableRoots
      const root =
        roots.find((item) => item.meta?.data?.is_root) ||
        roots.find((item) => item.open) ||
        roots[0]
      if (!root) return
      await this.setExpandedKeys([root.id])
      // TreeV2 does not emit node-expand for programmatic expansion.
      if (this.useVirtualTree && !this.searchMode) await this.loadVirtualNodeChildren(root)
    },
    expandAll() {
      const keys = []
      const stack = [...this.treeData]
      while (stack.length) {
        const node = stack.pop()
        if (!this.isLeafNode(node)) {
          keys.push(node.id)
        }
        if (node.children?.length) {
          stack.push(...node.children)
        }
      }
      return this.setExpandedKeys(keys)
    },
    collapseAll() {
      return this.setExpandedKeys([])
    },
    async expandToNode(id, { reveal = false } = {}) {
      const parents = this.getNodePath(id)
        .slice(0, -1)
        .map((node) => node.id)
      if (!reveal) return this.setExpandedKeys(parents)
      if (parents.some((key) => !this.expandedNodeIds.has(String(key)))) {
        await this.setExpandedKeys([...this.expandedNodeIds, ...parents])
      }
      if (this.useVirtualTree && this.currentNode?.id === id) {
        this.$refs.tree?.scrollToNode(id)
      }
    },
    async loadNodePath(key, isCurrent) {
      // Folder IDs do not encode ancestry. Accept an explicit path as well as a materialized node key.
      const [root, ...parts] = Array.isArray(key) ? key : key.split(':')
      let node = this.treeData.find((item) => String(item.id) === root)
      for (const part of parts) {
        if (!node || !isCurrent()) return
        const id = Array.isArray(key) ? part : `${node.id}:${part}`
        await this.loadVirtualNodeChildren(node)
        let child = node.children?.find((item) => item.id === id)
        while (!child && isCurrent() && node._childrenPagination?.hasMore) {
          const cursor = node._childrenPagination.next
          await this.loadNextNodeChildrenPage(node)
          // A failed or cancelled page leaves the cursor unchanged.
          if (cursor === node._childrenPagination?.next) return
          child = node.children?.find((item) => item.id === id)
        }
        node = child
      }
      return node
    },
    restoreAssetScope(scope) {
      if (this.treeSetting.showAssetScope && !this.dualResourceCounts) this.assetScope = scope
    },
    selectNode(node, scope) {
      if (!node) {
        return
      }
      if (scope !== undefined) this.selectedResourceScope = scope
      this.currentNode = node
      this.$refs.tree?.setCurrentKey(node.id)
      return node
    }
  }
}
</script>

<style lang="scss" scoped>
@use './toolbar' as treeToolbar;

.x-tree {
  --x-tree-font-size: var(--tree-font-size);
  --x-tree-label-min-width: calc(var(--x-tree-font-size) * 8);

  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  height: calc(100vh - 204px);
  min-height: 360px;
  background: var(--el-bg-color, #fff);
  color: var(--tree-text-color);
  font: 400 var(--x-tree-font-size)/1.5 var(--tree-font-family);
}

.x-tree__search {
  @include treeToolbar.search-control;
  flex: 1;
}

.x-tree__header-search {
  min-width: 80px;
}

.x-tree__body,
.x-tree-drag-preview {
  --x-tree-row-padding-right: 10px;
}

.x-tree__body {
  container-type: inline-size;

  box-sizing: border-box;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding-block: 8px;
  padding-right: var(--x-tree-body-inline-padding, 6px);
  padding-left: var(--x-tree-body-padding-left, var(--x-tree-body-inline-padding, 6px));
  border-top: var(--x-tree-body-border-top, 0);
}

.x-tree__viewport {
  width: calc(100% + var(--tree-scrollbar-size));
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  margin-top: 0;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;

  &::-webkit-scrollbar {
    -webkit-appearance: none;
    width: var(--tree-scrollbar-size);
    height: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  &::-webkit-scrollbar-track,
  &::-webkit-scrollbar-track-piece,
  &::-webkit-scrollbar-corner {
    -webkit-appearance: none;
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  &::-webkit-scrollbar-thumb {
    border: 0;
    border-radius: 999px;
    background-color: transparent;
    box-shadow: none;
  }

  &:hover {
    scrollbar-color: color-mix(in srgb, var(--el-text-color-secondary) 45%, transparent) transparent;
    @supports not (color: color-mix(in srgb, black, white)) {
      scrollbar-color: var(--el-text-color-placeholder) transparent;
    }
  }

  &:hover::-webkit-scrollbar-thumb {
    background-color: color-mix(in srgb, var(--el-text-color-secondary) 45%, transparent);
    @supports not (color: color-mix(in srgb, black, white)) {
      background-color: var(--el-text-color-placeholder);
    }
  }
}

.x-tree.is-search-visible .x-tree__body {
  border-top: 0;
}

.x-tree__body.is-virtual .x-tree__viewport {
  overflow: hidden;
}

.x-tree__body.is-virtual :deep(.el-tree) {
  width: 100%;
  min-width: 0;
}

.x-tree__body.is-virtual :deep(.el-tree-virtual-list) {
  min-width: 100%;
  overflow: auto !important;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}

// Leave the scroll container interactive while the rows are locked.
.x-tree__body.is-move-locked {
  :deep(.el-tree-node) {
    pointer-events: none;
  }

  .x-tree__move-actions {
    pointer-events: auto;
  }
}

.x-tree__body.is-virtual :deep(.el-tree-virtual-list)::-webkit-scrollbar {
  -webkit-appearance: none;
  display: block;
  width: var(--tree-scrollbar-size);
  height: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}

.x-tree__body.is-virtual :deep(.el-tree-virtual-list)::-webkit-scrollbar-track,
.x-tree__body.is-virtual :deep(.el-tree-virtual-list)::-webkit-scrollbar-track-piece,
.x-tree__body.is-virtual :deep(.el-tree-virtual-list)::-webkit-scrollbar-corner {
  -webkit-appearance: none;
  border: 0;
  background: transparent;
  box-shadow: none;
}

.x-tree__body.is-virtual :deep(.el-tree-virtual-list)::-webkit-scrollbar-thumb {
  border: 0;
  border-radius: 999px;
  background-color: transparent;
  box-shadow: none;
}

.x-tree__body.is-virtual :deep(.el-tree-virtual-list:hover) {
  scrollbar-color: color-mix(in srgb, var(--el-text-color-secondary) 45%, transparent) transparent;
  @supports not (color: color-mix(in srgb, black, white)) {
    scrollbar-color: var(--el-text-color-placeholder) transparent;
  }
}

.x-tree__body.is-virtual :deep(.el-tree-virtual-list:hover)::-webkit-scrollbar-thumb {
  background-color: color-mix(in srgb, var(--el-text-color-secondary) 45%, transparent);
  @supports not (color: color-mix(in srgb, black, white)) {
    background-color: var(--el-text-color-placeholder);
  }
}

.x-tree__body.is-virtual :deep(.el-virtual-scrollbar) {
  display: none !important;
}

.x-tree__body :deep(.el-tree) {
  --el-tree-node-hover-bg-color: transparent;
  min-width: 100%;
  background: transparent;
  color: var(--tree-text-color);
  font: 400 var(--x-tree-font-size)/1.5 var(--tree-font-family);
}

.x-tree__body :deep(.el-tree-node__content) {
  position: relative;
  box-sizing: border-box;
  width: var(--x-tree-content-width, 100%);
  min-width: min-content;
  height: var(--x-tree-row-height);
  margin: 0;
  border-radius: var(--list-corner-radius, 4px);
  padding-right: var(--x-tree-row-padding-right);
  user-select: none;
  // Paint the row and its hover-only actions in the same frame.
  transition: none;
}

.x-tree:has(> .x-tree-context-menu[data-placement='right'])
  :deep(.x-tree__node-menu-trigger[aria-expanded='true'] ~ button) {
  visibility: hidden;
}

// Keep the hovered row and both controls in place when crossing onto an action's hint.
$action-hint: ".x-tree__node-grip[aria-describedby~='jms-button-tooltip'], .x-tree__root-actions [aria-describedby~='jms-button-tooltip']";

// During confirmation retain the actual selection and list, but hide its styling.
.x-tree__body
  :deep(:where(.el-tree--highlight-current) .el-tree-node.is-current > .el-tree-node__content),
.x-tree__body :deep(.el-tree-node__content:has(> .is-move-target)),
.x-tree__body.is-dragging :deep(.el-tree-node__content:is(.is-drop-target, :has(.is-drag-source))),
.x-tree__viewport:not(.is-keyboard) :deep(.el-tree-node__content:hover),
.x-tree__viewport :deep(.el-tree-node__content.is-keyboard-hover),
.x-tree__viewport
  :deep(.el-tree-node__content:has([aria-haspopup='menu'][aria-expanded='true'], #{$action-hint})) {
  // Separate adjacent backgrounds without changing row height or hit targets.
  isolation: isolate;
  background: transparent;

  &::before {
    content: '';
    position: absolute;
    inset: 0 0 1px;
    z-index: -1;
    border-radius: inherit;
    background: var(--x-tree-row-bg, var(--tree-hover-bg));
    pointer-events: none;
  }
}

// Highlight only the label and counts. Drag and operation feedback take precedence.
.x-tree__body
  :deep(
    :where(.el-tree--highlight-current .el-tree-node.is-current > .el-tree-node__content)
      .x-tree__node-select
  ) {
  --x-tree-count-color: currentColor;
  color: var(--el-color-primary);
}

.x-tree__body
  :deep(.el-tree-node__content:has(.x-tree__node.is-operation-target))
  .x-tree__node-label,
.x-tree__body
  :deep(.el-tree-node__content:has(.x-tree__node.is-operation-target))
  .x-tree__node-amount {
  color: var(--el-color-warning-dark-2);
}

.x-tree__body.is-dragging :deep(.el-tree-node__content:has(.is-drag-source)) {
  --row-action-display: inline-flex;
  --tree-chevron-color: currentColor;
  --x-tree-row-bg: var(--tree-hover-bg);
  color: var(--tree-muted-color);

  // The folder, count and row actions each have their own foreground color.
  .is-drag-source * {
    color: inherit;
  }
}

.x-tree__body.is-dragging :deep(.el-tree-node__content.is-drop-target) {
  --x-tree-row-bg: var(--button-pressed-overlay)
    var(--table-tool-hover-bg, var(--el-fill-color-darker));
}

// The destination keeps the background even when the pointer moves to the controls.
.x-tree__body :deep(.el-tree-node__content:has(> .x-tree__node.is-move-preview)) {
  --x-tree-row-bg: transparent;
}

.x-tree-drag-preview__arrow,
.x-tree__body :deep(.el-tree-node__expand-icon) {
  box-sizing: content-box;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1em;
  height: 1em;
  margin-left: var(--x-tree-toggle-margin);
  border-radius: 4px;
  padding: var(--x-tree-toggle-padding);
  color: var(--tree-chevron-color);
  font-size: var(--x-tree-toggle-icon-size);
  transition: transform 0.15s ease-out;

  use {
    transition: transform 0.15s ease-out;
  }
  &:not(.expanded) use {
    transform: translateX(var(--tree-chevron-offset));
  }
}

.x-tree__body.is-virtual
  :deep(
    .el-tree-node.x-tree-node--loadable
      > .el-tree-node__content
      > .el-tree-node__expand-icon.is-leaf
  ) {
  visibility: visible;
  color: var(--tree-chevron-color);
  cursor: pointer;
}

.x-tree__body.is-asset-tree {
  // Keep the right inset in the node so only the leading space and arrow
  // count as hovering the expand control.
  :deep(.el-tree-node__content) {
    padding-right: 0;
  }

  .x-tree__node {
    margin-left: calc(var(--x-tree-icon-gap) - var(--x-tree-toggle-padding));
    padding-right: var(--x-tree-row-padding-right);
  }

  .x-tree__node-toggle {
    margin-left: 0;
  }

  // Rotate the glyph without rotating its square hover background.
  :deep(.el-tree-node__expand-icon) {
    transform: none;

    > svg {
      transition: transform 0.15s ease-out;
    }
  }

  :deep(.el-tree-node__expand-icon.expanded > svg) {
    transform: rotate(90deg);
  }

  @media (hover: hover) {
    &:not(.is-dragging)
      .x-tree__viewport:not(.is-keyboard)
      :deep(
        .el-tree-node__content:hover:has(> .x-tree__node:not(:hover)[aria-busy='false'])
          > .el-tree-node__expand-icon
      ) {
      background: var(--tree-hover-bg);
    }
  }
}

.x-tree__amount-loading {
  @include treeToolbar.loading-ring;
}

// Use the same arrow hit area for both renderers while children load.
.x-tree__body
  :deep(.el-tree-node__content:has(.x-tree__node[aria-busy='true']) > .el-tree-node__expand-icon) {
  > svg {
    visibility: hidden;
  }

  &::after {
    @include treeToolbar.loading-ring;
    content: '';
    position: absolute;
  }
}

// Suppress Element Plus' extra spinner next to the node icon.
.x-tree__body :deep(.el-tree-node__loading-icon) {
  display: none;
}

.x-tree__body :deep(.el-collapse-transition-enter-active),
.x-tree__body :deep(.el-collapse-transition-leave-active) {
  transition: none !important;
}

.x-tree__node {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: min-content;
  height: 100%;
}

.x-tree__node.is-disabled {
  opacity: 0.45;
}

.x-tree__body :deep(.el-tree-node__content:has(.is-move-dimmed) > .el-tree-node__expand-icon),
.x-tree__node.is-move-dimmed > :not(.x-tree__move-actions) {
  opacity: 0.45;

  @media (prefers-reduced-motion: no-preference) {
    animation: x-tree-move-dim 180ms ease-out;
  }
}

@keyframes x-tree-move-dim {
  from {
    opacity: 1;
  }
}

.x-tree__checkbox {
  flex: none;
  height: 100%;
  margin: 0 4px;
}

.x-tree__node-grip {
  display: none;
  position: relative;
  flex: none;
  width: 18px;
  height: 100%;
  margin-right: 2px;
  align-items: center;
  justify-content: center;
  color: var(--tree-chevron-color);
  font-size: 12px;
  cursor: grab;
  isolation: isolate;

  &.is-touch-draggable {
    touch-action: none;
    -webkit-touch-callout: none;
  }

  &:active,
  .is-drag-source & {
    cursor: grabbing;
  }

  .x-tree__body:not(.is-dragging) &:hover::before {
    content: '';
    position: absolute;
    z-index: -1;
    width: 100%;
    aspect-ratio: 1;
    border-radius: var(--list-corner-radius, 4px);
    background: var(--tree-hover-bg);
    pointer-events: none;
  }
}

// Keep the handle outside the action buttons so the row receives drag events.
.x-tree__node-grip + .x-tree__root-actions {
  padding-left: 0;
}

.x-tree__node-grip:not(:has(+ .x-tree__root-actions)) {
  // Use the More button's right inset when the handle is the only action.
  margin-right: calc(7px - var(--x-tree-row-padding-right));
}

.x-tree__node.is-drag-source .x-tree__node-grip {
  display: flex;
}

@media (hover: hover) {
  .x-tree__body:not(.is-dragging)
    .x-tree__viewport:not(.is-keyboard)
    :deep(.el-tree-node__content:is(:hover, :has(#{$action-hint}))) {
    --row-action-display: inline-flex;

    .x-tree__node-grip {
      display: flex;
    }
  }
}

.x-tree__node-toggle {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--x-tree-icon-size);
  height: var(--x-tree-icon-size);
  margin: 0 0 0 calc(var(--x-tree-icon-gap) - var(--x-tree-toggle-padding));
  padding: 0;
  border: 0;
  outline: none;
  color: inherit;
  background: transparent;
  cursor: pointer;
}

// Keep at least one character when actions appear, even in a deeply indented row.
.x-tree__node:has(
    .x-tree__node-grip,
    .x-tree__root-actions,
    .x-tree__move-actions,
    .node-asset-tree__node-tools
  )
  .x-tree__node-label {
  width: 1em;
}

@media (any-pointer: coarse), (hover: none), (max-width: 767px) {
  // Keep the grip visible with the selected row's More button on touch screens.
  .x-tree__body:not(.is-dragging)
    :deep(.el-tree-node.is-current > .el-tree-node__content)
    .x-tree__node-grip {
    display: flex;
  }

  .x-tree-context-menu.x-tree-tools-popper :deep(.x-tree-context-menu__item) {
    min-height: clamp(28px, 5vh, 36px);
  }
}

.x-tree__node-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--x-tree-icon-size);
  height: var(--x-tree-icon-size);
  color: var(--el-text-color-secondary);
  font-size: var(--x-tree-icon-size);
}

.x-tree__node-select {
  display: flex;
  flex: 1;
  align-items: center;
  align-self: stretch;
  min-width: min-content;
  padding-left: 7px;
  cursor: pointer;
}

// Keep the space before visible actions inside the label's click and tap target.
@mixin selectable-action-gap {
  .x-tree__node-select:has(+ .x-tree__node-grip) {
    padding-right: 8px;
  }

  .x-tree__node-select:has(+ .x-tree__root-actions) {
    padding-right: var(--tree-row-action-gap);
  }

  .x-tree__node-select + .x-tree__root-actions {
    padding-left: 0;
  }
}

@media (hover: hover) {
  .x-tree__node:is(:hover, :has(#{$action-hint})),
  .x-tree__node.is-drag-source {
    @include selectable-action-gap;
  }
}

@media (hover: none) {
  .x-tree__node:has(.x-tree__root-refresh, .x-tree__root-toggle),
  :deep(.el-tree-node.is-current > .el-tree-node__content) .x-tree__node:has(.x-tree__node-grip) {
    @include selectable-action-gap;
  }
}

.x-tree__node-label {
  // Grow past the minimum reading width, but keep the count next to short labels.
  flex: 1 1 auto;
  min-width: 0;
  width: var(--x-tree-label-min-width);
  max-width: max-content;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@container (max-width: 245px) {
  .x-tree__node-label {
    width: 6em;
  }

  // WebKit otherwise reserves the full label width for a short, non-wrapping
  // folder name, pushing its count and actions past the edge of the tree.
  .x-tree__node:not(.is-asset) .x-tree__node-label {
    max-width: min-content;
  }
}

.x-tree__node-label mark {
  color: var(--el-color-primary);
  background: transparent;
}

// Asset labels keep the tree's font (monospace mixes poorly with folder names and CJK
// text); tabular digits still line up the addresses.
.x-tree__node.is-asset .x-tree__node-label {
  display: flex;
  font-variant-numeric: tabular-nums;

  > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  // Give the sort field priority when the row is narrow.
  .x-tree__node-secondary {
    flex: 1 1 0;
    white-space: pre;

    &.is-too-narrow {
      visibility: hidden;
    }
  }
}

.x-tree__node-amount {
  display: inline-flex;
  align-items: center;
  flex: none;
  margin-left: 4px;
  color: var(--x-tree-count-color, var(--tree-muted-color));
  font-size: var(--tree-font-size);
  font-variant-numeric: tabular-nums;
}

.x-tree__node-amounts {
  white-space: nowrap;

  > :deep(button) {
    all: unset;
    // Override the global form-control font so numbers match their parentheses.
    font-family: inherit !important;
    line-height: 20px;
    // Extend the click target without adding space around slashes or parentheses.
    padding-inline: 2px;
    margin-inline: -2px;
    border-radius: var(--list-corner-radius, 4px);
    cursor: pointer;

    &:focus-visible {
      outline: 1px solid var(--el-color-primary);
    }
  }
}

@media (hover: hover) {
  .x-tree__node-amount > [data-amount] {
    text-align: center;

    // Reserve the semibold width so separators and adjacent counts stay put.
    &::before {
      content: attr(data-amount);
      display: block;
      height: 0;
      overflow: hidden;
      visibility: hidden;
      font-weight: 600;
    }

    &:hover {
      font-weight: 600;
      text-decoration: underline 1px;
      text-underline-offset: 2px;
    }
  }
}

.x-tree__rename {
  flex: 1;
  width: 0;
  min-width: var(--x-tree-label-min-width);
  user-select: text;

  :deep(.el-input__wrapper) {
    border-radius: var(--list-corner-radius, 4px);
  }
}

.x-tree__rename :deep(.el-input__inner) {
  user-select: text;
}

.x-tree__body :deep(.el-empty) {
  padding-top: 80px;
}

.x-tree__body.is-empty :deep(.el-tree__empty-block) {
  display: none;
}

.x-tree__drag-image {
  position: fixed;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
  background: rgba(0, 0, 0, 0.01);
}

.x-tree-drag-preview {
  @include selectable-action-gap;
  --row-action-display: inline-flex;
  position: fixed;
  inset: 0 auto auto 0;
  z-index: 4000;
  transform-origin: top left;
  pointer-events: none;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color-overlay);
  box-shadow: var(--el-box-shadow);
}

.x-tree-drag-preview__target {
  &:not(:has(.x-tree-drag-preview__name)) {
    display: none;
  }

  display: flex;
  position: absolute;
  bottom: calc(100% + 5px);
  left: 0;
  box-sizing: border-box;
  max-width: 100%;
  padding: 4px 9px;
  overflow: hidden;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-text-color-primary);
  color: var(--el-bg-color);
  line-height: 18px;
  white-space: pre;

  .is-near-top & {
    top: calc(var(--x-tree-row-height) + 5px);
    bottom: auto;
  }
}

.x-tree-drag-preview__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.x-tree-drag-preview__row {
  position: relative;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  height: var(--x-tree-row-height);
  overflow: hidden;
  padding-right: var(--x-tree-row-padding-right);

  &:first-child {
    border-radius: inherit;
    // Keep the floating row between the original row and the drop target in both themes.
    background: var(--el-fill-color-dark);
    background: color-mix(in srgb, var(--el-text-color-primary) 12%, transparent);
  }

  .x-tree__node,
  .x-tree__node-select {
    min-width: 0;
  }
}

.x-tree-drag-preview__arrow {
  &.is-leaf {
    visibility: hidden;
  }
  &.expanded {
    transform: rotate(90deg);
  }
}
</style>

<style lang="scss">
.x-tree-context-menu {
  position: fixed;
  z-index: 3000;
  max-height: min(var(--menu-max-height, 420px), 420px, calc(100vh - 16px));
  overflow: auto;
  overscroll-behavior: contain;
  outline: none;
}
</style>
