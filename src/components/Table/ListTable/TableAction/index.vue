<template>
  <div class="table-action" :class="{ 'table-action--pointer': pointerInteraction }">
    <div
      ref="toolbar"
      :class="[
        device,
        {
          'has-left-actions': iHasLeftActions,
          'is-compact': toolbarMode === 'narrow',
          'compact-tools': compactTools,
          'has-search-row': toolbarMode === 'stacked' && hasSearch,
          'single-search-row': toolbarMode === 'inline' || toolbarMode === 'pinned',
          'pinned-search': toolbarMode === 'pinned'
        }
      ]"
      class="table-header table-action__toolbar"
    >
      <slot name="header">
        <LeftSide
          v-bind="$attrs"
          v-if="hasLeftActions"
          :key="leftSideRenderKey"
          :compact-actions="compactActions"
          :on-create="onCreate"
          :selected-rows="selectedRows"
          :table-url="tableUrl"
          class="left-side"
          @init-actions-done="handleActionsDone"
        />

        <div
          ref="search"
          :class="[
            searchClass,
            {
              'has-extra-filters':
                hasDatePicker || $slots['search-before'] || $slots['search-after']
            }
          ]"
          class="search"
        >
          <slot name="search-before" />
          <div
            v-if="hasSearch || hasFilterMenu"
            ref="searchGroup"
            :class="hasSearch ? 'right-side-item action-search search-primary' : 'search-filter'"
            :style="hasSearch ? searchSize.style : undefined"
          >
            <AutoDataSearch
              v-bind="iSearchTableConfig"
              v-if="hasSearch"
              ref="autoDataSearch"
              :local-data="localData"
              :node-field="nodeField"
              :get-table-metadata="getTableMetadata"
              @focusin="filterMenuVisible = false"
              @fields-change="handleSearchFields"
              @commit="rememberSearch"
              @edit="setEditingGroup"
              @conditions-change="handleTagConditionsChange"
              @ready="handleSearchReady"
              @tag-search="handleTagSearch"
            />
            <button
              v-if="hasSearch && searchSize.max > searchSize.min"
              type="button"
              class="search-resize"
              :class="{
                'at-left': searchSize.left,
                'can-grow': searchSize.width < searchSize.max
              }"
              :aria-label="$t('ListSearchTips.ResizeField')"
              :aria-description="`${searchSize.width} / ${searchSize.max} px`"
              :aria-pressed="searchSize.width === searchSize.max"
              aria-keyshortcuts="ArrowLeft ArrowRight Home End"
              @pointerdown="searchSize.start"
              @pointermove="searchSize.move"
              @pointerup="searchSize.stop"
              @pointercancel="searchSize.stop"
              @lostpointercapture="searchSize.stop"
              @dblclick.prevent="searchSize.toggleWidth"
              @click="!$event.detail && searchSize.toggleWidth()"
              @keydown="searchSize.nudge"
            />
            <el-popover
              v-if="hasFilterMenu"
              v-model:visible="filterMenuVisible"
              @show="$refs.filterMenu?.focusOnOpen()"
              :reference-el="
                filterInOverflow ? $refs.toolbar : filterOpensRight ? null : $refs.searchGroup
              "
              :popper-options="filterPopperOptions"
              :show-arrow="false"
              :hide-after="0"
              :fallback-placements="
                filterOpensRight ? ['bottom-end', 'top-start', 'top-end'] : ['top-end']
              "
              :placement="filterOpensRight ? 'bottom-start' : 'bottom-end'"
              :popper-class="[
                'list-filter-popper',
                { 'has-label-tab': hasLabelSearch && hasQuickFilter }
              ]"
              trigger="click"
              :trigger-keys="[]"
              persistent
            >
              <template #reference>
                <el-button
                  v-show="!filterInOverflow"
                  ref="filterButton"
                  @mousedown="device === 'mobile' && $event.preventDefault()"
                  @keydown.down.prevent.stop="openFilterMenu('item')"
                  @keydown.enter.space.prevent.stop="openFilterMenu('section')"
                  v-button-tooltip="
                    !filterMenuVisible && {
                      content: $t('MoreSearch'),
                      shortcut: hasSearch && moreSearchShortcut.label
                    }
                  "
                  :aria-keyshortcuts="hasSearch ? moreSearchShortcut.aria : undefined"
                  :aria-label="$t('MoreSearch')"
                  :aria-expanded="filterMenuVisible"
                  :class="{ 'is-active': filterMenuVisible, 'table-tool-button': !hasSearch }"
                  class="quick-filter-toggle"
                >
                  <svg-icon icon-class="nav-sliders" aria-hidden="true" />
                </el-button>
              </template>
              <FilterMenu
                ref="filterMenu"
                :has-quick-filter="hasQuickFilter"
                :has-label-search="hasLabelSearch"
                :active-preset="matchedPreset?.name"
                :saved="savedSearchPresets"
                :recent="recentSearches"
                @apply="applySearchPreset"
                @remove="removeSearchPreset"
                @forget="forgetSearch"
                @replay="replaySearch"
                @close="closeFilterMenu"
              >
                <slot name="quick-filter" />
                <template #labels="{ active }">
                  <LabelSearch
                    v-if="hasLabelSearch"
                    :visible="filterMenuVisible && active"
                    :model-value="labelSelection"
                    @update:model-value="handleLabelSearch"
                  />
                </template>
              </FilterMenu>
            </el-popover>
          </div>
          <NodeSearch
            v-bind="nodeSearchConfig"
            v-if="hasNodeSearch"
            v-show="!overflowTools.includes('nodeFilter')"
            ref="nodeSearch"
            :menu-anchor="overflowTools.includes('nodeFilter') ? $refs.toolbar : null"
            class="search-filter"
            @node-search="handleNodeSearch"
          />
          <slot name="search-after" />
          <DatetimeRangePicker
            v-bind="datePicker"
            ref="datePicker"
            v-if="hasDatePicker"
            class="datepicker search-filter"
            @date-change="handleDateChange"
          />
        </div>
        <RightSide
          v-bind="$attrs"
          v-if="hasRightActions"
          ref="rightTools"
          :compact="toolbarMode === 'narrow'"
          :overflow-tools="overflowTools"
          :menu-filters="menuFilters"
          :handle-table-setting-click="handleTableSettingClick"
          :selected-rows="selectedRows"
          :table-url="tableUrl"
          class="right-side"
        />
      </slot>
    </div>

    <ConditionBar
      v-if="activeSearchConditions.length"
      :conditions="visibleConditions"
      :preset="matchedPreset"
      :pinned="pinned"
      :aria-busy="searchBusy"
      :save-disabled="!canSaveSearch"
      @toggle-pin="toggleSearchPin"
      @edit="editSearchCondition"
      @remove="removeSearchCondition"
      @clear="clearAllSearchConditions"
      @save="saveSearchPreset"
      @delete-preset="removeSearchPreset"
    />
  </div>
</template>
<script>
import * as _ from 'lodash-es'
import { computed, shallowRef } from 'vue'
import inputModality from '@/components/Settings/inputModality'
import {
  canUseSearchShortcut,
  clearSearchShortcut,
  isVisible,
  moreSearchShortcut
} from '@/components/Settings/searchShortcut'
import {
  conflictKeys,
  fieldKey,
  fieldKeys,
  formatExpression,
  validSearchConditions
} from '../../TagSearch/expression'
import ConditionBar from './ConditionBar.vue'
import FilterMenu from './FilterMenu.vue'
import LeftSide from './LeftSide.vue'
import RightSide from './RightSide.vue'
import { useSearchSize } from './useSearchSize.js'
import AutoDataSearch from '@/components/Table/AutoDataSearch/index.vue'
import DatetimeRangePicker from '@/components/Form/FormFields/DatetimeRangePicker.vue'
import { getRecentDateRange } from '@/utils/common/time'
import LabelSearch from '@/components/Table/ListTable/TableAction/LabelSearch.vue'
import { labelCondition, labelTitle } from '../../labelSelector'
import { searchScope } from '../../searchScope'
import { filterPopperOptions } from '../../actionMenu'
import { usePageSearch } from '../../usePageSearch'
import NodeSearch from '@/components/Table/ListTable/TableAction/NodeSearch.vue'
import {
  conditionScope,
  distinctConditions,
  globalSearchItem,
  orderConditions,
  tagItems
} from './conditions'
import {
  loadPinnedSearch,
  loadPresets,
  loadRecent,
  presetCriteria,
  storePinnedSearch,
  storePresets,
  storeRecent
} from './searchPresets'

const defaultTrue = { type: Boolean, default: true }
const defaultFalse = { type: Boolean, default: false }

export default {
  name: 'TableAction',
  mixins: [inputModality],
  inject: {
    registerTreeToolbar: { default: null }
  },
  components: {
    ConditionBar,
    FilterMenu,
    LabelSearch,
    NodeSearch,
    LeftSide,
    RightSide,
    AutoDataSearch,
    DatetimeRangePicker
  },
  emits: [
    'fields-change',
    'done',
    'remove-quick-filter',
    'change-quick-scope',
    'remove-column-filter',
    'edit-column-filter',
    'remove-tree-filter',
    'edit-tree-filter',
    'select-tree-filter'
  ],
  props: {
    pageSearch: { type: Object, default: null },
    columnConditions: { type: Array, default: () => [] },
    restoreListFilters: { type: Function, default: null },
    treeCondition: { type: Object, default: null },
    nodeField: { type: Object, default: null },
    activeQuickFilters: {
      type: Array,
      default: () => []
    },
    handleTableSettingClick: {
      type: Function,
      default: null
    },
    hasLeftActions: defaultTrue,
    hasSearch: defaultTrue,
    localData: defaultFalse,
    hasRightActions: defaultTrue,
    hasDatePicker: defaultFalse,
    hasLabelSearch: defaultFalse,
    hasNodeSearch: defaultFalse,
    hasQuickFilter: defaultFalse,
    onCreate: {
      type: Function,
      default: null
    },
    datePicker: {
      type: Object,
      default: () => getRecentDateRange(7)
    },
    searchConfig: {
      type: Object,
      default: () => ({})
    },
    nodeSearchConfig: {
      type: Object,
      default: () => ({})
    },
    tableUrl: {
      type: String,
      default: ''
    },
    getTableMetadata: {
      type: Function,
      default: null
    },
    datePick: {
      type: Function,
      default: (val) => {}
    },
    searchTable: {
      type: Function,
      default: (val) => {}
    },
    selectedRows: {
      type: Array,
      default: () => []
    }
  },
  setup(props) {
    const standalone = !props.pageSearch && usePageSearch(() => props.tableUrl)
    return {
      searchSize: useSearchSize(),
      searchPage: computed(() => props.pageSearch || standalone.value),
      pinnedSnapshot: shallowRef(null)
    }
  },
  data() {
    return {
      keyword: '',
      toolbarMode: 'full',
      toolbarToolsKey: '',
      fullToolsWidth: 0,
      fullActionsWidth: 0,
      compactTools: false,
      compactActions: false,
      overflowTools: [],
      toolbarResizeObserver: null,
      toolbarResizeFrame: null,
      toolbarObservedElements: new Set(),
      iHasLeftActions: this.hasLeftActions,
      leftSideRenderVersion: 0,
      tagSearchQuery: {},
      controlTagQuery: {},
      tagConditions: [],
      activeSearchConditions: [],
      labelSelection: [],
      nodeSearchQuery: {},
      nodeCondition: null,
      nodeSelectionSnapshot: null,
      savedSearchPresets: [],
      inactive: false,
      pageDefaults: null,
      globalSearch: null,
      temporaryGlobal: false,
      linkedSearch: false,
      applyingSearchPreset: false,
      moreSearchShortcut,
      filterMenuVisible: false,
      activePreset: null,
      recentSearches: [],
      pendingSearch: null,
      searchStatus: 'confirmed',
      searchFields: null,
      dateSelection: null,
      editingGroup: null,
      editingColumn: null,
      initializationDone: false
    }
  },
  computed: {
    filterInOverflow() {
      return this.overflowTools.includes('quickFilter')
    },
    visibleConditions() {
      return distinctConditions(this.activeSearchConditions, this.searchFields)
    },
    filterCount() {
      return this.visibleConditions.length
    },
    hasSelectedRows() {
      return this.selectedRows.length > 0
    },
    leftSideRenderKey() {
      const rowKeys = this.selectedRows
        .map((row, index) => {
          return row?.id || row?.uuid || row?.pk || row?.name || `row-${index}`
        })
        .join(',')
      return `${this.leftSideRenderVersion}:${this.selectedRows.length}:${rowKeys}`
    },
    iSearchTableConfig() {
      const configDefault = {
        url: this.tableUrl
      }
      return Object.assign(configDefault, this.searchConfig)
    },
    device() {
      if (this.$store.state.app.device === 'mobile') {
        return 'mobile'
      }
      return ''
    },
    searchClass() {
      return this.iHasLeftActions || this.$slots['search-before'] ? 'right' : 'left'
    },
    filterOpensRight() {
      return this.hasSearch && this.searchClass === 'left'
    },
    searchPresetStorageKey() {
      try {
        return new URL(this.tableUrl || this.$route.path, 'http://jumpserver.local').pathname
      } catch {
        return this.tableUrl || this.$route.path || 'default'
      }
    },
    scopedStorageKey() {
      return searchScope(this.$route, this.$store.getters) + ':' + this.searchPresetStorageKey
    },
    pinned() {
      return !!this.pinnedSnapshot
    },
    searchBusy() {
      return (
        !this.initializationDone ||
        this.applyingSearchPreset ||
        !!this.pendingSearch ||
        this.searchStatus === 'pending'
      )
    },
    validSearch() {
      return (
        !this.searchBusy &&
        this.searchStatus === 'confirmed' &&
        (!this.tagConditions.length || validSearchConditions(this.tagConditions, this.searchFields))
      )
    },
    canSaveSearch() {
      return this.activeSearchConditions.length > 0 && this.validSearch
    },
    hasFilterMenu() {
      return !!(
        this.hasQuickFilter ||
        this.hasLabelSearch ||
        this.hasSearch ||
        this.savedSearchPresets.length ||
        this.activeSearchConditions.length
      )
    },
    matchedPreset() {
      if (!this.activeSearchConditions.length || !this.savedSearchPresets.length) return null
      const current = presetCriteria(this.getSearchPresetPayload(), this.searchFields)
      const matches = (preset) => _.isEqual(presetCriteria(preset, this.searchFields), current)
      // If several names share a query, prefer the one just applied.
      const active = this.savedSearchPresets.find((item) => item.id === this.activePreset?.id)
      if (active && matches(active)) return active
      return this.savedSearchPresets.find(matches) || null
    },
    summary() {
      return this.activeSearchConditions
        .map((item) => [item.text, item.scopeLabel].filter(Boolean).join(' · '))
        .join(' · ')
    },
    labelConditions() {
      const selections = this.labelSelection.map(([key, value, color]) => ({
        id: 'label:' + key + ':' + value,
        source: 'label',
        editable: true,
        ...labelCondition(this.$t, key, value, color),
        labelKey: value === '*' ? key : undefined,
        title: labelTitle(this.$t, key, value),
        value: [key, value]
      }))
      // Core intersects label keys, but matches any of a key's values.
      // Group before ordering so removing one value never moves the others.
      const byKey = new Map()
      for (const item of selections) {
        const [key] = item.value
        if (!byKey.has(key)) byKey.set(key, [])
        byKey.get(key).push(item)
      }
      return Array.from(byKey, ([key, alternatives]) => ({
        id: alternatives[0].id,
        source: 'label',
        key,
        alternatives,
        text: alternatives.map((item) => item.text).join(' ' + this.$t('SearchJoinOr') + ' ')
      }))
    },
    conditionItems() {
      const { items: tags, consumedTree } = tagItems(
        this.tagConditions,
        this.searchFields,
        this.treeCondition,
        this.editingGroup,
        this.$t
      )
      const quick = this.activeQuickFilters.map((option) => {
        const filters = Object.entries(option.filter).map(([key, value]) => {
          const scope = this.searchFields?.get(key)?.scope
          return { key, value, scopeValue: scope && option.filter[scope.key] }
        })
        const scope = conditionScope(filters, this.searchFields)
        const category =
          option.category && !['summary', this.$t('QuickFilter')].includes(option.category)
            ? option.category
            : ''
        return {
          id: 'quick:' + _.sortBy(Object.keys(option.filter)).join(','),
          source: 'quick',
          option,
          editable: true,
          ...scope,
          text: category && scope ? category : [category, option.label].filter(Boolean).join(': '),
          title: option.help
        }
      })
      const date = this.dateSelection && {
        id: 'date',
        source: 'date',
        text:
          this.$t('Date') +
          ': ' +
          this.dateSelection.map((value) => new Date(value).toLocaleDateString()).join(' – ')
      }
      return [
        this.globalSearch && globalSearchItem(this.globalSearch, this.$t),
        !consumedTree && this.treeCondition,
        ...quick,
        ...this.columnConditions,
        ...tags,
        ...this.labelConditions,
        this.nodeCondition,
        date
      ].filter(Boolean)
    },
    filterActions() {
      const actions = []
      // Match the visible order in .search so the rightmost tools move into More first.
      if (this.hasNodeSearch) {
        actions.push({
          name: 'nodeFilter',
          title: this.$t('NodeFilterTitle'),
          icon: 'nav-network',
          checked: !!this.nodeCondition,
          callback: () => this.$refs.nodeSearch.showPopover()
        })
      }
      if (this.hasFilterMenu && !this.hasSearch) {
        actions.push({
          name: 'quickFilter',
          title: this.$t('MoreSearch'),
          icon: 'nav-sliders',
          checked: this.filterCount > 0,
          callback: () => this.openFilterMenu()
        })
      }
      return actions
    },
    menuFilters() {
      return this.filterActions.filter((action) => this.overflowTools.includes(action.name))
    },
    filterPopperOptions() {
      return filterPopperOptions({
        getMinWidth: (placement) => {
          // A left-hand trigger can flip to end alignment on a narrow screen.
          if (!this.hasSearch || this.filterInOverflow || !placement.endsWith('-end')) return
          return this.$refs.searchGroup?.getBoundingClientRect().width
        }
      })
    }
  },
  watch: {
    treeCondition(current, previous) {
      const label = current?.snapshot?.label
      if (label && !_.isEqual(label, previous?.snapshot?.label) && this.labelSelection.length) {
        // The tree and the picker encode labels differently in the URL.
        // Replace just this key. "Untagged" conflicts with every label.
        const remaining = label.untagged
          ? []
          : this.labelSelection.filter(([key]) => key !== label.key)
        if (remaining.length !== this.labelSelection.length) this.handleLabelSearch(remaining)
      }
      const stale = this.tagConditions.filter(
        (tag) => tag.node && tag.node.id !== current?.snapshot.id
      )
      if (stale.length) {
        this.$refs.autoDataSearch?.removeConditions(stale.map((tag) => tag.conditionKey))
      }
    },
    hasFilterMenu() {
      this.scheduleSearchLayout()
    },
    conditionItems: {
      // Wait for the previous control to clear and its replacement to emit.
      flush: 'post',
      immediate: true,
      handler(items) {
        this.activeSearchConditions = orderConditions(items, this.activeSearchConditions)
        // A user may remove the imported group before their own additions.
        if (this.temporaryGlobal && !items.length && !this.applyingSearchPreset && !this.inactive) {
          return this.clearAllSearchConditions()
        }
        if (this.localData || !this.tableUrl) this.syncPinnedSearch()
      }
    },
    selectedRows: {
      handler() {
        this.leftSideRenderVersion += 1
      },
      deep: true
    },
    scopedStorageKey: {
      handler() {
        this.loadSavedSearchPresets()
      },
      immediate: true
    }
  },
  mounted() {
    this.treeLayout = this.registerTreeToolbar?.(this.$refs.toolbar, this.onTreeToggle)
    this.toolbarMedia = window.matchMedia('(max-width: 719px)')
    // Also fit the toolbar when dragging the tree changes only the list width.
    window.addEventListener('resize', this.onWindowResize)
    // Claim ⌘/ for the foreground list before the header's settings shortcut.
    document.addEventListener('keydown', this.handleSlashShortcut, true)
    document.addEventListener('keydown', this.handleClearShortcut)
    this.$nextTick(this.updateSearchLayout)
    if (typeof ResizeObserver !== 'undefined') {
      this.toolbarResizeObserver = new ResizeObserver(this.scheduleSearchLayout)
      this.observeToolbarLayout()
    }
    if (!this.hasSearch) {
      return this.completeInitialization()
    }
  },
  activated() {
    this.scheduleSearchLayout()
    if (!this.inactive) return
    this.inactive = false
    if (this.initializationDone) {
      const snapshot =
        this.linkedSearch && !this.pinned ? null : loadPinnedSearch(this.searchPage.key)
      return this.restorePageSearch(snapshot)
    }
  },
  deactivated() {
    this.inactive = true
    this.filterMenuVisible = false
    this.$refs.autoDataSearch?.clearDraft(false)
  },
  beforeUnmount() {
    this.treeLayout?.release()
    window.removeEventListener('resize', this.onWindowResize)
    document.removeEventListener('keydown', this.handleSlashShortcut, true)
    document.removeEventListener('keydown', this.handleClearShortcut)
    this.toolbarResizeObserver?.disconnect()
    cancelAnimationFrame(this.toolbarResizeFrame)
  },
  updated() {
    this.observeToolbarLayout()
    this.scheduleSearchLayout()
  },
  methods: {
    fitTreePanel(toolbar, minToolbarWidth) {
      const tree = this.treeLayout
      // Asset trees follow the viewport breakpoint. Other page trees can
      // still fold locally when the list needs more room.
      if (
        !tree ||
        tree.container.classList.contains('asset-tree-table') ||
        !toolbar.closest('.list-table')?.hasAttribute('data-list-layout') ||
        toolbar.closest('.el-dialog, .el-drawer, .page.drawer')
      ) {
        return false
      }
      const treeWidth = tree.expandedWidth()
      return tree.fit(treeWidth > 0 && tree.container.clientWidth <= minToolbarWidth + treeWidth)
    },
    observeToolbarLayout() {
      const toolbar = this.$refs.toolbar
      if (!toolbar || !this.toolbarResizeObserver) {
        return
      }
      // Action groups change size after permissions, selection and translations
      // resolve, without necessarily changing the toolbar's own dimensions.
      const elements = new Set([toolbar, ...toolbar.children])
      for (const element of this.toolbarObservedElements) {
        if (!elements.has(element)) {
          this.toolbarResizeObserver.unobserve(element)
        }
      }
      for (const element of elements) {
        if (!this.toolbarObservedElements.has(element)) {
          this.toolbarResizeObserver.observe(element)
        }
      }
      this.toolbarObservedElements = elements
    },
    onWindowResize() {
      this.$nextTick(this.updateSearchLayout)
    },
    onTreeToggle() {
      // Fit the tools after the tree and its teleported toggle have switched.
      this.$nextTick(this.updateSearchLayout)
    },
    scheduleSearchLayout() {
      if (this.toolbarResizeFrame !== null) {
        return
      }
      this.toolbarResizeFrame = requestAnimationFrame(() => {
        this.toolbarResizeFrame = null
        this.updateSearchLayout()
      })
    },
    setOverflowTools(names) {
      if (names.join('|') !== this.overflowTools.join('|')) this.overflowTools = names
    },
    updateSearchLayout() {
      const { toolbar, search, rightTools } = this.$refs
      const input = this.hasSearch && this.$refs.searchGroup
      if (!toolbar?.isConnected || !toolbar.clientWidth || !search) return

      const visibleChildren = (element) =>
        Array.from(element.children).filter((child) => child.getClientRects().length > 0)
      const outerWidth = (element) => {
        const style = getComputedStyle(element)
        return (
          element.getBoundingClientRect().width +
          (parseFloat(style.marginLeft) || 0) +
          (parseFloat(style.marginRight) || 0)
        )
      }
      const toolbarChildren = visibleChildren(toolbar)
      const left = toolbarChildren.find((child) => child.classList.contains('left-side'))
      this.iHasLeftActions = !!left?.offsetWidth
      const style = getComputedStyle(toolbar)
      if (input) this.searchSize.measure(toolbar, search, input, style)
      const gap = parseFloat(style.getPropertyValue('--data-actions-gap'))
      const toolSize = parseFloat(style.getPropertyValue('--table-tool-size'))
      const width = toolbar.getBoundingClientRect().width
      const searchGap = parseFloat(getComputedStyle(search).columnGap) || 0

      // Keep Filter beside the search field and Refresh at the end of the toolbar.
      const actions = rightTools?.availableActions.map((item) => item.name) || []
      const filters = this.filterActions.map((item) => item.name)
      const hasRefresh = actions.includes('actionRefresh')
      const secondary = [
        ...filters,
        ...(rightTools?.showColumnSetting ? ['actionSetting'] : []),
        ...actions.filter((name) => name !== 'actionRefresh')
      ]

      // Date ranges and custom search slots have their own wrapping rules.
      const fitTools = input && rightTools && !search.classList.contains('has-extra-filters')
      if (!fitTools) {
        const stacked = rightTools && this.toolbarMedia.matches
        this.compactActions = false
        this.compactTools = !!stacked
        this.toolbarMode = stacked ? 'stacked' : width < 660 ? 'narrow' : 'full'
        this.setOverflowTools(stacked ? secondary : [])
        return
      }

      const searchWidth = parseFloat(style.getPropertyValue('--table-search-width'))
      const minSearch = parseFloat(style.getPropertyValue('--table-search-min-width'))
      const slotWidth = toolSize + gap
      const fixedSlots = Number(hasRefresh) // More search now fits inside the input.
      const compactWidth = (fixedSlots + Number(secondary.length > 0)) * slotWidth
      const right = rightTools.$el
      const leading = toolbarChildren.filter((child) => child !== search && child !== right)
      const leadingWidth =
        leading.reduce((sum, child) => sum + outerWidth(child), 0) +
        gap * Math.max(0, leading.length - 1)

      // Fold the right side first. Measure the expanded left group separately so its
      // shorter icon buttons cannot immediately trigger expansion on the next frame.
      const leftWidth = left ? outerWidth(left) : 0
      if (!this.compactActions) this.fullActionsWidth = leftWidth
      const remaining = width - leadingWidth - (leading.length ? gap : 0) - compactWidth
      const compactActions = !!left && remaining + leftWidth - this.fullActionsWidth < minSearch
      if (compactActions !== this.compactActions) {
        this.compactActions = compactActions
        this.$nextTick(this.updateSearchLayout)
        return
      }
      // Give even a touch viewport a single row until the field, operator and
      // search buttons would leave no usable text input.
      if (this.iHasLeftActions && remaining < 120) {
        this.toolbarMode = 'stacked'
        this.compactTools = true
        this.setOverflowTools(secondary)
        return
      }

      const searchChildren = visibleChildren(search)
      const toolsWidth =
        right.getBoundingClientRect().width +
        searchChildren
          .filter((child) => child !== input)
          .reduce((sum, child) => sum + outerWidth(child), 0) +
        searchGap * (searchChildren.length - 1) +
        gap
      // Measure the complete toolset so hiding buttons cannot make them reappear.
      const key = [this.hasFilterMenu, hasRefresh, ...secondary].join('|')
      if (this.compactTools && key !== this.toolbarToolsKey) {
        this.compactTools = false
        this.overflowTools = []
        this.$nextTick(this.updateSearchLayout)
        return
      }
      this.toolbarToolsKey = key
      if (!this.compactTools) this.fullToolsWidth = toolsWidth + gap
      const clearance = this.iHasLeftActions
        ? parseFloat(style.getPropertyValue('--table-search-gap'))
        : searchGap
      // Fit the expanded panels first. A collapsed tree's toggle only takes
      // space in the current toolbar, never in the expanded layout.
      const minWidth = leftWidth + clearance + searchWidth + this.fullToolsWidth
      if (this.fitTreePanel(toolbar, minWidth)) {
        this.$nextTick(this.updateSearchLayout)
        return
      }
      const searchOffset = !this.iHasLeftActions && leading.length ? clearance + gap : clearance
      const toolSpace = width - leadingWidth - searchWidth - searchOffset
      this.compactTools = this.compactActions || toolSpace < this.fullToolsWidth
      // Align to the right on wide screens. Only pin the input while the
      // trailing tools are being moved into More.
      this.toolbarMode = this.compactTools && toolSpace >= compactWidth ? 'pinned' : 'inline'
      if (!this.compactTools) {
        this.setOverflowTools([])
        return
      }

      // The icon buttons all share one size. More needs a slot only if something overflows.
      const slots = Math.floor(toolSpace / slotWidth) - fixedSlots
      const visible = slots >= secondary.length ? secondary.length : Math.max(0, slots - 1)
      this.setOverflowTools(this.compactActions ? secondary : secondary.slice(visible))
    },
    async completeInitialization() {
      if (this.initializationDone) return
      try {
        // Quick filters and URL tags may mount in different ticks. Defaults
        // belong to the page, including an explicit link to a filtered list.
        const snapshot = this.searchPage.initial
        if (!this.hasSearch && snapshot?.columnFilters?.length) await this.getTableMetadata?.()
        await this.$nextTick()
        this.pageDefaults = _.cloneDeep(this.getSearchPresetPayload())
        this.linkedSearch =
          this.searchPage.linkedTree ||
          !!(this.searchConfig.getUrlQuery && this.tagConditions.length)
        const incoming = this.searchPage.incoming
        if (incoming) {
          this.temporaryGlobal = await this.applySearchPreset(snapshot)
          if (this.temporaryGlobal && this.$route.query._globalSearch === incoming.raw) {
            // A refresh or a later visit should use the actual pin or defaults.
            const query = { ...this.$route.query }
            delete query._globalSearch
            void this.$router.replace({ query, hash: this.$route.hash })
          }
        } else if (snapshot && !this.linkedSearch) {
          await this.restorePageSearch(snapshot)
          await this.$nextTick()
        }
      } finally {
        this.initializationDone = true
        this.$emit('done')
      }
    },
    handleSearchReady() {
      return this.completeInitialization()
    },
    focusSearch() {
      return this.$refs.autoDataSearch?.focusSearch()
    },
    setSearchValues(values) {
      this.$refs.autoDataSearch?.setValues(values)
    },
    setEditingGroup(group) {
      this.editingGroup = group
      this.editingColumn = null
    },
    async editColumn(key, value) {
      // A hidden column has no header menu. Retain its selection until the
      // replacement in the text editor has actually passed validation.
      await this.$refs.autoDataSearch?.editGroup(
        [{ key, value, choice: true, operator: 'exact' }],
        null
      )
      this.editingColumn = key
    },
    closeNodeSearch() {
      return this.$refs.nodeSearch?.closePopover()
    },
    handleTagSearch(val, controls, submitted) {
      this.tagSearchQuery = val || {}
      this.controlTagQuery = controls || {}
      this.searchWithFilters(submitted)
    },
    handleTagConditionsChange(conditions) {
      this.tagConditions = conditions || []
      const pending = this.pendingSearch
      if (!pending) return
      const groupId = pending.conditions[0]?.groupId
      const current = this.tagConditions.filter((tag) => tag.groupId === groupId)
      if (formatExpression(current) !== pending.text) this.pendingSearch = null
    },
    handleSearchFields(fields, keyword) {
      this.searchFields = new Map(fields.map((field) => [field.value, field]))
      // Validate mixed OR in history and presets without adding "search" to the field menu.
      if (keyword) this.searchFields.set(keyword.value, keyword)
      this.updateRecentSearches(this.recentSearches)
      this.$emit('fields-change', fields)
    },
    rememberSearch(conditions) {
      const node = conditions.find((tag) => tag.node)?.node
      if (node) this.$emit('select-tree-filter', node)
      else if (this.tagConditions.some((tag) => tag.groupId === this.editingGroup && tag.node)) {
        this.$emit('remove-tree-filter')
      }
      this.pendingSearch = {
        text: formatExpression(conditions),
        conditions: _.cloneDeep(conditions)
      }
      if (this.localData || !this.tableUrl) this.finishSearch()
      this.removeConflictingSearchConditions(
        conditions.map((tag) => tag.key),
        'tag'
      )
    },
    // Quick, column and tree filters do not create a recent-search entry.
    // They still need the same confirmation as a submitted expression.
    startSearch() {
      this.searchStatus = 'pending'
    },
    finishSearch(error) {
      const item = this.pendingSearch
      this.pendingSearch = null
      this.searchStatus = error ? 'failed' : 'confirmed'
      if (error) return
      // Remote tables only finish the latest request. Wait for the toolbar
      // to reflect its final condition order, including a deliberate clear.
      if (this.pinned) this.$nextTick(this.syncPinnedSearch)
      if (!item) return
      this.updateRecentSearches([
        item,
        ...this.recentSearches.filter((entry) => entry.text !== item.text)
      ])
    },
    openFilterMenu(focus) {
      this.filterMenuVisible = true
      if (focus) this.$nextTick(() => this.$refs.filterMenu?.focus(focus))
    },
    closeFilterMenu() {
      this.filterMenuVisible = false
      const button = this.filterInOverflow
        ? this.$refs.toolbar.querySelector('.list-tools-more')
        : this.$refs.filterButton?.$el
      button?.focus({ preventScroll: true })
    },
    updateRecentSearches(entries) {
      this.recentSearches = storeRecent(this.scopedStorageKey, entries, this.searchFields)
    },
    forgetSearch(text) {
      this.updateRecentSearches(this.recentSearches.filter((entry) => entry.text !== text))
    },
    async replaySearch(item) {
      const tag = item.conditions.find((condition) => condition.node)
      if (tag && this.nodeField?.prepare) {
        const node = await this.nodeField.prepare({
          ...tag.node,
          name: tag.node.name || tag.valueLabel?.[0]
        })
        if (!node) return this.$message.warning(this.$t('SearchInvalidChoice'))
      }
      this.$refs.autoDataSearch?.submitGroup(item.conditions)
    },
    removeConflictingSearchConditions(fields, except, conflicts) {
      const keys = new Set(conflictKeys(fields, this.searchFields?.values()))
      const tags =
        except === 'tag'
          ? []
          : this.tagConditions.filter(
              (tag) => !tag.compound && (conflicts ? conflicts(tag) : keys.has(fieldKey(tag.key)))
            )
      const clearNode =
        except !== 'node' && fieldKeys(this.nodeSearchQuery).some((key) => keys.has(key))
      const clearLabel = except !== 'label' && keys.has('labels') && this.labelSelection.length
      if (!tags.length && !clearNode && !clearLabel) return false
      const previous = this.applyingSearchPreset
      this.applyingSearchPreset = true
      try {
        if (tags.length) {
          this.$refs.autoDataSearch?.removeConditions(tags.map((tag) => tag.conditionKey))
        }
        if (clearNode) this.$refs.nodeSearch?.clearSelection()
        if (clearLabel) this.labelSelection = []
      } finally {
        this.applyingSearchPreset = previous
      }
      // The initiating control submits its own change after conflicts are removed.
      if (!except) this.searchWithFilters()
      return true
    },
    handleDateChange(val) {
      this.dateSelection = val.map((value) => value.toISOString())
      this.datePick(val)
    },
    setDateSelection(values) {
      const picker = this.$refs.datePicker
      if (!picker || (!values && !this.dateSelection)) return
      const dates = (values || [this.datePicker.dateStart, this.datePicker.dateEnd]).map(
        (value) => new Date(value)
      )
      if (dates.length !== 2 || dates.some((date) => Number.isNaN(date.getTime()))) return
      picker.value = dates
      this.dateSelection = values || null
      this.datePick(dates, this.applyingSearchPreset)
    },
    handleLabelSearch(selection) {
      const label = this.treeCondition?.snapshot?.label
      if (label && selection.some(([key]) => label.untagged || key === label.key)) {
        this.$emit('remove-tree-filter')
      }
      this.labelSelection = selection
      if (selection.length) this.removeConflictingSearchConditions(['labels'], 'label')
      this.searchWithFilters()
    },
    handleNodeSearch(val, snapshot) {
      this.nodeSearchQuery = _.pickBy(val, (value) => value !== '' && value != null)
      this.nodeSelectionSnapshot = snapshot || null
      this.nodeCondition = snapshot
        ? {
            id: 'node',
            source: 'node',
            editable: true,
            text: this.$t('NodeFilterConditionLabel') + ': ' + snapshot.label
          }
        : null
      if (snapshot) this.removeConflictingSearchConditions(fieldKeys(this.nodeSearchQuery), 'node')
      this.searchWithFilters()
    },
    searchWithFilters(submitted) {
      if (this.applyingSearchPreset) return
      const labels = this.labelSelection.map(([key, value]) => key + ':' + value).join(',')
      const extra = { ...(labels && { labels }), ...this.nodeSearchQuery }
      if (this.globalSearch) extra.global_search = JSON.stringify(this.globalSearch)
      this.searchTable(
        { ...this.tagSearchQuery, ...extra },
        { ...this.controlTagQuery, ...extra },
        submitted,
        this.editingColumn
      )
    },
    handleActionsDone(actions) {
      this.iHasLeftActions = actions.filter((i) => i && i.has !== false).length > 0
    },
    editSearchCondition(condition) {
      if (condition.scopeKey === 'node' && condition.scope != null) {
        this.$emit('edit-tree-filter', condition.scope)
      } else if (condition.scopeKey && condition.scope != null) {
        if (condition.scope !== condition.scopeValue) {
          if (condition.source === 'quick') {
            this.$emit('change-quick-scope', condition.option, condition.scopeKey, condition.scope)
          } else this.$refs.autoDataSearch?.setFilterScope(condition.scopeKey, condition.scope)
        }
      } else if (condition.source === 'tag') {
        this.$refs.autoDataSearch?.editGroup(condition.conditions, condition.groupId)
      } else if (condition.source === 'node') this.$refs.nodeSearch?.showPopover()
      else if (condition.source === 'label') {
        this.$refs.filterMenu?.showLabels()
        this.openFilterMenu()
      } else if (condition.source === 'quick') {
        this.$refs.filterMenu?.showQuick()
        this.openFilterMenu()
      } else if (condition.source === 'column') this.$emit('edit-column-filter', condition)
      else if (condition.source === 'tree') this.$emit('edit-tree-filter', condition.scope)
    },
    removeSearchCondition(condition) {
      const [last] = this.visibleConditions
      if (
        this.temporaryGlobal &&
        this.visibleConditions.length === 1 &&
        (last.alternatives?.length ?? 1) === 1
      ) {
        return this.clearAllSearchConditions()
      }
      // Closing the shared chip removes every copy. Clearing a particular
      // menu still only clears that control.
      for (const copy of condition.duplicates || []) this.removeConditionSource(copy)
      this.removeConditionSource(condition)
    },
    removeConditionSource(condition) {
      switch (condition.source) {
        case 'global':
          this.globalSearch = null
          this.searchWithFilters()
          break
        case 'tag':
          if (condition.conditions.some((tag) => tag.node)) this.$emit('remove-tree-filter')
          this.$refs.autoDataSearch?.removeConditions(
            condition.conditions.map((tag) => tag.conditionKey)
          )
          break
        case 'label':
          this.handleLabelSearch(
            this.labelSelection.filter(
              ([key, value]) => key !== condition.value[0] || value !== condition.value[1]
            )
          )
          break
        case 'node':
          this.$refs.nodeSearch?.clearSelection()
          break
        case 'quick':
          this.$emit('remove-quick-filter', condition.option)
          break
        case 'column':
          this.$emit('remove-column-filter', condition.key, condition.value)
          break
        case 'tree':
          this.$emit('remove-tree-filter')
          break
        case 'date':
          this.setDateSelection(null)
          break
      }
    },
    handleSlashShortcut(event) {
      if (!['/', '／'].includes(event.key) || event.altKey || event.shiftKey) return
      const more = moreSearchShortcut.hasModifier(event)
      if (!more && (event.metaKey || event.ctrlKey)) return

      const search = this.$refs.autoDataSearch
      if (!isVisible(search?.$el)) return
      const input = search.$el.querySelector('.search-input input')
      const menu = this.filterMenuVisible && this.$refs.filterMenu?.$el
      if (input?.classList.contains('composing') || (menu && !more)) return
      if (
        !canUseSearchShortcut(event, {
          owner: menu || search.$el,
          allowInput: more ? input : undefined,
          popover:
            '.search-preset-popper, .node-search-popper, .list-filter-popper, .el-table-filter, .list-tools-popper'
        })
      ) {
        return
      }

      // Prefer the table that owns the focus, otherwise the first visible list in this layer.
      const scope =
        event.target?.closest?.(
          '.table-action, .list-table, .el-card-table, .tree-table-content'
        ) ||
        this.$el.closest('[role="dialog"], [role="alertdialog"], dialog[open]') ||
        document
      if (
        !menu &&
        [...scope.querySelectorAll('.auto-data-search')].find(isVisible) !== search.$el
      ) {
        return
      }
      event.preventDefault()
      if (!more) search.focusSearch()
      else if (menu) this.closeFilterMenu()
      else this.openFilterMenu('section')
    },
    handleClearShortcut(event) {
      if (!clearSearchShortcut.matches(event) || !isVisible(this.$el)) return
      const list = event.target?.closest?.(
        '.table-action, .list-table, .el-card-table, .tree-table-content'
      )
      if (list && !list.contains(this.$el)) return
      const input = this.$refs.autoDataSearch?.$el.querySelector('.search-input input')
      if (
        input?.classList.contains('composing') ||
        (!input?.value && !this.activeSearchConditions.length)
      ) {
        return
      }
      if (
        !canUseSearchShortcut(event, {
          owner: this.$el,
          allowInput: input,
          popover: '.search-preset-popper, .node-search-popper'
        })
      ) {
        return
      }
      // One key press clears the draft OR the applied conditions, never both.
      event.preventDefault()
      if (input?.value) this.$refs.autoDataSearch.clearDraft()
      else return this.clearAllSearchConditions()
    },
    clearAllSearchConditions() {
      if (this.temporaryGlobal) {
        return this.restorePageSearch(loadPinnedSearch(this.searchPage.key))
      }
      return this.applySearchPreset(null)
    },
    getSearchPresetPayload() {
      return {
        conditionOrder: this.activeSearchConditions.map((item) => item.id),
        ...(this.globalSearch && { globalSearch: this.globalSearch }),
        tagConditions: this.tagConditions,
        labelSelection: this.labelSelection,
        nodeSelection: this.nodeSelectionSnapshot,
        quickFilters: this.activeQuickFilters.map((option) => option.filter),
        columnFilters: this.columnConditions.map(({ key, value }) => ({ key, value })),
        treeSelection: this.treeCondition?.snapshot || null,
        dateSelection: this.dateSelection
      }
    },
    async restorePageSearch(snapshot) {
      const target = snapshot || this.pageDefaults
      this.temporaryGlobal = false
      this.pinnedSnapshot = null
      if (!target || (snapshot?.tagConditions.length && !this.searchFields)) return
      if (!_.isEqual(target, this.getSearchPresetPayload())) {
        const restored = await this.applySearchPreset(target)
        // A slow or unavailable tree can be retried on the next visit.
        if (!restored) return
      }
      if (snapshot) this.pinnedSnapshot = _.cloneDeep(this.getSearchPresetPayload())
    },
    writeSearchPin(snapshot) {
      if (!storePinnedSearch(this.searchPage.key, snapshot)) {
        this.$message({ type: 'error', message: this.$t('SearchPresetStorageFailed') })
        return
      }
      this.temporaryGlobal = false
      this.pinnedSnapshot = _.cloneDeep(snapshot)
    },
    toggleSearchPin() {
      if (this.pinned) this.writeSearchPin(null)
      else if (this.canSaveSearch) this.writeSearchPin(this.getSearchPresetPayload())
    },
    syncPinnedSearch() {
      if (!this.pinned || this.inactive || !this.validSearch) return
      const snapshot = this.getSearchPresetPayload()
      if (_.isEqual(snapshot, this.pinnedSnapshot)) return
      // Don't resurrect a pin removed from another browser tab.
      if (!loadPinnedSearch(this.searchPage.key)) {
        this.pinnedSnapshot = null
        return
      }
      this.writeSearchPin(snapshot)
    },
    saveSearchPreset(name) {
      if (!this.canSaveSearch) return
      const existing = this.savedSearchPresets.find((preset) => preset.name === name)
      const preset = {
        id: existing?.id || String(Date.now()),
        name,
        ..._.cloneDeep(this.getSearchPresetPayload()),
        summary: this.summary
      }
      const presets = [preset, ...this.savedSearchPresets.filter((item) => item.id !== preset.id)]
      if (this.persistSearchPresets(presets)) this.activePreset = preset
    },
    async applySearchPreset(preset) {
      if (this.applyingSearchPreset) return
      const tags = preset?.tagConditions || []
      const unavailable = () => {
        this.$message.warning(this.$t('SearchPresetUnavailable'))
        return false
      }
      const search = this.$refs.autoDataSearch
      const nodes = this.$refs.nodeSearch
      // Validate the whole preset before clearing anything. Dropping one
      // unavailable term can change the meaning of an AND or OR group.
      if (
        (tags.length && !search?.canApplyConditions(tags)) ||
        tags.some((tag) => tag.node && tag.node.id !== preset.treeSelection?.id) ||
        (preset?.labelSelection?.length && !this.hasLabelSearch) ||
        (preset?.dateSelection && !this.hasDatePicker) ||
        (!this.restoreListFilters &&
          (preset?.quickFilters?.length || preset?.columnFilters?.length || preset?.treeSelection))
      ) {
        return unavailable()
      }
      this.applyingSearchPreset = true
      let applied = false
      try {
        const node =
          preset?.nodeSelection && (await nodes?.resolveSelectionSnapshot(preset.nodeSelection))
        if (preset?.nodeSelection && !node) return unavailable()
        if ((await this.restoreListFilters?.(preset)) === false) return unavailable()
        this.globalSearch = preset?.globalSearch || null
        search?.clearConditions()
        this.labelSelection = _.cloneDeep(preset?.labelSelection || [])
        if (this.hasNodeSearch) await nodes?.applySelectionSnapshot(preset?.nodeSelection, node)
        this.setDateSelection(preset?.dateSelection)
        if (tags.length) {
          await this.$nextTick()
          search.applyConditions(tags)
        }
        // Restoration can finish in different ticks for the tree, header and
        // editor. Reapply the saved order after their selections have settled.
        await this.$nextTick()
        const ids = Array.isArray(preset?.conditionOrder) ? preset.conditionOrder : []
        this.activeSearchConditions = orderConditions(
          this.conditionItems,
          ids.map((id) => ({ id }))
        )
        this.activePreset = preset?.id ? preset : null
        applied = true
      } finally {
        this.applyingSearchPreset = false
        if (applied) {
          this.searchWithFilters()
          if (this.localData || !this.tableUrl) this.syncPinnedSearch()
        }
      }
      return applied
    },
    removeSearchPreset(id) {
      const remaining = this.savedSearchPresets.filter((preset) => preset.id !== id)
      if (this.persistSearchPresets(remaining) && this.activePreset?.id === id) {
        this.activePreset = null
      }
    },
    loadSavedSearchPresets() {
      this.pendingSearch = null
      this.savedSearchPresets = loadPresets(this.scopedStorageKey, this.searchPresetStorageKey)
      this.updateRecentSearches(loadRecent(this.scopedStorageKey))
      this.activePreset = null
    },
    persistSearchPresets(presets) {
      if (!storePresets(this.scopedStorageKey, presets)) {
        this.$message({ type: 'error', message: this.$t('SearchPresetStorageFailed') })
        return false
      }
      this.savedSearchPresets = presets
      return true
    }
  }
}
</script>
<style lang="scss" scoped>
@use '@/styles/mixin';

.table-action {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.table-header {
  .left-side {
    --data-actions-gap: 5px;

    display: inline-flex;
    flex-wrap: wrap;
    max-width: 100%;

    :deep(.action-item.el-dropdown > .el-button),
    :deep(.action-item.el-dropdown > .el-button-group > .el-button),
    :deep(.action-item.el-button) {
      height: var(--table-tool-size);
      min-height: var(--table-tool-size);
    }
  }

  .right-side {
    height: var(--table-tool-size);
  }

  .search {
    display: flex;
    flex-direction: row;
    justify-content: flex-end;
    align-items: center;
    gap: var(--data-actions-gap);
    min-width: 0;

    .search-filter {
      flex: 0 0 auto;
    }

    // 全局日期范围固定为 32px，列表内跟随工具栏高度。
    :deep(.datepicker.el-date-editor) {
      height: var(--table-tool-size) !important;
      min-height: var(--table-tool-size) !important;
      max-height: var(--table-tool-size) !important;

      :is(.el-range-input, .el-range-separator, .el-range__icon, .el-range__close-icon) {
        height: calc(var(--table-tool-size) - 2px);
        line-height: calc(var(--table-tool-size) - 2px);
      }
    }

    .search-primary {
      margin-right: 4px;
    }

    // 搜索框与前后的图标按钮保持清晰间距。
    .right-side-item.action-search {
      --list-search-icon-size: 15px;
      position: relative;
      display: inline-flex;
      align-items: center;
      flex: 0 1 var(--table-search-width);
      box-sizing: border-box;
      width: var(--table-search-width);
      height: var(--table-tool-size);
      min-height: var(--table-tool-size);
      min-width: var(--table-search-min-width);
      max-width: var(--table-search-width);
      font-size: 13px;
      background: var(--panel-background-color, #fff);
      border-radius: var(--list-corner-radius, 4px);
      outline: none;
      box-shadow: none;

      &:not(:has(> .search-resize)) {
        overflow: hidden;
      }

      &:not(:has(.is-folded)) {
        border: 1px solid var(--table-control-border-color);
        transition: border-color 0.15s ease;

        &:focus-within:not(:has([data-shortcut-focus]:focus)) {
          border-color: var(--el-color-primary);
        }

        &:has([aria-invalid='true']) {
          border-color: var(--el-color-danger);
        }
      }

      :deep(.filter-field) {
        border-radius: inherit;
        padding-inline-end: 8px;
      }
      .auto-data-search {
        flex: 1;
        min-width: 0;
      }
      .search-resize {
        position: absolute;
        // Include the border in the hit area even when the grip is hidden.
        inset: 0 -1px 0 auto;
        z-index: 1;
        display: grid;
        place-items: center;
        width: 8px;
        padding: 0;
        border: 0;
        background: transparent;
        appearance: none;
        cursor: col-resize;
        touch-action: none;
        user-select: none;
        &.at-left {
          inset-inline: -1px auto;
        }
        @media (pointer: coarse) {
          width: 10px;
          margin-inline: -1px;
        }
      }
      &:has(.search-input.is-overflowing) .search-resize.can-grow::after {
        content: '';
        width: 2px;
        height: 14px;
        border-radius: 1px;
        background: var(--el-text-color-secondary);
      }
      .quick-filter-toggle.el-button {
        position: relative;
        flex: none;
        height: 100%;
        width: 32px;
        padding: 0;
        margin: 0;
        background: transparent;
        color: var(--el-text-color-secondary);
        border: 0;
        border-radius: 0;
        font-size: var(--list-search-icon-size);
        &::before {
          content: '';
          position: absolute;
          inset-inline-start: 0;
          @include mixin.search-action-divider;
        }
        &:hover,
        &:focus-visible:not([data-shortcut-focus]),
        &.is-active {
          color: var(--el-text-color-primary);
        }
      }

      :deep(.el-input__wrapper) {
        border: 0;
        box-shadow: none;
      }
    }
  }

  .search.left {
    order: 0;
    flex-grow: 1;
    margin-left: 0;
    padding: 0 !important;

    // 搜索框和筛选按钮始终相邻，日期控件排在两者之后。
    &::before {
      content: '';
      flex-grow: 1;
    }

    .search-primary {
      order: -2;
      margin-left: 0;
    }

    :deep(.datepicker) {
      order: -1;
      margin-left: 0;
    }
  }

  .search.right {
    flex-wrap: nowrap;
    padding-right: 0;
  }
}

.table-action__toolbar {
  --table-tool-size: 30px;
  --table-tool-hover-bg: var(--el-fill-color-darker);
  --table-search-width: 360px;
  --table-search-min-width: 250px;
  --table-search-gap: 50px;
  --data-actions-gap: 4px;

  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0;
  gap: 8px var(--data-actions-gap);

  :deep(.el-button) {
    transition-property: background-color, border-color, color;
  }

  // Give search the remaining space immediately. Using its previous width as
  // the flex basis would push the tools onto another line for one frame.
  .search:not(.has-extra-filters):has(> .action-search) {
    flex: 1 1 0;
  }

  // Keep the leading controls the same size on both sides of the wrap threshold.
  &.single-search-row,
  &.has-search-row {
    container: list-toolbar / inline-size;
  }

  &.single-search-row {
    flex-wrap: nowrap;
    overflow-x: clip;
    overflow-clip-margin: 2px;

    .search .action-search {
      container: list-search / inline-size;
      min-width: 0;
    }

    .search :deep(.search-input) {
      min-width: 0;
    }
  }

  // On phones a single row of tools can leave less than 150px for the editor.
  // Cover the tools while typing without moving the table or its scroll position.
  &.mobile.single-search-row {
    position: relative;
    min-height: var(--table-tool-size);

    @container list-toolbar (width < 520px) {
      .search:not(.has-extra-filters) .action-search:has(input:focus) {
        position: absolute;
        z-index: 1;
        inset-inline: 0;
        width: 100%;
        max-width: none;
        margin: 0;
      }
    }
  }

  @container list-toolbar (width < 500px) {
    .left-side {
      --data-actions-padding-x: clamp(4px, 5cqi - 13px, 12px);
    }
  }

  // Allow the buttons to use the space to the right of the input first.
  &.pinned-search .search.right {
    justify-content: flex-start;

    &::before {
      content: '';
      flex: 0 1 calc(var(--table-search-gap) - 2 * var(--data-actions-gap));
    }

    .action-search {
      flex: 0 0 var(--table-search-width);
      max-width: calc(100% - var(--data-actions-gap));
    }
  }

  // Separate the filter buttons from the table tools. A search input or the empty
  // spacer before the tools already reads as a boundary, so skip it there.
  &:not(.is-compact, .compact-tools):has(> .search .table-tool-button) {
    .right-side:has(.right-side-actions .el-button) {
      position: relative;
      padding-left: 13px;

      &::before {
        content: '';
        position: absolute;
        inset: 7px auto 7px 6px;
        border-left: 1px solid var(--el-border-color);
      }
    }
  }

  &.is-compact {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    container: compact-tools / inline-size;

    .left-side {
      grid-area: 1 / 1;
      justify-self: start;
      min-width: 0;
      row-gap: 6px;
    }

    .right-side {
      grid-area: 1 / 2;
      justify-self: end;
    }

    .search {
      grid-area: 1 / 1;
      margin: 0;
      width: 100%;
      flex-wrap: wrap;
      justify-content: flex-start;
      row-gap: 8px;

      &::before {
        display: none;
      }

      .search-primary {
        flex: 1 1 var(--table-search-min-width);
        min-width: min(var(--table-search-min-width), 100%);
        max-width: none;
        width: auto;
        margin: 0;
      }

      :deep(.datepicker.el-date-editor) {
        --date-range-width: min(218px, 100%);

        order: 1;
        margin: 0;
      }
    }

    &.has-left-actions .search {
      grid-area: 2 / 1 / auto / -1;
    }

    // A teleported tree toggle gets its own leading column instead of wrapping to a new row.
    &:has(> .tree-toggle-host) {
      grid-template-columns: auto minmax(0, 1fr) auto;

      :deep(.tree-toggle-host) {
        grid-area: 1 / 1;
      }

      .left-side,
      .search {
        grid-area: 1 / 2;
      }

      .right-side {
        grid-area: 1 / 3;
      }

      &.has-left-actions .search {
        grid-area: 2 / 1 / auto / -1;
      }
    }
  }

  @container compact-tools (width < 360px) {
    .left-side {
      --data-actions-gap: 4px;
      --data-actions-padding-x: 5px;
    }
  }

  :deep(.right-side-actions .el-button),
  :deep(.table-tool-button.el-button) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--table-tool-size);
    min-width: var(--table-tool-size);
    min-height: var(--table-tool-size);
    height: var(--table-tool-size);
    margin: 0;
    padding: 0;
    border: 0;
    color: var(--color-text-primary) !important;
    background-color: transparent;
    font-size: var(--table-tool-icon-size);

    .svg-icon,
    .pre-icon,
    .el-icon,
    .fa {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--table-tool-icon-size);
      height: var(--table-tool-icon-size);
      margin: 0 !important;
      color: inherit !important;
      font-size: inherit;
    }

    html:not(.dark)
      &:not(:hover, :active, :focus-visible, .is-active, [aria-expanded='true'])
      .svg-icon {
      opacity: 0.9;
    }

    &:not(.is-disabled):is(:hover, :active, .is-active, [aria-expanded='true']) {
      background-color: var(--table-tool-hover-bg);
    }
  }

  :deep(.el-button:not(.is-circle)),
  :deep(.tree-toggle-host .tree-sidebar-toggle),
  :deep(.el-date-editor),
  :deep(.el-select__wrapper),
  :deep(.el-input:not(.el-input-group) > .el-input__wrapper) {
    border-radius: var(--list-corner-radius, 4px);
  }

  :deep(.el-button-group) {
    border-radius: var(--list-corner-radius, 4px);
  }

  :deep(.el-button-group .el-button) {
    border-radius: 0;
  }

  :deep(.el-button-group > .el-button:first-child) {
    border-radius: var(--list-corner-radius, 4px) 0 0 var(--list-corner-radius, 4px);
  }

  :deep(.el-button-group > .el-button:last-child) {
    border-radius: 0 var(--list-corner-radius, 4px) var(--list-corner-radius, 4px) 0;
  }

  :deep(.el-button-group > .el-button:only-child) {
    border-radius: var(--list-corner-radius, 4px);
  }
}

.left-side {
  flex: 0 0 auto;
  order: 1;
  align-self: flex-start;
}

.search {
  order: 2;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  margin-left: auto;
}

.right-side {
  flex: 0 0 auto;
  order: 3;
}

// Cards and embedded lists have no right-hand tools to share the filter button.
.table-action__toolbar .search.left:only-child:not(.has-extra-filters) {
  justify-content: flex-start;
  flex-wrap: nowrap;
  &::before {
    display: none;
  }
  .right-side-item.action-search {
    container: list-search / inline-size;
    flex: 0 1 var(--table-search-width);
    min-width: 0;
    margin-right: 4px;
  }
}

.table-action__toolbar.compact-tools {
  .search-primary {
    margin-right: 0;
  }
}

.table-action__toolbar:is(.pinned-search, .has-search-row) .search .search-primary {
  margin-right: auto;
}

.table-action__toolbar.has-search-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'tree actions actions'
    'search search tools';
  gap: 0;

  // Only visible actions and tree controls need space above the search row.
  &.has-left-actions .left-side,
  &.has-left-actions :deep(.tree-toggle-host) {
    margin-bottom: 8px;
  }

  // Without creation tools the toggle joins the search row.
  &:not(.has-left-actions) {
    grid-template-areas: 'tree search tools';
  }

  :deep(.tree-toggle-host) {
    grid-area: tree;
    margin-inline-end: var(--data-actions-gap);
  }

  .left-side {
    grid-area: actions;
    justify-self: start;
    min-width: 0;
    flex-wrap: wrap;
  }

  .right-side,
  .search {
    --data-actions-gap: 3px;
  }

  .right-side {
    grid-area: tools;
  }

  .search {
    grid-area: search;
    justify-content: flex-start;
    row-gap: 8px;
    margin: 0 var(--data-actions-gap) 0 0;

    :deep(.datepicker.el-date-editor) {
      order: 0;
      margin-left: 0;
      min-width: 0 !important;
      flex-shrink: 1 !important;
    }

    &::before {
      display: none;
    }

    .right-side-item.action-search {
      order: -2;
      flex: 0 1 var(--table-search-width);
      max-width: 100%;
      min-width: 0;
      margin-left: 0;
    }
  }

  // Custom search slots and date ranges can wrap below the input.
  .search.has-extra-filters {
    flex-wrap: wrap;
  }

  // Leave as much room as possible for text on small touch screens.
  @media (max-width: 337px) {
    .right-side,
    .search {
      --data-actions-gap: 1px;
    }

    .right-side :deep(.el-button) {
      width: 26px;
      min-width: 26px;
    }
  }
}

.export-item {
  display: block;
  padding: 5px 20px;
}
</style>
