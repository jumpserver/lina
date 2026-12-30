<template>
  <div
    :style="treeStyle"
    :class="{
      'is-fill-height': treeSetting.fillHeight,
      'is-search-visible': treeSetting.showSearch && searchVisible
    }"
    class="user-tree"
    data-tooltip-boundary
  >
    <TreeToolbar
      v-if="hasHeaderActions || $slots['tree-header']"
      ref="toolsDropdown"
      :count-status="innerTree?.countStatus"
      :show-search="treeSetting.showSearch"
      :search-visible="searchVisible"
      :show-menu="hasToolsMenu"
      menu-class="user-tree-tools-popper"
      @toggle-search="toggleSearch"
      @focus-search="focusSearchInput"
    >
      <template v-if="$slots['tree-header']" #header><slot name="tree-header" /></template>
      <TreeSettingsSubmenu
        v-if="treeSetting.showDisplayContent"
        icon="tree-nodes"
        :title="$t('TreeMenu.NodeContent')"
        :group-title="$t('NodeAssetTreeDisplayContent')"
        :model-value="displayMode"
        :options="displayOptions"
        @change="setDisplayMode"
      >
        <TreeSettingsGroup
          v-if="treeSetting.showUserOrder && displayMode !== 'groups'"
          :title="$t('UserTreeSort')"
          :model-value="userOrder"
          :options="userOrderOptions"
          @change="setUserOrder"
        />
      </TreeSettingsSubmenu>
      <PermissionCountMenu
        v-if="permissionColumns"
        :enabled="showRuleCounts"
        :model-value="permissionCounts"
        :options="treeSetting.permissionCountOptions"
        user-tree
        @change="setPermissionCounts"
      />
      <TreeSettingsSubmenu
        v-else-if="treeSetting.showPermissionScope"
        icon="tree-counts"
        v-model:enabled="showRuleCounts"
        :title="$t('NodeAssetTreeMetricPermission')"
        :group-title="$t('NodeAssetTreeMetric')"
        :aria-label="$t('PermissionScope')"
        :model-value="permissionScope"
        :options="permissionScopeOptions"
        :toggle-hint="$t('TreePermissionListHelp')"
        @change="setPermissionScope"
      />
      <template #panel-search>
        <el-input
          ref="searchInput"
          aria-keyshortcuts="T"
          v-model="searchKeyword"
          :aria-label="searchPlaceholder"
          :placeholder="visibleSearchPlaceholder"
          class="user-tree__search-control"
          clearable
          @focus="searchFocused = true"
          @blur="searchFocused = false"
          @input="handleSearchInput"
          @keydown.enter.prevent="handleSearchEnter"
          @keydown.esc.stop.prevent="toggleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
          <template v-if="!searchKeyword" #suffix>
            <kbd class="x-tree-tools__shortcut" aria-hidden="true">T</kbd>
          </template>
        </el-input>
      </template>
    </TreeToolbar>

    <XTree
      :key="`${displayMode}:${userOrder}`"
      ref="tree"
      :setting="xTreeSetting"
      :show-toolbar="false"
      @refresh="refresh"
      @tree-init-finish="$emit('tree-init-finish', $event)"
      @url-change="$emit('url-change', $event)"
    >
      <template #node-icon="{ data, expanded, leaf }">
        <svg-icon
          v-if="data.meta?.type === 'user_group' || data.meta?.type === 'user'"
          :icon-class="data.meta.type === 'user_group' ? 'nav-user-group' : 'nav-user'"
          class="user-tree__resource-icon"
        />
        <TreeFolderIcon v-else :expanded="expanded" :leaf="leaf" />
      </template>
      <template #rMenu="slotProps">
        <slot name="rMenu" v-bind="slotProps" />
      </template>
    </XTree>
  </div>
</template>

<script>
import { useTemplateRef } from 'vue'
import PermissionCountMenu from '@/components/Tree/PermissionCountMenu.vue'
import { permissionCountMixin, initialPermissionCounts } from '@/components/Tree/permissionCounts'
import TreeFolderIcon from '@/components/Tree/TreeFolderIcon.vue'
import TreeSettingsGroup from '@/components/Tree/TreeSettingsGroup.vue'
import TreeSettingsSubmenu from '@/components/Tree/TreeSettingsSubmenu.vue'
import TreeToolbar from '@/components/Tree/TreeToolbar.vue'
import { searchFieldHint } from '@/utils/vue/searchFieldHint.js'
import { useTreeSearchVisibility } from '@/components/Tree/searchPreference'
import XTree from '@/components/Tree/XTree/index.vue'
import { createXTreeSetting, X_TREE_LOAD_MODES } from '@/components/Tree/XTree/config'
import {
  isUserTreeOrder,
  normalizeUserTreeResponse,
  toUserTreeResource,
  USER_TREE_ORDER_VALUES,
  USER_TREE_RESOURCE_TYPES
} from './provider'
import * as _ from 'lodash-es'

const SETTINGS_CACHE_PREFIX = 'jms.user-tree.settings.'
const DISPLAY_MODES = Object.freeze(['groups', 'users', 'all'])
const PERMISSION_SCOPES = Object.freeze(['direct', 'effective'])
const METRIC_RESOURCE_TYPES = USER_TREE_RESOURCE_TYPES

function getSettingsCacheKey(setting = {}) {
  const key = String(setting.settingsCacheKey || '').trim()
  return key ? `${SETTINGS_CACHE_PREFIX}${key}` : ''
}

function readCachedSettings(setting) {
  const key = getSettingsCacheKey(setting)
  if (!key || typeof window === 'undefined') {
    return {}
  }
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function writeCachedSettings(setting, value) {
  const key = getSettingsCacheKey(setting)
  if (!key || typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Browser storage may be disabled; the current in-memory settings remain valid.
  }
}

function responseResults(response) {
  if (Array.isArray(response)) {
    return response
  }
  return response?.results || response?.tree || []
}

function responseWithResults(response, results) {
  return Array.isArray(response) ? results : { ...response, results }
}

function isUngroupedUser(node) {
  return (
    node.meta?.type === 'user' &&
    (node.meta.data?.parent_type === 'ungrouped_users' ||
      String(node.pId || node.parent_key || '').startsWith('ungrouped_users:'))
  )
}

function metricResources(nodes) {
  const seen = new Set()
  const resources = []
  for (const node of nodes || []) {
    const resource = toUserTreeResource(node)
    const key = `${resource.type}:${resource.resourceId}`
    if (!resource.resourceId || !METRIC_RESOURCE_TYPES.includes(resource.type) || seen.has(key)) {
      continue
    }
    seen.add(key)
    resources.push(resource)
  }
  return resources
}

function markSearchChildrenProjections(response) {
  const roots = responseResults(response)
  const nodes = []
  const parentIds = new Set()
  const stack = [...roots]
  while (stack.length) {
    const node = stack.pop()
    nodes.push(node)
    if (node?.pId !== undefined && node?.pId !== null && node.pId !== '') {
      parentIds.add(String(node.pId))
    }
    if (node?.children?.length) {
      parentIds.add(String(node.id))
      stack.push(...node.children)
    }
  }
  nodes.forEach((node) => {
    if (parentIds.has(String(node?.id)) && toUserTreeResource(node).type !== 'user') {
      node._childrenProjection = true
      node._reloadProjectedChildren = false
    }
  })
  return response
}

/**
 * The organization can show groups, users, or users nested under their groups.
 *
 * The component is endpoint-agnostic. Its data source may implement:
 *
 * - root({ refresh, display, order, signal })
 * - children({ parent, level, limit, offset, display, order, signal })
 * - search({ keyword, limit, display, order, signal })
 * - metrics({ fresh, items, metric, metrics, mode, filters, nodes, signal })
 *
 * Nodes use the neutral XTree shape. User occurrences may have composite UI
 * IDs, while their stable UUID remains in `meta.data.resource_id`.
 */
export default {
  name: 'UserTree',
  components: {
    PermissionCountMenu,
    TreeFolderIcon,
    TreeSettingsGroup,
    TreeSettingsSubmenu,
    TreeToolbar,
    XTree
  },
  mixins: [permissionCountMixin],
  props: {
    dataSource: {
      type: Object,
      default: null
    },
    setting: {
      type: Object,
      default: () => ({})
    }
  },
  emits: [
    'children-truncated',
    'metric-change',
    'permission-scope-change',
    'search-state-change',
    'select',
    'selected',
    'selection-clear',
    'sort-change',
    'tree-init-finish',
    'url-change'
  ],
  setup({ setting }) {
    return { innerTree: useTemplateRef('tree'), ...useTreeSearchVisibility(setting) }
  },
  data() {
    const cached = readCachedSettings(this.setting)
    // Keep the previous two-number layout for saved combinations. A lone
    // effective count becomes the user's total, including group grants.
    const saved = cached.permissionCounts
    if (Array.isArray(saved) && saved.includes('effective')) {
      cached.permissionCounts = saved.length === 1 ? ['total'] : ['direct', 'total']
    }
    const configuredScope = PERMISSION_SCOPES.includes(this.setting.defaultPermissionScope)
      ? this.setting.defaultPermissionScope
      : 'effective'
    const permissionScope = PERMISSION_SCOPES.includes(cached.permissionScope)
      ? cached.permissionScope
      : configuredScope
    const configuredOrder = isUserTreeOrder(this.setting.defaultUserOrder)
      ? this.setting.defaultUserOrder
      : 'name'
    const userOrder = isUserTreeOrder(cached.userOrder) ? cached.userOrder : configuredOrder
    return {
      displayMode:
        this.setting.showDisplayContent !== false && DISPLAY_MODES.includes(cached.displayMode)
          ? cached.displayMode
          : 'all',
      permissionScope,
      ...initialPermissionCounts(this.setting, cached),
      showRuleCounts: cached.showRuleCounts !== false,
      searchFocusFrame: null,
      searchKeyword: '',
      searchState: { active: false, truncated: false },
      userOrder
    }
  },
  computed: {
    structureLoading() {
      return this.$refs.tree?.structureLoading
    },
    treeSetting() {
      return createXTreeSetting({
        showCollapse: true,
        showDisplayContent: true,
        showPermissionScope: true,
        showRefresh: true,
        showSearch: true,
        showUserOrder: true,
        fillHeight: true,
        height: '100%',
        minHeight: '360px',
        childrenLimit: 100,
        ...this.setting,
        loadMode: this.setting.loadMode || X_TREE_LOAD_MODES.LAZY
      })
    },
    provider() {
      return this.dataSource || this.treeSetting.dataSource || {}
    },
    effectiveMetricMode() {
      if (this.permissionColumns) return this.permissionColumns[0].key
      return this.permissionScope === 'direct' ? 'permission_direct' : 'permission_effective'
    },
    summaryPermissionColumns() {
      return this.treeSetting.permissionCountOptions?.filter(({ value }) => value === 'total')
    },
    ungroupedUserColumns() {
      // Without a group, direct and total are identical. Keep the first selected scope.
      return this.permissionColumns?.slice(0, 1)
    },
    permissionScopeOptions() {
      return [
        {
          icon: 'nav-user-group',
          label: this.$t('TreeScopeWithGroups'),
          help: this.$t('UserTreePermissionScopeEffective'),
          value: 'effective'
        },
        {
          icon: 'nav-user-check',
          label: this.$t('TreeScopeDirect'),
          help: this.$t('UserTreePermissionScopeDirect'),
          value: 'direct'
        }
      ]
    },
    displayOptions() {
      return [
        { icon: 'nav-user-group', label: this.$t('TreeMenu.GroupsOnly'), value: 'groups' },
        { icon: 'nav-user', label: this.$t('TreeMenu.UsersOnly'), value: 'users' },
        { icon: 'nav-grid', label: this.$t('TreeMenu.GroupsAndUsers'), value: 'all' }
      ]
    },
    searchPlaceholder() {
      if (this.displayMode === 'groups') return this.$t('TreeMenu.SearchGroups')
      if (this.displayMode === 'users') return this.$t('TreeMenu.SearchUsers')
      return this.$t('UserTreeSearchPlaceholder')
    },
    visibleSearchPlaceholder() {
      if (!this.searchFocused) return this.$t('Search')
      const fields = []
      if (this.displayMode !== 'users') fields.push(this.$t('UserGroup'))
      if (this.displayMode !== 'groups') {
        fields.push(this.$t('TreeMenu.UserName'), this.$t('Username'))
      }
      return searchFieldHint(fields)
    },
    userOrderOptions() {
      return USER_TREE_ORDER_VALUES.map((value) => ({
        icon: value === 'username' ? 'nav-user-login' : 'nav-user',
        label: this.$t(value === 'username' ? 'Username' : 'TreeMenu.UserName'),
        value
      }))
    },
    hasToolsMenu() {
      return this.treeSetting.showPermissionScope || this.treeSetting.showDisplayContent
    },
    hasHeaderActions() {
      return this.treeSetting.showSearch || this.hasToolsMenu
    },
    treeStyle() {
      const toCssSize = (value, fallback) => {
        if (typeof value === 'number') {
          return `${value}px`
        }
        return value || fallback
      }
      return {
        '--user-tree-height': toCssSize(this.treeSetting.height, '100%'),
        '--user-tree-min-height': toCssSize(this.treeSetting.minHeight, '360px')
      }
    },
    xTreeSetting() {
      const normalizedInitialData = Array.isArray(this.treeSetting.initialData)
        ? responseResults(this.normalizeTreeResponse(this.treeSetting.initialData))
        : null
      return {
        ...this.treeSetting,
        listTreeScope: this.listTreeScope,
        amountColumns: this.permissionColumns,
        getAmountColumns: this.permissionColumns ? this.getPermissionColumns : undefined,
        activeAmountKey: `permission_${this.currentPermissionScope}`,
        listTreeDisplay: this.displayMode,
        listTreeOrder: this.userOrder,
        normalizeListTree: this.normalizeTreeResponse,
        amountPredicate: this.shouldHandleAmount,
        amountTypes: METRIC_RESOURCE_TYPES,
        amountsEnabled: this.showRuleCounts,
        childrenPagination: true,
        callback: {
          ...this.treeSetting.callback,
          onSearchStateChange: this.handleSearchStateChange,
          onSelected: this.handleSelected
        },
        dataSource: undefined,
        getAmountKey: (node) => {
          const resource = toUserTreeResource(node)
          return resource.resourceId ? `${resource.type}:${resource.resourceId}` : ''
        },
        getAmountResultKey: (item) => {
          const id = item?.id ?? item?.resource_id
          if (id === undefined || id === null) {
            return ''
          }
          const hasType = Boolean(item?.type || item?.meta?.type)
          if (!hasType) {
            return String(id)
          }
          const resource = toUserTreeResource(item)
          return resource.resourceId === undefined || resource.resourceId === null
            ? ''
            : `${resource.type}:${resource.resourceId}`
        },
        getNodeAmountResourceId: (node) => toUserTreeResource(node).resourceId,
        getNodeAmountTitle: this.getMetricAmountTitle,
        getNodeKey: (node) => node?.meta?.data?.tree_id ?? node?.id,
        getNodeLabel: this.getResourceLabel,
        initialData: normalizedInitialData,
        lazyLoad: true,
        loadChildren: this.loadChildren,
        loadNodeAmounts: typeof this.provider.metrics === 'function' ? this.loadMetrics : undefined,
        loadRoot: this.loadRoot,
        readOnly: true,
        search: typeof this.provider.search === 'function' ? this.search : undefined,
        showAssetScope: false,
        // Regular ElTree is required because TreeV2 does not provide a lazy-load hook.
        showAssets: true,
        showSearch: false,
        virtualizeSearch: false
      }
    }
  },
  watch: {
    showRuleCounts: 'persistSettings'
  },
  created() {
    this.debouncedSearch = _.debounce(this.searchNow, 250)
  },
  deactivated() {
    this.debouncedSearch?.cancel()
    window.cancelAnimationFrame(this.searchFocusFrame)
    this.searchFocusFrame = null
    this.$refs.toolsDropdown?.handleClose?.()
  },
  beforeUnmount() {
    this.debouncedSearch?.cancel()
    window.cancelAnimationFrame(this.searchFocusFrame)
  },
  methods: {
    normalizeTreeResponse(response) {
      return normalizeUserTreeResponse(response, this.displayMode)
    },
    async loadRoot(payload) {
      if (typeof this.provider.root !== 'function') {
        return []
      }
      const response = await this.provider.root({
        ...payload,
        display: this.displayMode,
        order: this.userOrder
      })
      return this.normalizeTreeResponse(response)
    },
    async loadChildren({ level, next, parent, signal }) {
      if (typeof this.provider.children !== 'function') {
        return []
      }
      const resource = toUserTreeResource(parent)
      const offset = next?.phase === 'users' ? Math.max(0, Number(next.offset) || 0) : 0
      const response = await this.provider.children({
        display: this.displayMode,
        level,
        limit: this.treeSetting.childrenLimit,
        offset,
        order: this.userOrder,
        parent: resource,
        signal
      })
      const normalized = this.normalizeTreeResponse(response)
      if (Array.isArray(normalized)) {
        return normalized
      }
      const hasMore = Boolean(response?.has_more)
      const nextOffset = Number(
        response?.next_offset ?? offset + Number(response?.returned_count ?? 0)
      )
      return {
        ...normalized,
        node_pagination: {
          has_more: hasMore,
          limit: Number(response?.limit) || Number(this.treeSetting.childrenLimit) || 100,
          next:
            hasMore && Number.isFinite(nextOffset) && nextOffset > offset
              ? { offset: nextOffset, phase: 'users' }
              : '',
          parent_key: parent.id
        }
      }
    },
    async search({ keyword, limit, signal }) {
      if (typeof this.provider.search !== 'function') {
        return []
      }
      const response = await this.provider.search({
        display: this.displayMode,
        keyword,
        limit,
        order: this.userOrder,
        signal
      })
      return markSearchChildrenProjections(this.normalizeTreeResponse(response))
    },
    getPermissionColumns(node) {
      if (isUngroupedUser(node)) return this.ungroupedUserColumns
      // Neither the organization nor the ungrouped bucket is a grant target.
      const type = node.meta?.type
      return type === 'organization' || type === 'ungrouped_users'
        ? this.summaryPermissionColumns
        : this.permissionColumns
    },
    async loadMetrics(nodeIds, { fresh, nodes, signal, filters }) {
      if (typeof this.provider.metrics !== 'function') {
        return { results: [] }
      }
      const resources = metricResources(nodes)
      if (!resources.length) {
        return { results: [] }
      }
      const items = resources.map((resource) => ({
        type: resource.type,
        id: resource.resourceId
      }))
      const resourceTypeById = new Map(
        resources.map((resource) => [String(resource.resourceId), resource.type])
      )
      const response = await this.provider.metrics({
        fresh,
        filters,
        items,
        metric: this.effectiveMetricMode,
        metrics: this.permissionMetricKeys(nodes),
        mode: this.effectiveMetricMode,
        nodeIds,
        nodes: resources,
        signal
      })
      const results = responseResults(response).map((item) => {
        const amount = Number(item?.assets_amount ?? item?.count ?? item?.amount ?? item?.value)
        const id = item?.id ?? item?.resource_id
        const result = {
          ...item,
          id,
          type: item?.type || resourceTypeById.get(String(id))
        }
        if (Number.isFinite(amount)) {
          result.assets_amount = amount
        }
        return result
      })
      return responseWithResults(response, results)
    },
    handleSearchInput(value) {
      if (!value.trim()) return this.handleSearchEnter()
      this.debouncedSearch()
    },
    handleSearchEnter() {
      this.debouncedSearch.cancel()
      return this.searchNow()
    },
    searchNow() {
      return this.$refs.tree?.searchTree?.(this.searchKeyword.trim(), {
        limit: this.treeSetting.searchLimit
      })
    },
    toggleSearch() {
      this.toggleSearchVisibility()
      if (this.searchVisible) {
        return
      }
      this.searchKeyword = ''
      this.debouncedSearch.cancel()
      this.searchNow()
    },
    focusSearchInput() {
      this.$nextTick(() => {
        window.cancelAnimationFrame(this.searchFocusFrame)
        this.searchFocusFrame = window.requestAnimationFrame(() => {
          this.searchFocusFrame = null
          this.$refs.searchInput?.focus?.()
        })
      })
    },
    handleSearchStateChange(state) {
      this.searchState = state.error ? { ...this.searchState, error: state.error } : state
      this.treeSetting.callback?.onSearchStateChange?.(state)
      this.$emit('search-state-change', state)
    },
    handleSelected(event, data, { amountKey } = {}) {
      const resource = toUserTreeResource(data)
      this.selectPermissionCount(event, data, amountKey)
      const context = {
        metricMode: this.effectiveMetricMode,
        permissionAll: this.currentPermissionScope === 'direct' ? '0' : '1',
        permissionScope: this.currentPermissionScope,
        search: this.searchState.active ? { ...this.searchState } : null,
        userOrder: this.userOrder
      }
      this.treeSetting.callback?.onSelected?.(event, data, context)
      this.$emit('select', resource, context)
      this.$emit('selected', resource, context)
    },
    setPermissionScope(value) {
      if (this.permissionColumns) {
        const scope = value === 'effective' ? 'total' : value
        if (this.treeSetting.permissionCountOptions.some((option) => option.value === scope)) {
          this.setPermissionCounts([scope])
        }
        return
      }
      if (!PERMISSION_SCOPES.includes(value) || value === this.permissionScope) {
        return
      }
      this.permissionScope = value
      this.persistSettings()
      this.reloadVisibleMetrics({ allLoaded: true, fresh: false, resetNormal: true })
      const context = {
        permissionAll: value === 'direct' ? '0' : '1',
        permissionScope: value
      }
      this.treeSetting.callback?.onMetricModeChange?.(this.effectiveMetricMode, context)
      this.$emit('metric-change', this.effectiveMetricMode, context)
      const current = this.getSelectedNodes()[0] || null
      this.treeSetting.callback?.onPermissionScopeChange?.(value, current)
      this.$emit('permission-scope-change', value, current)
      if (current) {
        this.handleSelected(null, current)
      }
    },
    setDisplayMode(value) {
      if (!DISPLAY_MODES.includes(value) || value === this.displayMode) return
      this.displayMode = value
      return this.restartTreeView('display')
    },
    setUserOrder(value) {
      if (!isUserTreeOrder(value) || value === this.userOrder) {
        return
      }
      this.userOrder = value
      this.treeSetting.callback?.onUserOrderChange?.(value)
      this.$emit('sort-change', value)
      return this.restartTreeView('sort')
    },
    async restartTreeView(reason) {
      this.debouncedSearch.cancel()
      this.persistSettings()
      this.clearSelection(reason)
      this.searchState = { active: false, truncated: false }
      await this.$nextTick()
      if (this.searchKeyword.trim()) await this.searchNow()
    },
    persistSettings() {
      writeCachedSettings(this.treeSetting, {
        displayMode: this.displayMode,
        permissionScope: this.permissionScope,
        ...(this.permissionColumns && { permissionCounts: this.permissionCounts }),
        showRuleCounts: this.showRuleCounts,
        userOrder: this.userOrder
      })
    },
    getResourceType(data) {
      return toUserTreeResource(data).type
    },
    getResourceLabel(data) {
      const type = this.getResourceType(data)
      if (type === 'ungrouped_users') {
        return this.$t('UserTreeUngroupedUsers')
      }
      if (type !== 'user') {
        return data?.name || data?.meta?.data?.name || ''
      }
      const name = data?.name || data?.meta?.data?.name || ''
      const username = data?.username || data?.meta?.data?.username || ''
      if (!name || !username || name === username) return name || username
      return this.userOrder === 'username' ? `${username} · ${name}` : `${name} · ${username}`
    },
    shouldHandleAmount(data) {
      const resource = toUserTreeResource(data)
      return Boolean(resource.resourceId && METRIC_RESOURCE_TYPES.includes(resource.type))
    },
    getMetricAmountTitle(data) {
      const type = this.getResourceType(data)
      if (type === 'organization') {
        return this.$t('UserTreeAmountTipOrganization')
      }
      if (type === 'user_group') {
        return this.$t('UserTreeAmountTipGroupDirect')
      }
      if (type === 'ungrouped_users') {
        return this.$t('UserTreeAmountTipUngroupedUsers')
      }
      return this.$t(
        this.permissionScope === 'direct' || isUngroupedUser(data)
          ? 'UserTreeAmountTipUserDirect'
          : 'UserTreeAmountTipUserEffective'
      )
    },
    async refresh() {
      this.clearSelection('refresh')
      this.debouncedSearch.cancel()
      this.searchKeyword = ''
      this.searchState = { active: false, truncated: false }
      await this.$refs.tree?.refresh?.()
    },
    collapseAll() {
      return this.$refs.tree?.collapseAll?.()
    },
    reloadVisibleMetrics(options = { fresh: true, resetNormal: true }) {
      return this.$refs.tree?.reloadVisibleNodeAmounts?.(options)
    },
    invalidateNormalMetrics() {
      return this.$refs.tree?.invalidateNormalMetrics?.()
    },
    refreshRelationMetrics(resourceIds) {
      return this.$refs.tree?.refreshAssetRelationAmounts?.(resourceIds)
    },
    refreshAssetRelationAmounts(resourceIds) {
      return this.refreshRelationMetrics(resourceIds)
    },
    setNodeMetric(id, amount) {
      const tree = this.$refs.tree
      if (!tree?.setNodeMetric) {
        return false
      }
      const target = String(id)
      const visited = new Set()
      let matched = Boolean(tree.setNodeMetric(id, amount))
      const stack = [...this.getAllNodes(), ...this.getNodes()]
      while (stack.length) {
        const node = stack.pop()
        const resource = toUserTreeResource(node)
        if (
          resource.treeId &&
          !visited.has(String(resource.treeId)) &&
          ((resource.resourceId !== undefined &&
            resource.resourceId !== null &&
            String(resource.resourceId) === target) ||
            String(resource.treeId) === target)
        ) {
          visited.add(String(resource.treeId))
          matched = Boolean(tree.setNodeMetric(resource.treeId, amount)) || matched
        }
        if (node?.children?.length) {
          stack.push(...node.children)
        }
      }
      return matched
    },
    setMetricMode(mode) {
      if (mode === 'permission_direct') {
        this.setPermissionScope('direct')
      } else if (mode === 'permission_effective') {
        this.setPermissionScope('effective')
      } else if (mode === 'permission_total') {
        this.setPermissionScope('total')
      }
    },
    getSelectedNodes() {
      return this.$refs.tree?.getSelectedNodes?.() || []
    },
    clearSelection(reason = 'manual') {
      const previous = this.$refs.tree?.clearSelection?.()
      // A search match can still filter the list after its branch has disappeared.
      if (!previous && reason !== 'display' && reason !== 'sort') {
        return null
      }
      const context = {
        permissionAll: this.currentPermissionScope === 'direct' ? '0' : '1',
        permissionScope: this.currentPermissionScope,
        reason,
        userOrder: this.userOrder
      }
      this.treeSetting.callback?.onSelectionClear?.(previous, context)
      this.$emit('selection-clear', previous, context)
      return previous
    },
    getNodes() {
      return this.$refs.tree?.getNodes?.() || []
    },
    getAllNodes() {
      return this.$refs.tree?.getAllNodes?.() || []
    },
    getTreeSnapshot() {
      return {
        ...this.$refs.tree?.getTreeSnapshot?.(),
        displayMode: this.displayMode,
        effectiveMetricMode: this.effectiveMetricMode,
        metricMode: this.effectiveMetricMode,
        permissionScope: this.currentPermissionScope,
        search: { ...this.searchState },
        userOrder: this.userOrder
      }
    },
    selectNode(node) {
      return this.$refs.tree?.selectNode?.(node)
    },
    hideRMenu() {
      return this.$refs.tree?.hideRMenu?.()
    }
  }
}
</script>

<style lang="scss" scoped>
@use '../XTree/toolbar' as treeToolbar;

.user-tree {
  display: flex;
  flex-direction: column;
  height: var(--user-tree-height, 100%);
  min-height: var(--user-tree-min-height, 360px);
}

.user-tree__search-control {
  @include treeToolbar.search-control;

  width: 100%;
}

.user-tree__resource-icon {
  flex: none;
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  color: var(--el-color-primary);
}

.user-tree :deep(.x-tree) {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.user-tree.is-search-visible :deep(.x-tree__body) {
  border-top: 0;
}
</style>
