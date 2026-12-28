<template>
  <div
    :style="treeStyle"
    :class="{
      'is-fill-height': treeSetting.fillHeight,
      'is-search-visible': treeSetting.showSearch && searchVisible
    }"
    class="node-asset-tree"
    data-tooltip-boundary
  >
    <TreeToolbar
      v-if="hasHeaderActions || $slots['tree-header']"
      :locked="innerTree?.moveLocked"
      :node-actions="innerTree?.nodeActionSettings"
      :count-status="innerTree?.countStatus"
      :show-search="treeSetting.showSearch"
      :search-visible="searchVisible"
      :show-menu="hasToolsMenu"
      menu-class="node-asset-tree-tools-popper"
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
        :options="nodeDisplayOptions"
        @change="handleDisplayModeChange"
      >
        <template v-if="includeAssets">
          <TreeSettingsGroup
            v-model:enabled="assetAddressVisible"
            muted
            toggle-icon="language-globe"
            :title="$t('assetAddress')"
          />
          <TreeSettingsGroup
            v-if="showAssetOrder"
            :title="$t('NodeAssetTreeAssetOrder')"
            :model-value="assetOrder"
            :options="assetOrderOptions"
            @change="handleAssetOrderChange"
          />
        </template>
      </TreeSettingsSubmenu>
      <template v-if="treeSetting.showMetrics">
        <TreeSettingsSubmenu
          v-for="group in metricGroups"
          :icon="group.value === 'permission' ? 'tree-counts' : 'nav-monitor'"
          :key="group.value"
          :title="group.label"
          :group-title="$t('NodeAssetTreeMetric')"
          :aria-label="$t('NodeAssetTreeMetric') + ' ' + group.label"
          :model-value="metricMode"
          :options="group.options"
          @change="setMetricMode"
        />
      </template>
      <PermissionCountMenu
        v-if="permissionColumns"
        :enabled="showRuleCounts"
        :model-value="permissionCounts"
        :options="treeSetting.permissionCountOptions"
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
      <TreeCountMenu
        v-if="treeSetting.showAccountScope || hasAssetCountSetting"
        v-bind="resourceMenu"
        @change="setResourceCounts"
      />
      <TreeSettingsGroup
        v-if="includeAssets && !treeSetting.showDisplayContent"
        v-model:enabled="assetAddressVisible"
        toggle-icon="language-globe"
        :title="$t('NodeAssetTreeShowAssetAddress')"
      />
      <TreeSettingsSubmenu
        v-if="showAssetOrder && !treeSetting.showDisplayContent"
        icon="nav-sliders"
        :title="$t('NodeAssetTreeAssetOrder')"
        :model-value="assetOrder"
        :options="assetOrderOptions"
        @change="handleAssetOrderChange"
      />
      <template v-if="showRootOptions">
        <li class="x-tree-tools__divider" />
        <li class="node-asset-tree__root-options">
          <NodeOptions
            :groups="nodeOptionGroups(actionRoot)"
            :label="getResourceLabel(actionRoot)"
            placement="right-start"
            @command="handleNodeToolCommand($event, actionRoot)"
          >
            <button type="button" class="el-dropdown-menu__item">
              <span class="x-tree-tools__icon"><svg-icon icon-class="nav-sliders" /></span>
              <span>{{ $t('NodeAssetTreeNodeSettings') }}</span>
              <el-icon class="x-tree-tools__arrow"><ArrowRight /></el-icon>
            </button>
          </NodeOptions>
        </li>
      </template>
      <template #panel-search>
        <el-input
          ref="searchInput"
          v-button-tooltip="showSearchPlaceholderTooltip && searchPlaceholder"
          aria-keyshortcuts="T"
          v-model="searchKeyword"
          :aria-label="searchPlaceholder"
          :placeholder="visibleSearchPlaceholder"
          class="node-asset-tree__search-control node-asset-tree__search-input"
          clearable
          @input="handleSearchInput"
          @keydown.enter.prevent="handleSearchEnter"
          @keydown.esc.stop.prevent="toggleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
          <template #suffix>
            <kbd v-if="!searchKeyword" class="x-tree-tools__shortcut" aria-hidden="true">T</kbd>
            <el-dropdown
              v-if="includeAssets && !treeSetting.showDisplayContent"
              v-bind="treeDropdownProps"
              ref="searchSettingsDropdown"
              :hide-on-click="false"
              placement="bottom-end"
              popper-class="x-tree-tools-popper node-asset-tree-search-settings-popper"
              @command="handleSearchSetting"
            >
              <button
                :aria-label="$t('NodeAssetTreeSearchAdvanced')"
                :class="{ 'is-filtered': searchTarget !== 'all' }"
                class="node-asset-tree__search-settings-trigger"
                type="button"
                @click.stop
                @pointerdown.stop
              >
                <el-icon><Operation /></el-icon>
              </button>
              <template #dropdown>
                <el-dropdown-menu v-bind="treeMenuProps" class="x-tree-tools__menu">
                  <li class="x-tree-settings__title">{{ $t('NodeAssetTreeSearchTarget') }}</li>
                  <el-dropdown-item
                    v-for="option in searchTargetOptions"
                    :key="option.value"
                    :class="{ 'is-selected': searchTarget === option.value }"
                    :aria-current="searchTarget === option.value"
                    :command="option.value"
                  >
                    <svg-icon class="x-tree-tools__check" icon-class="tree-check" />
                    <span class="x-tree-tools__icon"><svg-icon :icon-class="option.icon" /></span>
                    <span>{{ option.label }}</span>
                  </el-dropdown-item>
                  <template v-if="searchTarget === 'asset'">
                    <li class="x-tree-tools__divider" />
                    <el-dropdown-item
                      :class="{ 'is-selected': searchIncludeParents }"
                      role="menuitemcheckbox"
                      :aria-checked="searchIncludeParents"
                      command="include-parents"
                    >
                      <svg-icon class="x-tree-tools__check" icon-class="tree-check" />
                      <span class="x-tree-tools__icon"><svg-icon icon-class="nav-network" /></span>
                      <span>{{ $t('NodeAssetTreeSearchIncludeParents') }}</span>
                    </el-dropdown-item>
                  </template>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </template>
        </el-input>
      </template>
    </TreeToolbar>

    <XTree
      :key="treeViewKey"
      ref="tree"
      :setting="xTreeSetting"
      :show-toolbar="false"
      @action-root-change="actionRoot = $event"
      @refresh="refresh"
      @tree-init-finish="handleTreeInitFinish"
      @url-change="$emit('url-change', $event)"
    >
      <template #node-icon="{ data, expanded, leaf }">
        <TreePlatformIcon
          v-if="isAsset(data) && (usesPlatformAssetIcons || data?.meta?.data?.icon_url)"
          :src="getAssetPlatformIcon(data)"
        />
        <Icon
          v-else-if="isAsset(data)"
          :icon="getAssetIcon(data)"
          class="node-asset-tree__asset-icon"
        />
        <TreeFolderIcon v-else :leaf="leaf" :expanded="expanded" />
      </template>
      <template #node-actions="{ data, expanded }">
        <span
          v-if="
            showNodeOptions &&
            data.id !== actionRoot?.id &&
            (expanded || hasNodeOverrides(data)) &&
            !isAsset(data) &&
            !searchState.active
          "
          :class="{ 'is-filtered': hasNodeOverrides(data) }"
          class="node-asset-tree__node-tools"
          @click.stop
          @pointerdown.stop
        >
          <NodeOptions
            :groups="nodeOptionGroups(data)"
            :label="getResourceLabel(data)"
            @command="handleNodeToolCommand($event, data)"
          >
            <button
              :aria-label="$t('NodeAssetTreeNodeSettings')"
              class="node-asset-tree__node-tools-trigger"
              type="button"
            >
              <el-icon><MoreFilled /></el-icon>
            </button>
          </NodeOptions>
        </span>
      </template>
      <template #rMenu="slotProps">
        <slot name="rMenu" v-bind="slotProps" />
      </template>
    </XTree>
  </div>
</template>

<script>
import { useTemplateRef } from 'vue'
import Icon from '@/components/Widgets/Icon'
import TreeFolderIcon from '@/components/Tree/TreeFolderIcon.vue'
import TreePlatformIcon from '@/components/Tree/TreePlatformIcon.vue'
import {
  useTreeCountVisibility,
  useTreeVisibilityPreference
} from '@/components/Tree/countPreference'
import { treeDropdownProps, treeMenuProps } from '@/components/Tree/dropdown'
import NodeOptions from './NodeOptions.vue'
import TreeSettingsSubmenu from '@/components/Tree/TreeSettingsSubmenu.vue'
import TreeSettingsGroup from '@/components/Tree/TreeSettingsGroup.vue'
import TreeCountMenu from '../TreeCountMenu.vue'
import { resourceCountMenu } from '../resourceCounts'
import PermissionCountMenu from '@/components/Tree/PermissionCountMenu.vue'
import { initialPermissionCounts, permissionCountMixin } from '@/components/Tree/permissionCounts'
import TreeToolbar from '@/components/Tree/TreeToolbar.vue'
import { useTreeSearchVisibility } from '@/components/Tree/searchPreference'
import XTree from '@/components/Tree/XTree/index.vue'
import { createXTreeSetting, X_TREE_LOAD_MODES } from '@/components/Tree/XTree/config'
import { combineNodeAssetPagination } from './pagination'
import { loadPlatformIcon } from '@/utils/jms/index'
import {
  isNodeAssetMetricMode,
  NODE_ASSET_METRIC_MODES,
  NODE_ASSET_SEARCH_TARGETS,
  normalizeNodeAssetResponse,
  toNodeAssetResource
} from './provider'
import * as _ from 'lodash-es'

const SETTINGS_CACHE_PREFIX = 'jms.node-asset-tree.settings.'
const assetNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const ASSET_ORDER_VALUES = Object.freeze(['name', 'address'])
const DISPLAY_SEARCH_TARGETS = Object.freeze({ both: 'all', nodes: 'node', assets: 'asset' })
const NODE_DISPLAY_VALUES = Object.keys(DISPLAY_SEARCH_TARGETS)
const ASSET_ICON_MAP = Object.freeze({
  database: 'fa-database',
  device: 'fa-network-wired',
  file: 'fa-server',
  linux: 'fa-brands fa-linux',
  macos: 'fa-brands fa-apple',
  mysql: 'fa-database',
  network: 'fa-network-wired',
  oracle: 'fa-database',
  postgresql: 'fa-database',
  switch: 'fa-network-wired',
  unix: 'fa-terminal',
  windows: 'fa-brands fa-windows'
})

function getAllowedMetricModes(setting = {}) {
  const configured = Array.isArray(setting.metricModes)
    ? setting.metricModes
    : NODE_ASSET_METRIC_MODES
  const allowed = configured.filter((value) => isNodeAssetMetricMode(value))
  return allowed.length ? allowed : [...NODE_ASSET_METRIC_MODES]
}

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
    // Storage may be disabled by the browser. The in-memory settings still work.
  }
}

function responseResults(response) {
  return Array.isArray(response) ? response : response?.results || response?.tree || []
}

function responseWithResults(response, results) {
  return Array.isArray(response) ? results : { ...response, results }
}

/**
 * A reusable node-and-asset tree for permission-oriented pages.
 *
 * Data is supplied exclusively through `dataSource`; this component does not
 * know permission endpoint URLs. A source may implement:
 *
 * - root({ refresh, assetsLimit, signal })
 * - children({ parent, level, includeAssets, assetsLimit, signal }) -> Array or
 *   { results, assets_truncated, assets_limit }
 * - search({ keyword, target, limit, signal })
 * - metrics({ nodes, nodeIds, mode, search, fresh, signal })
 *
 * Every visual asset occurrence gets a composite tree ID. Selection events
 * expose `resourceId` separately so callers never send that composite ID to an
 * API. `selected(resource, context)` and `select(resource, context)` include
 * the active metric, permission scope and search context. Public ref methods
 * include `refresh()`, `collapseAll()`,
 * `reloadVisibleMetrics({ fresh, resetNormal })`, `setMetricMode(mode)`,
 * `invalidateNormalMetrics()`, `setPermissionScope(scope)`, `selectNode(node)`
 * and the tree/snapshot getters.
 * See `provider.js` for the normalized resource contract.
 */
export default {
  name: 'NodeAssetTree',
  mixins: [permissionCountMixin],
  components: {
    Icon,
    NodeOptions,
    PermissionCountMenu,
    TreeCountMenu,
    TreeFolderIcon,
    TreePlatformIcon,
    TreeSettingsSubmenu,
    TreeSettingsGroup,
    TreeToolbar,
    XTree
  },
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
    'metric-change',
    'children-truncated',
    'permission-scope-change',
    'search-state-change',
    'selection-clear',
    'select',
    'selected',
    'tree-init-finish',
    'url-change'
  ],
  setup({ setting }) {
    return {
      innerTree: useTemplateRef('tree'),
      treeDropdownProps,
      treeMenuProps,
      assetAddressVisible: useTreeVisibilityPreference(setting.assetAddressPreferenceKey),
      ...useTreeSearchVisibility(setting),
      ...useTreeCountVisibility(setting)
    }
  },
  data() {
    const cachedSettings = readCachedSettings(this.setting)
    const allowedMetricModes = getAllowedMetricModes(this.setting)
    const configuredDefaultTarget = NODE_ASSET_SEARCH_TARGETS.includes(
      this.setting.defaultSearchTarget
    )
      ? this.setting.defaultSearchTarget
      : 'all'
    const defaultTarget = NODE_ASSET_SEARCH_TARGETS.includes(cachedSettings.searchTarget)
      ? cachedSettings.searchTarget
      : configuredDefaultTarget
    const defaultSearchIncludeParents =
      typeof cachedSettings.searchIncludeParents === 'boolean'
        ? cachedSettings.searchIncludeParents
        : this.setting.defaultSearchIncludeParents !== false
    let defaultPermissionScope =
      cachedSettings.permissionScope === 'direct' || cachedSettings.permissionScope === 'effective'
        ? cachedSettings.permissionScope
        : this.setting.defaultPermissionScope === 'direct'
          ? 'direct'
          : 'effective'
    const permissionScopeMode =
      defaultPermissionScope === 'direct' ? 'permission_direct' : 'permission_effective'
    const configuredDefaultMode = allowedMetricModes.includes(this.setting.defaultMetricMode)
      ? this.setting.defaultMetricMode
      : allowedMetricModes.includes(permissionScopeMode)
        ? permissionScopeMode
        : allowedMetricModes[0]
    const defaultMode = allowedMetricModes.includes(cachedSettings.metricMode)
      ? cachedSettings.metricMode
      : configuredDefaultMode
    const defaultAssetOrder = ASSET_ORDER_VALUES.includes(cachedSettings.assetOrder)
      ? cachedSettings.assetOrder
      : ASSET_ORDER_VALUES.includes(this.setting.defaultAssetOrder)
        ? this.setting.defaultAssetOrder
        : 'name'
    if (defaultMode === 'permission_direct') {
      defaultPermissionScope = 'direct'
    } else if (defaultMode === 'permission_effective') {
      defaultPermissionScope = 'effective'
    }
    return {
      preferredAssetOrder: defaultAssetOrder,
      childTruncations: [],
      displayMode:
        this.setting.showDisplayContent && NODE_DISPLAY_VALUES.includes(cachedSettings.displayMode)
          ? cachedSettings.displayMode
          : 'both',
      metricMode: defaultMode,
      nodeSettings: new Map(),
      permissionScope: defaultPermissionScope,
      ...initialPermissionCounts(this.setting, cachedSettings),
      showRuleCounts:
        this.setting.showPermissionScope === false || cachedSettings.showRuleCounts !== false,
      actionRoot: null,
      searchFocusFrame: null,
      searchIncludeParents: defaultSearchIncludeParents,
      searchKeyword: '',
      searchPlaceholderOverflow: false,
      searchPlaceholderResizeObserver: null,
      searchState: { active: false, truncated: false },
      customSearchTarget: defaultTarget
    }
  },
  computed: {
    structureLoading() {
      return this.$refs.tree?.structureLoading
    },
    treeSetting() {
      return createXTreeSetting({
        showCollapse: true,
        showMetrics: true,
        showPermissionScope: true,
        showAccountScope: false,
        showAssetOrder: true,
        showRefresh: true,
        showSearch: true,
        fillHeight: true,
        height: '100%',
        minHeight: '360px',
        childrenAssetLimit: 100,
        childrenNodeLimit: 100,
        ...this.setting,
        loadMode: this.setting.loadMode || X_TREE_LOAD_MODES.LAZY
      })
    },
    provider() {
      return this.dataSource || this.treeSetting.dataSource || {}
    },
    mutationDataSource() {
      return Object.fromEntries(
        ['create', 'update', 'remove', 'move']
          .filter((operation) => typeof this.provider[operation] === 'function')
          .map((operation) => [operation, this.provider[operation]])
      )
    },
    usesPlatformAssetIcons() {
      return this.treeSetting.assetIconMode === 'platform'
    },
    effectiveMetricMode() {
      return this.permissionColumns?.[0]?.key || this.metricMode
    },
    rootPermissionColumns() {
      if (!this.permissionColumns) return
      // An organization root cannot inherit rules. Show its direct count only once.
      const counts = this.permissionCounts.map((scope) =>
        scope === 'effective' ? 'direct' : scope
      )
      return this.treeSetting.permissionCountOptions
        .filter(({ value }) => counts.includes(value))
        .map((column) =>
          column.value === 'total'
            ? { ...column, help: this.$t('UserTreeAmountTipOrganization') }
            : column
        )
    },
    activeAmountTypes() {
      if (this.treeSetting.countResource === 'none') {
        return []
      }
      return /^(permission|account)_/.test(this.effectiveMetricMode) ? ['node', 'asset'] : ['node']
    },
    assetLoadLimit() {
      return Math.min(Math.max(1, Number(this.treeSetting.childrenAssetLimit) || 100), 1000)
    },
    nodeLoadLimit() {
      return Math.min(Math.max(1, Number(this.treeSetting.childrenNodeLimit) || 100), 100)
    },
    treeStyle() {
      const toCssSize = (value, fallback) => {
        if (typeof value === 'number') {
          return `${value}px`
        }
        return value || fallback
      }
      return {
        '--node-asset-tree-height': toCssSize(this.treeSetting.height, '100%'),
        '--node-asset-tree-min-height': toCssSize(this.treeSetting.minHeight, '360px')
      }
    },
    permissionScopeOptions() {
      return [
        {
          icon: 'tree-shield-inherited',
          label: this.$t('TreeScopeAllPermissions'),
          help: this.$t('NodeAssetTreePermissionScopeEffective'),
          value: 'effective'
        },
        {
          icon: 'nav-shield',
          label: this.$t('TreeScopeDirect'),
          help: this.$t('NodeAssetTreePermissionScopeDirect'),
          value: 'direct'
        }
      ]
    },
    accountScope() {
      if (this.treeSetting.showAccountScope) return this.metricMode === 'account_direct' ? '1' : '0'
    },
    selectedResourceScope() {
      return this.$refs.tree?.selectedResourceScope
    },
    dualResourceCounts() {
      return (
        this.treeSetting.showAccountScope &&
        this.countsVisible &&
        this.bothCounts &&
        this.displayMode !== 'assets'
      )
    },
    resourceMenu() {
      return resourceCountMenu(this, this.accountScope)
    },
    assetOrder() {
      // Keep the saved preference when addresses are temporarily hidden.
      return this.assetAddressVisible ? this.preferredAssetOrder : 'name'
    },
    assetOrderOptions() {
      const options = [
        {
          icon: 'tree-name',
          label: this.$t('NodeAssetTreeAssetOrderName'),
          value: 'name'
        }
      ]
      if (this.assetAddressVisible) {
        options.push({
          icon: 'language-globe',
          label: this.$t('NodeAssetTreeAssetOrderAddress'),
          value: 'address'
        })
      }
      return options
    },
    nodeDisplayOptions() {
      return [
        {
          icon: 'nav-folder',
          label: this.$t('NodeAssetTreeDisplayNodes'),
          value: 'nodes'
        },
        {
          icon: 'nav-monitor',
          label: this.$t('NodeAssetTreeDisplayAssets'),
          value: 'assets'
        },
        {
          icon: 'nav-grid',
          label: this.$t('NodeAssetTreeDisplayBoth'),
          value: 'both'
        }
      ]
    },
    metricGroups() {
      const available = new Set(getAllowedMetricModes(this.treeSetting))
      return [
        {
          label: this.$t('NodeAssetTreeMetricAsset'),
          options: [
            {
              icon: 'tree-nodes',
              label: this.$t('AssetScopeWithDescendants'),
              help: this.$t('NodeAssetTreeMetricAssetAll'),
              value: 'asset_all'
            },
            {
              icon: 'nav-folder',
              label: this.$t('NodeAssetTreeMetricAssetDirect'),
              value: 'asset_direct'
            }
          ],
          value: 'asset'
        },
        {
          label: this.$t('NodeAssetTreeMetricPermission'),
          options: this.permissionScopeOptions.map((option) => ({
            ...option,
            value: `permission_${option.value}`
          })),
          value: 'permission'
        }
      ]
        .map((group) => ({
          ...group,
          options: group.options.filter((option) => available.has(option.value))
        }))
        .filter((group) => group.options.length)
    },
    showNodeOptions() {
      return !this.treeSetting.showDisplayContent && this.treeSetting.showNodeActions !== false
    },
    treeViewKey() {
      // A different hierarchy or server-side sort must start with fresh page cursors.
      return this.treeSetting.showDisplayContent
        ? `${this.displayMode}:${this.assetOrder}`
        : 'default'
    },
    showRootOptions() {
      return this.actionRoot && this.showNodeOptions && !this.searchState.active
    },
    includeAssets() {
      return this.treeSetting.showAssets !== false && this.displayMode !== 'nodes'
    },
    showAssetOrder() {
      return this.treeSetting.showAssetOrder && this.displayMode !== 'nodes'
    },
    hasAssetCountSetting() {
      if (!this.showCountToggle || this.treeSetting.showPermissionScope) return false
      return this.treeSetting.countResource === 'asset'
    },
    hasToolsMenu() {
      return (
        !!this.innerTree?.nodeActionSettings ||
        this.showRootOptions ||
        this.treeSetting.showMetrics ||
        this.treeSetting.showPermissionScope ||
        this.treeSetting.showAccountScope ||
        this.hasAssetCountSetting ||
        this.treeSetting.showDisplayContent ||
        this.includeAssets ||
        this.showAssetOrder
      )
    },
    hasHeaderActions() {
      return this.treeSetting.showSearch || this.hasToolsMenu
    },
    searchTarget() {
      if (!this.includeAssets) return 'node'
      return this.treeSetting.showDisplayContent
        ? DISPLAY_SEARCH_TARGETS[this.displayMode]
        : this.customSearchTarget
    },
    searchPlaceholder() {
      const keyMap = {
        all: 'NodeAssetTreeSearchAllPlaceholder',
        asset: 'NodeAssetTreeSearchAssetPlaceholder',
        node: 'NodeAssetTreeSearchNodePlaceholder'
      }
      return this.$t(keyMap[this.searchTarget] || keyMap.all)
    },
    searchTargetOptions() {
      return [
        { icon: 'nav-grid', label: this.$t('NodeAssetTreeSearchAll'), value: 'all' },
        { icon: 'nav-folder', label: this.$t('NodeAssetTreeSearchNodes'), value: 'node' },
        { icon: 'nav-monitor', label: this.$t('NodeAssetTreeSearchAssets'), value: 'asset' }
      ]
    },
    visibleSearchPlaceholder() {
      if (!this.searchPlaceholderOverflow) return this.searchPlaceholder
      return this.searchTargetOptions.find((option) => option.value === this.searchTarget).label
    },
    showSearchPlaceholderTooltip() {
      return !this.searchKeyword && this.searchPlaceholderOverflow
    },
    currentSearchContext() {
      return {
        includeParents:
          this.searchTarget !== 'asset' ||
          (!this.treeSetting.showDisplayContent && this.searchIncludeParents),
        limit: this.treeSetting.searchLimit,
        target: this.searchTarget
      }
    },
    xTreeSetting() {
      const initialData = Array.isArray(this.treeSetting.initialData)
        ? responseResults(normalizeNodeAssetResponse(this.treeSetting.initialData))
        : null
      return {
        ...this.treeSetting,
        listTreeScope: this.dualResourceCounts ? 'all' : this.listTreeScope,
        accountScope: this.accountScope,
        dualResourceCounts: this.dualResourceCounts,
        amountColumns: this.permissionColumns,
        getAmountColumns: this.permissionColumns ? this.getPermissionColumns : undefined,
        activeAmountKey: `permission_${this.currentPermissionScope}`,
        listTreeDisplay: this.displayMode === 'both' ? 'all' : this.displayMode,
        listTreeOrder: this.assetOrder,
        normalizeListTree: normalizeNodeAssetResponse,
        amountPredicate: this.shouldHandleAmount,
        amountTypes: this.activeAmountTypes,
        amountsEnabled: this.treeSetting.showPermissionScope
          ? this.showRuleCounts
          : this.countsVisible,
        countUrl: this.treeSetting.countResource === 'none' ? '' : this.treeSetting.countUrl,
        callback: {
          ...this.treeSetting.callback,
          onSearchStateChange: this.handleSearchStateChange,
          onSelected: this.handleSelected
        },
        // NodeAssetTree owns structure, search and metric normalization. XTree
        // only receives mutations so editable domain trees can reuse its
        // create, rename, delete and move behavior without loading twice.
        dataSource: this.mutationDataSource,
        getAmountKey: (node) => {
          const resource = toNodeAssetResource(node)
          return `${resource.type}:${resource.resourceId}`
        },
        getAmountResultKey: (item) => {
          const id = item?.id ?? item?.node_id ?? item?.resource_id
          return `${item?.type || 'node'}:${id}`
        },
        getNodeLabelParts: this.getResourceLabelParts,
        getChildrenViewOptions: this.getNodeViewOptions,
        getNodeKey: (node) => node?.meta?.data?.tree_id ?? node?.id,
        getNodeAmountTitle: this.treeSetting.getNodeAmountTitle || this.getMetricAmountTitle,
        initialData,
        lazyLoad: true,
        loadChildren: this.loadChildren,
        loadNodeAmounts:
          this.treeSetting.countResource !== 'none' && typeof this.provider.metrics === 'function'
            ? this.loadMetrics
            : undefined,
        loadRoot: this.loadRoot,
        readOnly: this.treeSetting.readOnly !== false,
        search: this.search,
        showAssetScope: false,
        showAssets: this.includeAssets,
        showSearch: false,
        virtualThreshold: this.treeSetting.virtualThreshold || 800,
        // Element Plus' virtual tree has no lazy-load hook. Search results can
        // contain a real branch whose children were intentionally omitted, so
        // keep the regular lazy tree here and let its arrow fetch those direct
        // children on demand. Search results are capped by the provider.
        virtualizeSearch: false
      }
    }
  },
  created() {
    this.debouncedSearch = _.debounce(this.searchNow, 250)
  },
  mounted() {
    if (this.searchVisible) this.observeSearchPlaceholder()
  },
  watch: {
    assetOrder() {
      if (this.treeSetting.showDisplayContent) return this.restartTreeView('sort')
      return this.applyLoadedNodeSettings()
    },
    showRuleCounts: 'persistSettings',
    searchPlaceholder() {
      this.$nextTick(this.updateSearchPlaceholderOverflow)
    }
  },
  beforeUnmount() {
    this.debouncedSearch?.cancel()
    this.searchPlaceholderResizeObserver?.disconnect()
    window.cancelAnimationFrame(this.searchFocusFrame)
  },
  methods: {
    withMetricValues(response, mode) {
      const addMetric = (raw) => {
        const value =
          raw?.metrics?.[mode] ??
          raw?.[mode] ??
          raw?.amount ??
          raw?.meta?.data?.metrics?.[mode] ??
          (mode === 'asset_all' ? raw?.assets_amount : null)
        const amount = value === null || value === undefined ? null : Number(value)
        return {
          ...raw,
          assets_amount: Number.isFinite(amount) ? amount : null,
          children: (raw.children || []).map(addMetric)
        }
      }
      return responseWithResults(response, responseResults(response).map(addMetric))
    },
    async loadRoot(payload) {
      if (typeof this.provider.root !== 'function') {
        return []
      }
      this.childTruncations = []
      const response = await this.provider.root({
        ...payload,
        assetsOnly: this.displayMode === 'assets',
        assetOrder: this.assetOrder,
        assetsLimit: this.assetLoadLimit,
        nodeLimit: this.nodeLoadLimit
      })
      const normalized = normalizeNodeAssetResponse(
        this.withMetricValues(
          combineNodeAssetPagination(response, {
            includeAssets: this.includeAssets
          }),
          this.metricMode
        )
      )
      this.updateChildTruncation(this.findResponseRootNode(normalized), normalized, {
        identity: '__root__',
        name: this.treeSetting.rootName || this.$t('NodeTree'),
        scope: 'root'
      })
      return normalized
    },
    async loadChildren({ level, next, parent, signal }) {
      if (typeof this.provider.children !== 'function') {
        return []
      }
      const includeAssets =
        this.includeAssets && !(this.searchState.active && this.searchState.target === 'node')
      const response = await this.provider.children({
        assetOrder: this.getNodeSetting(parent, 'assetOrder', this.assetOrder),
        assetsOnly: this.displayMode === 'assets',
        assetsLimit: this.assetLoadLimit,
        includeAssets,
        level,
        next,
        nodeLimit: this.nodeLoadLimit,
        parent: toNodeAssetResource(parent),
        signal
      })
      const paginated = combineNodeAssetPagination(response, { includeAssets })
      this.updateChildTruncation(parent, paginated)
      return normalizeNodeAssetResponse(this.withMetricValues(paginated, this.effectiveMetricMode))
    },
    async search(payload) {
      if (typeof this.provider.search !== 'function') {
        return []
      }
      const response = await this.provider.search(payload)
      const normalized = normalizeNodeAssetResponse(
        this.withMetricValues(response, this.metricMode)
      )
      if (this.treeSetting.showDisplayContent && payload.target !== 'node') {
        return responseWithResults(
          normalized,
          this.sortNodeChildren(responseResults(normalized), this.assetOrder)
        )
      }
      return normalized
    },
    getPermissionColumns(node) {
      if (!this.permissionColumns) return
      if (this.isAsset(node)) return this.leafPermissionColumns
      // A search result can start below the root. Only organization roots have numeric keys.
      const key = node?.meta?.data?.tree_key
      return /^\d+$/.test(key) ? this.rootPermissionColumns : this.permissionColumns
    },
    async loadMetrics(nodeIds, { fresh, nodes, signal, filters }) {
      if (typeof this.provider.metrics !== 'function') {
        return { results: [] }
      }
      const response = await this.provider.metrics({
        fresh,
        mode: this.effectiveMetricMode,
        includeDirect: this.dualResourceCounts,
        metrics: this.permissionMetricKeys(nodes),
        filters,
        nodeIds,
        nodes: nodes.map(toNodeAssetResource),
        search: this.searchState.active
          ? {
              keyword: this.searchState.keyword,
              target: this.searchState.target
            }
          : null,
        signal
      })
      const results = responseResults(response).map((item) => ({
        ...item,
        assets_amount: Number(
          item.assets_amount ??
            item.amount ??
            item.count ??
            item.value ??
            item.metrics?.[this.effectiveMetricMode] ??
            item[this.effectiveMetricMode]
        ),
        id: item.id ?? item.node_id ?? item.resource_id
      }))
      return responseWithResults(response, results)
    },
    findResponseRootNode(response) {
      return responseResults(response).find((item) => {
        const parentKey = item?.pId ?? item?.parent_key ?? item?.meta?.data?.parent_key
        return item?.meta?.type === 'node' && !parentKey
      })
    },
    updateChildTruncation(parent, response, options = {}) {
      if (Array.isArray(response)) {
        return
      }
      const resource = parent ? toNodeAssetResource(parent) : null
      const identity = resource?.treeId || resource?.resourceId || options.identity
      if (!identity) {
        return
      }
      this.childTruncations = this.childTruncations.filter((item) => item.identity !== identity)
      if (response?.asset_pagination || !response?.assets_truncated) {
        return
      }
      const truncation = {
        identity,
        limit: Number(response.assets_limit) || Number(this.treeSetting.childrenAssetLimit) || 1000,
        name: parent?.name || resource?.treeKey || options.name || '',
        resource,
        scope: options.scope || 'children'
      }
      this.childTruncations = [...this.childTruncations, truncation]
      this.$emit('children-truncated', truncation)
      this.treeSetting.callback?.onChildrenTruncated?.(truncation)
    },
    handleSearchInput(value) {
      if (!value.trim()) return this.handleSearchEnter()
      this.debouncedSearch()
    },
    handleSearchEnter() {
      this.debouncedSearch.cancel()
      return this.searchNow()
    },
    handleSearchSetting(value) {
      if (value === 'include-parents') {
        this.searchIncludeParents = !this.searchIncludeParents
      } else if (NODE_ASSET_SEARCH_TARGETS.includes(value) && value !== this.searchTarget) {
        this.customSearchTarget = value
      } else {
        return
      }
      this.handleSearchOptionChange()
    },
    handleSearchOptionChange() {
      this.persistSettings()
      if (this.searchKeyword.trim()) {
        this.debouncedSearch.cancel()
        this.searchNow()
      }
    },
    async searchNow() {
      const keyword = this.searchKeyword.trim()
      await this.$refs.tree?.searchTree(keyword, this.currentSearchContext)
    },
    toggleSearch() {
      this.toggleSearchVisibility()
      if (!this.searchVisible) {
        this.searchPlaceholderResizeObserver?.disconnect()
        this.searchPlaceholderResizeObserver = null
        this.searchPlaceholderOverflow = false
        this.$refs.searchSettingsDropdown?.handleClose()
        this.searchKeyword = ''
        this.debouncedSearch.cancel()
        this.searchNow()
      }
    },
    focusSearchInput() {
      this.$nextTick(() => {
        window.cancelAnimationFrame(this.searchFocusFrame)
        this.searchFocusFrame = window.requestAnimationFrame(() => {
          this.searchFocusFrame = null
          this.$refs.searchInput?.focus?.()
          this.observeSearchPlaceholder()
        })
      })
    },
    observeSearchPlaceholder() {
      this.searchPlaceholderResizeObserver?.disconnect()
      const input = this.$refs.searchInput?.input
      if (!input) {
        return
      }
      if (typeof ResizeObserver !== 'undefined') {
        this.searchPlaceholderResizeObserver = new ResizeObserver(
          this.updateSearchPlaceholderOverflow
        )
        this.searchPlaceholderResizeObserver.observe(input)
      }
      this.updateSearchPlaceholderOverflow()
    },
    updateSearchPlaceholderOverflow() {
      const input = this.$refs.searchInput?.input
      if (!input || typeof window === 'undefined') {
        this.searchPlaceholderOverflow = false
        return
      }
      const style = window.getComputedStyle(input)
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')
      if (!context) {
        this.searchPlaceholderOverflow = false
        return
      }
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const horizontalPadding =
        (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0)
      const availableWidth = Math.max(0, input.clientWidth - horizontalPadding)
      this.searchPlaceholderOverflow =
        context.measureText(this.searchPlaceholder).width > availableWidth + 1
    },
    handleSearchStateChange(state) {
      if (state.error) {
        this.searchState = { ...this.searchState, error: state.error }
        this.$emit('search-state-change', state)
        this.treeSetting.callback?.onSearchStateChange?.(state)
        return
      }
      this.searchState = state
      this.$emit('search-state-change', state)
      this.treeSetting.callback?.onSearchStateChange?.(state)
    },
    handleTreeInitFinish(tree) {
      this.$emit('tree-init-finish', tree)
    },
    handleSelected(event, data, { amountKey, assetScope, refresh } = {}) {
      const resource = toNodeAssetResource(data)
      this.selectPermissionCount(event, data, amountKey)
      const scope = this.dualResourceCounts ? (assetScope ?? '0') : this.accountScope
      const context = {
        metricMode:
          scope == null
            ? this.effectiveMetricMode
            : scope === '1'
              ? 'account_direct'
              : 'account_all',
        ...(scope != null && { assetScope: scope }),
        ...(refresh && { refresh }),
        permissionAll: this.currentPermissionScope === 'direct' ? '0' : '1',
        permissionScope: this.currentPermissionScope,
        search: this.searchState.active ? { ...this.searchState } : null
      }
      this.treeSetting.callback?.onSelected?.(event, data, context)
      this.$emit('select', resource, context)
      this.$emit('selected', resource, context)
    },
    setResourceCounts(values) {
      this.countsVisible = values.length > 0
      if (!this.treeSetting.showAccountScope) return
      this.bothCounts = values.length > 1
      if (!values.length) return
      const mode = values.includes('0') ? 'account_all' : 'account_direct'
      if (this.metricMode !== mode) this.setMetricMode(mode)
      else this.notifyMetricModeChange(mode)
    },
    setMetricMode(value) {
      if (!getAllowedMetricModes(this.treeSetting).includes(value)) {
        return
      }
      const previousMode = this.metricMode
      const previousScope = this.permissionScope
      this.metricMode = value
      if (value === 'permission_direct') {
        this.permissionScope = 'direct'
      } else if (value === 'permission_effective') {
        this.permissionScope = 'effective'
      }
      this.persistSettings()
      if (previousMode !== value) {
        if (!this.treeSetting.showAccountScope) {
          this.reloadVisibleMetrics({ allLoaded: true, fresh: false, resetNormal: true })
        }
        this.notifyMetricModeChange(value)
      }
      if (previousScope !== this.permissionScope) {
        this.notifyPermissionScopeChange(this.permissionScope)
      }
    },
    notifyMetricModeChange(value) {
      const context = {
        permissionAll: this.permissionScope === 'direct' ? '0' : '1',
        permissionScope: this.permissionScope
      }
      this.treeSetting.callback?.onMetricModeChange?.(value, context)
      this.$emit('metric-change', value, context)
      if (value.startsWith('account_')) {
        const current = this.getSelectedNodes()[0] || null
        const scope = value === 'account_direct' ? '1' : '0'
        this.treeSetting.callback?.onAssetScopeChange?.(scope, current)
        if (current) {
          this.$refs.tree.selectNode(current, scope)
          this.handleSelected(null, current, { assetScope: scope })
        }
      }
    },
    setPermissionScope(value) {
      if (this.permissionColumns) {
        if (this.treeSetting.permissionCountOptions.some((option) => option.value === value)) {
          this.setPermissionCounts([value])
        }
        return
      }
      if (value !== 'direct' && value !== 'effective') {
        return
      }
      if (value === this.permissionScope) {
        return
      }
      this.permissionScope = value
      const previousMode = this.metricMode
      if (this.metricMode.startsWith('permission_')) {
        this.metricMode = value === 'direct' ? 'permission_direct' : 'permission_effective'
      }
      this.persistSettings()
      if (previousMode !== this.metricMode) {
        this.reloadVisibleMetrics({ allLoaded: true, fresh: false, resetNormal: true })
        this.notifyMetricModeChange(this.metricMode)
      }
      this.notifyPermissionScopeChange(value)
    },
    notifyPermissionScopeChange(value) {
      const current = this.getSelectedNodes()[0] || null
      this.treeSetting.callback?.onPermissionScopeChange?.(value, current)
      this.$emit('permission-scope-change', value, current)
      if (current) {
        this.handleSelected(null, current)
      }
    },
    persistSettings() {
      writeCachedSettings(this.treeSetting, {
        assetOrder: this.preferredAssetOrder,
        metricMode: this.metricMode,
        permissionScope: this.permissionScope,
        ...(this.treeSetting.showPermissionScope && { showRuleCounts: this.showRuleCounts }),
        ...(this.permissionColumns && { permissionCounts: this.permissionCounts }),
        ...(this.treeSetting.showDisplayContent
          ? { displayMode: this.displayMode }
          : { searchIncludeParents: this.searchIncludeParents, searchTarget: this.searchTarget })
      })
    },
    handleDisplayModeChange(value) {
      if (!NODE_DISPLAY_VALUES.includes(value) || value === this.displayMode) return
      this.displayMode = value
      this.persistSettings()
      return this.restartTreeView('display')
    },
    async restartTreeView(reason) {
      this.debouncedSearch.cancel()
      // A search-only match may still filter the list after XTree has restored
      // the normal branches and dropped the corresponding selection.
      const previous = this.$refs.tree?.clearSelection()
      this.treeSetting.callback?.onSelectionClear?.(previous, { reason })
      this.$emit('selection-clear', previous, { reason })
      this.actionRoot = null
      this.searchState = { active: false, truncated: false }
      await this.$nextTick()
      if (this.searchKeyword.trim()) await this.searchNow()
    },
    handleAssetOrderChange(value) {
      if (
        value === this.assetOrder ||
        !this.assetOrderOptions.some((item) => item.value === value)
      ) {
        return
      }
      this.preferredAssetOrder = value
      this.persistSettings()
    },
    nodeOptionGroups(node) {
      return [
        {
          title: this.$t('NodeAssetTreeDisplayContent'),
          field: 'display',
          value: this.getNodeSetting(node, 'display', 'both'),
          options: this.nodeDisplayOptions
        },
        {
          title: this.$t('NodeAssetTreeAssetOrder'),
          field: 'assetOrder',
          value: this.getNodeSetting(node, 'assetOrder', this.assetOrder),
          options: this.assetOrderOptions
        }
      ]
    },
    hasNodeOverrides(node) {
      return (
        this.getNodeSetting(node, 'display', 'both') !== 'both' ||
        this.getNodeSetting(node, 'assetOrder', this.assetOrder) !== this.assetOrder
      )
    },
    getNodeSetting(node, field, fallback) {
      if (field === 'assetOrder' && !this.assetAddressVisible) return 'name'
      const value = this.nodeSettings.get(String(node?.id ?? ''))?.[field]
      return value === undefined ? fallback : value
    },
    setNodeSetting(node, field, value) {
      const key = String(node?.id ?? '')
      if (!key) {
        return
      }
      const settings = {
        ...(this.nodeSettings.get(key) || {}),
        [field]: value
      }
      const next = new Map(this.nodeSettings)
      next.set(key, settings)
      this.nodeSettings = next
    },
    async handleNodeToolCommand(command, node) {
      const { field, value } = command || {}
      if (
        !['display', 'assetOrder'].includes(field) ||
        (field === 'display' && !NODE_DISPLAY_VALUES.includes(value)) ||
        (field === 'assetOrder' && !ASSET_ORDER_VALUES.includes(value))
      ) {
        return
      }
      this.setNodeSetting(node, field, value)
      await this.applyNodeSettings(node)
    },
    sortNodeChildren(children, order) {
      const nodes = []
      const assets = []
      children.forEach((child) => {
        if (this.isAsset(child)) {
          assets.push(child)
        } else {
          nodes.push(child)
        }
      })
      const secondary = order === 'address' ? 'name' : 'address'
      const valueOf = (item, field) => String(item?.[field] ?? item?.meta?.data?.[field] ?? '')
      assets.sort((left, right) => {
        const primaryResult = assetNameCollator.compare(valueOf(left, order), valueOf(right, order))
        if (primaryResult) {
          return primaryResult
        }
        return assetNameCollator.compare(valueOf(left, secondary), valueOf(right, secondary))
      })
      return [...nodes, ...assets]
    },
    getNodeViewOptions(node) {
      const display = this.getNodeSetting(node, 'display', 'both')
      const assetOrder = this.getNodeSetting(node, 'assetOrder', this.assetOrder)
      return {
        filter: (child) => {
          if (display === 'nodes') {
            return !this.isAsset(child)
          }
          if (display === 'assets') {
            return this.isAsset(child)
          }
          return true
        },
        sort: (children) => this.sortNodeChildren(children, assetOrder)
      }
    },
    applyNodeSettings(node, options = {}) {
      return this.$refs.tree?.setNodeChildrenView?.(node, {
        ...this.getNodeViewOptions(node),
        ...options
      })
    },
    async applyLoadedNodeSettings() {
      const parents = this.$refs.tree?.getNodeChildrenViewParents?.() || []
      for (const parent of parents) {
        await this.applyNodeSettings(parent, { defer: true })
      }
      await this.$refs.tree?.finalizeNodeChildrenViews?.()
    },
    isAsset(data) {
      return data?.meta?.type === 'asset'
    },
    getResourceLabel(data) {
      return this.getResourceLabelParts(data).join('')
    },
    getResourceLabelParts(data) {
      if (!this.isAsset(data)) {
        return [data?.name || data?.meta?.data?.value || '']
      }
      const name = data?.meta?.data?.name || data?.name || ''
      if (!this.assetAddressVisible) return [name || this.$t('Asset')]
      const address = data?.address || data?.meta?.data?.address || ''
      if (!name || !address) return [name || address]
      // The same asset can appear under parents with different sort orders.
      const order = this.nodeSettings.get(data.pId)?.assetOrder ?? this.assetOrder
      return order === 'address' ? [address, ` · ${name}`] : [name, ` · ${address}`]
    },
    shouldHandleAmount(data) {
      return this.activeAmountTypes.includes(data?.meta?.type)
    },
    getAssetIcon(data) {
      if (typeof this.treeSetting.getAssetIcon === 'function') {
        return this.treeSetting.getAssetIcon(data)
      }
      const skin = String(
        data?.iconSkin || data?.meta?.data?.icon_skin || data?.meta?.data?.platform_type || 'file'
      ).toLowerCase()
      return ASSET_ICON_MAP[skin] || 'fa-server'
    },
    getAssetPlatformIcon(data) {
      const asset = data?.meta?.data || {}
      if (asset.icon_url) return asset.icon_url
      const platform = asset.platform || data?.platform || {}
      const platformName = asset.platform_name || platform.name || data?.platform_name || ''
      const platformType =
        asset.platform_type ||
        platform.type?.value ||
        platform.type ||
        data?.platform_type ||
        data?.iconSkin ||
        'other'
      return loadPlatformIcon(platformName, String(platformType).toLowerCase())
    },
    getMetricAmountTitle(node) {
      if (this.effectiveMetricMode.startsWith('account_')) {
        const help = this.treeSetting.countHelp
        if (this.isAsset(node)) {
          return help?.asset || this.$t('AssetTreeAmountTipAccount')
        }
        return this.effectiveMetricMode === 'account_direct'
          ? help?.direct || this.$t('NodeTreeAmountTipAccountDirect')
          : help?.all || this.$t('NodeTreeAmountTipAccountAll')
      }
      if (this.effectiveMetricMode === 'permission_direct') {
        return this.$t(
          this.isAsset(node)
            ? 'NodeAssetTreeAmountTipPermissionAssetDirect'
            : 'NodeAssetTreeAmountTipPermissionNodeDirect'
        )
      }
      if (this.effectiveMetricMode === 'permission_effective') {
        return this.$t(
          this.isAsset(node)
            ? 'NodeAssetTreeAmountTipPermissionAssetEffective'
            : 'NodeAssetTreeAmountTipPermissionNodeEffective'
        )
      }
      if (this.effectiveMetricMode === 'search_assets') {
        return this.$t('NodeAssetTreeAmountTipSearchAssets')
      }
      if (this.effectiveMetricMode === 'asset_direct') {
        return this.$t('NodeAssetTreeAmountTipAssetDirect')
      }
      return this.effectiveMetricMode === 'asset_all'
        ? this.$t('NodeAssetTreeAmountTipAssetAll')
        : ''
    },
    async refresh() {
      this.childTruncations = []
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
    refreshAssetRelationAmounts(nodeIds) {
      return this.$refs.tree?.refreshAssetRelationAmounts?.(nodeIds)
    },
    getSelectedNodes() {
      return this.$refs.tree?.getSelectedNodes?.() || []
    },
    getNodes() {
      return this.$refs.tree?.getNodes?.() || []
    },
    getAllNodes() {
      return this.$refs.tree?.getAllNodes?.() || []
    },
    getNodePath(id) {
      return this.$refs.tree?.getNodePath(id) || []
    },
    getTreeSnapshot() {
      const snapshot = this.$refs.tree?.getTreeSnapshot?.()
      return {
        ...snapshot,
        effectiveMetricMode: this.effectiveMetricMode,
        metricMode:
          this.dualResourceCounts && snapshot?.assetScope === '1'
            ? 'account_direct'
            : this.metricMode,
        permissionScope: this.currentPermissionScope,
        search: { ...this.searchState }
      }
    },
    loadNodePath(key, isCurrent) {
      // XTree uses the provider's prefixed tree keys, not resource UUIDs.
      const parts = key.split(':')
      const path = parts.map((_, i) => 'node:' + parts.slice(0, i + 1).join(':'))
      return this.$refs.tree?.loadNodePath(path, isCurrent)
    },
    expandToNode(id, options) {
      return this.$refs.tree?.expandToNode(id, options)
    },
    restoreAssetScope(scope) {
      if (this.treeSetting.showAccountScope && !this.dualResourceCounts) {
        this.metricMode = scope === '1' ? 'account_direct' : 'account_all'
      }
    },
    clearSelection() {
      return this.$refs.tree?.clearSelection()
    },
    selectNode(node, scope) {
      return this.$refs.tree?.selectNode?.(node, scope)
    },
    hideRMenu() {
      return this.$refs.tree?.hideRMenu?.()
    }
  }
}
</script>

<style lang="scss" scoped>
@use '../XTree/toolbar' as treeToolbar;

.node-asset-tree {
  display: flex;
  flex-direction: column;
  height: var(--node-asset-tree-height, 100%);
  min-height: var(--node-asset-tree-min-height, 360px);
}

.node-asset-tree__search-control {
  @include treeToolbar.search-control;

  width: 100%;
}

.node-asset-tree__search-input :deep(.el-input__suffix-inner) {
  min-width: 0;
  gap: 4px;
}

.node-asset-tree__search-settings-trigger,
.node-asset-tree__node-tools-trigger {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  color: var(--el-text-color-secondary);
  background: transparent;
  cursor: pointer;

  .el-icon {
    font-size: 14px;
  }

  &:hover {
    color: var(--el-text-color-primary);
    background: var(--el-fill-color-light);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }

  &[aria-expanded='true'],
  &.is-filtered {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }
}

.node-asset-tree__asset-icon {
  flex: none;
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  color: var(--el-text-color-secondary);
  font-size: var(--x-tree-icon-size, 14px);
  text-align: center;
}

.node-asset-tree__node-tools {
  display: none;
  flex: none;
  align-items: center;
  margin-left: var(--tree-row-action-gap);
  width: 22px;
  height: 100%;

  &.is-filtered .node-asset-tree__node-tools-trigger {
    color: var(--el-color-primary);
  }
}

.node-asset-tree :deep(.el-tree-node__content.is-keyboard-hover) .node-asset-tree__node-tools,
.node-asset-tree
  :deep(.x-tree__viewport:not(.is-keyboard) .el-tree-node__content:hover)
  .node-asset-tree__node-tools,
.node-asset-tree__node-tools:is(.is-filtered, :focus-within, :has([aria-expanded='true'])) {
  display: inline-flex;
}

@media (hover: none) {
  .node-asset-tree__node-tools {
    display: inline-flex;
  }
}

.node-asset-tree__root-options {
  list-style: none;

  :deep(.el-dropdown) {
    width: 100%;
  }

  button {
    border: 0;
    background: transparent;
  }
}

.node-asset-tree :deep(.el-tree-node.is-expanded > .el-tree-node__children) {
  overflow: visible !important;
}

.node-asset-tree :deep(.x-tree) {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.node-asset-tree.is-search-visible :deep(.x-tree__body) {
  border-top: 0;
}
</style>
