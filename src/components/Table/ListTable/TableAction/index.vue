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
              'has-label-filter': hasLabelSearch,
              'has-extra-filters':
                hasDatePicker || $slots['search-before'] || $slots['search-after']
            }
          ]"
          class="search"
        >
          <slot name="search-before" />
          <AutoDataSearch
            v-bind="iSearchTableConfig"
            v-if="hasSearch"
            ref="autoDataSearch"
            :show-shortcut="!compactTools"
            :get-table-metadata="getTableMetadata"
            class="right-side-item action-search search-primary"
            @conditions-change="handleTagConditionsChange"
            @ready="handleSearchReady"
            @tag-search="handleTagSearch"
          />
          <el-popover
            v-if="savedSearchPresets.length"
            :key="historyInMenu"
            v-model:visible="searchHistoryVisible"
            :fallback-placements="historyInMenu ? ['top-end'] : ['bottom-end']"
            :popper-options="searchHistoryPopperOptions"
            :show-arrow="false"
            placement="bottom-end"
            popper-class="search-history-popper"
            :trigger="historyInMenu ? [] : 'click'"
            :trigger-keys="historyInMenu ? [] : undefined"
            :virtual-triggering="historyInMenu"
            :virtual-ref="historyInMenu ? $refs.toolbar : null"
          >
            <template v-if="!historyInMenu" #reference>
              <el-button
                :aria-label="$t('SavedSearchConditions')"
                :class="{ 'is-active': searchHistoryVisible }"
                :title="
                  tableTooltip || $hideButtonTooltips ? undefined : $t('SavedSearchConditions')
                "
                class="search-history-button search-filter table-tool-button"
                size="small"
              >
                <component
                  :is="tableTooltip"
                  v-if="tableTooltip"
                  :disabled="$hideButtonTooltips"
                  :content="$t('SavedSearchConditions')"
                  :show-after="300"
                >
                  <svg-icon icon-class="nav-history" />
                </component>
                <svg-icon v-else icon-class="nav-history" />
              </el-button>
            </template>
            <div class="search-history-menu">
              <div class="search-history-menu__header">
                {{ $t('SavedSearchHistoryHint') }}
              </div>
              <el-tooltip
                v-for="preset in savedSearchPresets"
                :key="preset.id"
                :disabled="$hideButtonTooltips"
                :content="getSearchPresetDisplayTitle(preset)"
                :show-after="300"
                placement="top-start"
                popper-class="search-history-detail-popper"
              >
                <div
                  class="search-history-menu__item"
                  role="button"
                  tabindex="0"
                  @click="applySearchPreset(preset)"
                  @keydown.enter.prevent="applySearchPreset(preset)"
                >
                  <span class="search-history-menu__name">{{ preset.name }}</span>
                  <button
                    :aria-label="$t('Delete')"
                    class="search-history-menu__delete"
                    type="button"
                    @click.stop="removeSearchPreset(preset.id)"
                  >
                    <el-icon><Delete /></el-icon>
                  </button>
                </div>
              </el-tooltip>
            </div>
          </el-popover>
          <NodeSearch
            v-bind="nodeSearchConfig"
            v-if="hasNodeSearch"
            v-show="!overflowTools.includes('nodeFilter')"
            ref="nodeSearch"
            :menu-anchor="overflowTools.includes('nodeFilter') ? $refs.toolbar : null"
            class="search-filter"
            @node-search="handleNodeSearch"
          />
          <LabelSearch
            v-bind="labelSearchConfig"
            v-if="hasLabelSearch"
            v-show="!overflowTools.includes('labelFilter')"
            ref="labelSearch"
            :menu-anchor="overflowTools.includes('labelFilter') ? $refs.toolbar : null"
            class="search-filter"
            @label-search="handleLabelSearch"
          />
          <slot name="search-after" />
          <DatetimeRangePicker
            v-bind="datePicker"
            v-if="hasDatePicker"
            class="datepicker search-filter"
            @date-change="handleDateChange"
          />
          <!-- Wide toolbars show the label, so the tooltip only serves the icon-only button. -->
          <el-tooltip
            v-if="hasQuickFilter && !overflowTools.includes('quickFilter')"
            :disabled="$hideButtonTooltips || (!compactTools && toolbarMode !== 'narrow')"
            :content="quickFilterLabel"
            :show-after="300"
            placement="top"
          >
            <el-button
              :aria-label="quickFilterLabel"
              :aria-expanded="quickFilterExpand"
              :aria-pressed="quickFilterExpand"
              :class="{ 'is-active': quickFilterExpand }"
              class="quick-filter-toggle search-filter table-tool-button"
              @click="$emit('update:quick-filter-expand', !quickFilterExpand)"
            >
              <svg-icon icon-class="list-filter" />
              <span class="filter-label">{{ $t('Filter') }}</span>
              <span v-if="quickFilterCount" class="filter-count" aria-hidden="true">
                {{ quickFilterCount }}
              </span>
            </el-button>
          </el-tooltip>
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

    <div v-if="activeSearchConditions.length || activeQuickFilters.length" class="condition-bar">
      <div
        v-if="activeSearchConditions.length || activeQuickFilters.length"
        class="condition-bar__active"
      >
        <el-tag
          v-for="option in activeQuickFilters"
          :key="`quick-${option.category}-${option.label}`"
          class="condition-chip condition-chip--quick"
          closable
          disable-transitions
          effect="plain"
          @close="$emit('remove-quick-filter', option)"
        >
          <span class="condition-chip__text">
            <span
              v-if="option.category && option.category !== 'summary'"
              class="condition-chip__key"
            >
              {{ option.category }}:
            </span>
            <span class="condition-chip__value">{{ option.label }}</span>
          </span>
        </el-tag>
        <el-tag
          v-for="condition in activeSearchConditions"
          :key="condition.id"
          :title="isEditingTagCondition(condition) ? '' : condition.title"
          :class="{
            'is-editing': isEditingTagCondition(condition),
            'is-value-hovered': isConditionValueHovered(condition)
          }"
          class="condition-chip"
          closable
          disable-transitions
          effect="plain"
          @close="removeSearchCondition(condition)"
        >
          <span v-if="isEditingTagCondition(condition)" class="condition-chip__editor" @click.stop>
            <span v-if="condition.displayKey" class="condition-chip__key">
              {{ condition.displayKey }}
              <span v-if="!condition.displayOperator">:</span>
            </span>
            <span v-if="condition.displayOperator" class="condition-chip__operator">
              {{ condition.displayOperator }}
            </span>
            <el-select
              v-if="conditionEditorConfig.type === 'select'"
              v-model="conditionEditorValue"
              :collapse-tags="conditionEditorConfig.multiple"
              :max-collapse-tags="1"
              :multiple="conditionEditorConfig.multiple"
              :show-arrow="false"
              class="condition-chip__select"
              popper-class="tag-search-field-popper condition-chip-value-popper"
              @change="handleConditionSelectChange"
              @keydown.esc.stop.prevent="cancelTagConditionEdit"
              @visible-change="handleConditionSelectVisibleChange"
            >
              <el-option
                v-for="option in conditionEditorConfig.options"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              >
                <span
                  :class="conditionEditorConfig.multiple ? 'has-checkbox' : 'has-radio'"
                  class="field-menu-option"
                >
                  <span
                    v-if="conditionEditorConfig.multiple"
                    :class="{ 'is-checked': isConditionEditorOptionSelected(option.value) }"
                    aria-hidden="true"
                    class="choice-value-checkbox"
                  />
                  <span
                    v-else
                    :class="{ 'is-checked': isConditionEditorOptionSelected(option.value) }"
                    aria-hidden="true"
                    class="choice-value-radio"
                  />
                  <span class="field-menu-option__label">{{ option.label }}</span>
                </span>
              </el-option>
            </el-select>
            <el-input
              v-else
              v-model="conditionEditorValue"
              class="condition-chip__input"
              @blur="commitTagConditionEdit"
              @keydown.esc.stop.prevent="cancelTagConditionEdit"
              @keydown.enter.stop="handleConditionEditorEnter"
            />
          </span>
          <span v-else class="condition-chip__text">
            <span v-if="condition.displayKey" class="condition-chip__key">
              {{ condition.displayKey }}
              <span v-if="!condition.displayOperator">:</span>
            </span>
            <span v-if="condition.displayOperator" class="condition-chip__operator">
              {{ condition.displayOperator }}
            </span>
            <span
              :class="{ 'is-editable': condition.source === 'tag' }"
              class="condition-chip__value"
              @click.stop="startEditingTagCondition(condition)"
              @mouseenter="handleConditionValueHover(condition, true)"
              @mouseleave="handleConditionValueHover(condition, false)"
            >
              <span>{{ condition.displayValue }}</span>
              <el-icon v-if="condition.source === 'tag'" class="condition-chip__edit-icon">
                <EditPen />
              </el-icon>
            </span>
          </span>
        </el-tag>
        <button
          v-if="activeSearchConditions.length"
          class="condition-bar__action"
          type="button"
          @click="clearAllSearchConditions"
        >
          {{ $t('SearchConditionsClear') }}
        </button>
        <el-popover
          v-if="activeSearchConditions.length"
          v-model:visible="presetSaveVisible"
          :width="320"
          placement="bottom-start"
          popper-class="search-preset-popper"
          trigger="click"
          @show="handlePresetSaveShow"
        >
          <template #reference>
            <button class="condition-bar__action" type="button">
              {{ $t('SearchConditionsSave') }}
            </button>
          </template>
          <div class="search-preset-editor">
            <el-input
              ref="presetNameInput"
              v-model="presetName"
              :placeholder="$t('SearchPresetNamePlaceholder')"
              clearable
              @keyup.enter="saveSearchPreset"
            />
            <el-button
              :disabled="!presetName.trim()"
              class="search-preset-editor__save"
              type="primary"
              @click="saveSearchPreset"
            >
              {{ $t('SearchConditionsSave') }}
            </el-button>
          </div>
        </el-popover>
      </div>
    </div>
  </div>
</template>

<script>
import * as _ from 'lodash-es'
import inputModality from '@/components/Settings/inputModality'
import { PAGE_SIDEBAR_FIT } from '@/layout/components/pageContentLayout'
import LeftSide from './LeftSide.vue'
import RightSide from './RightSide.vue'
import AutoDataSearch from '@/components/Table/AutoDataSearch/index.vue'
import DatetimeRangePicker from '@/components/Form/FormFields/DatetimeRangePicker.vue'
import { getRecentDateRange } from '@/utils/common/time'
import LabelSearch from '@/components/Table/ListTable/TableAction/LabelSearch.vue'
import NodeSearch from '@/components/Table/ListTable/TableAction/NodeSearch.vue'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'

const defaultTrue = { type: Boolean, default: true }
const defaultFalse = { type: Boolean, default: false }

export default {
  name: 'TableAction',
  mixins: [inputModality],
  inject: {
    tableTooltip: { default: null },
    fitSidebarToContent: { from: PAGE_SIDEBAR_FIT, default: null },
    registerTreeToolbar: { default: null }
  },
  components: {
    LabelSearch,
    NodeSearch,
    LeftSide,
    RightSide,
    AutoDataSearch,
    DatetimeRangePicker
  },
  emits: ['update:quick-filter-expand', 'done', 'remove-quick-filter'],
  props: {
    // Quick filters applied while their panel is collapsed.
    activeQuickFilters: {
      type: Array,
      default: () => []
    },
    handleTableSettingClick: {
      type: Function,
      default: null
    },
    quickFilterExpand: {
      type: Boolean,
      default: true
    },
    // Number of quick filters applied, whether or not their panel is open.
    quickFilterCount: {
      type: Number,
      default: 0
    },
    hasLeftActions: defaultTrue,
    hasSearch: defaultTrue,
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
    labelSearchConfig: {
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
  data() {
    return {
      keyword: '',
      toolbarMode: 'full',
      toolbarToolsKey: '',
      fullToolsWidth: 0,
      compactTools: false,
      compactActions: false,
      overflowTools: [],
      toolbarResizeObserver: null,
      toolbarResizeFrame: null,
      toolbarObservedElements: new Set(),
      iHasLeftActions: this.hasLeftActions,
      leftSideRenderVersion: 0,
      tagSearchQuery: {},
      tagConditions: [],
      labelSearchQuery: {},
      labelConditions: [],
      nodeSearchQuery: {},
      nodeCondition: null,
      nodeSelectionSnapshot: null,
      savedSearchPresets: [],
      applyingSearchPreset: false,
      presetSaveVisible: false,
      presetName: '',
      searchHistoryVisible: false,
      editingTagConditionKey: '',
      conditionEditorConfig: {
        type: 'text',
        multiple: false,
        options: []
      },
      conditionEditorValue: '',
      hoveredTagValueId: '',
      initializationDone: false
    }
  },
  computed: {
    historyInMenu() {
      return this.overflowTools.includes('searchHistory')
    },
    quickFilterLabel() {
      const label = this.$t('Filter')
      return this.quickFilterCount ? `${label} (${this.quickFilterCount})` : label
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
    searchPresetStorageKey() {
      try {
        return new URL(this.tableUrl || this.$route.path, 'http://jumpserver.local').pathname
      } catch {
        return this.tableUrl || this.$route.path || 'default'
      }
    },
    activeSearchConditions() {
      return [
        ...this.tagConditions.map((condition) => {
          const fieldLabel =
            condition.label ||
            (condition.key?.startsWith('search') ? this.$t('Search') : condition.key)
          return {
            ...condition,
            id: `tag:${condition.conditionKey || condition.key}`,
            source: 'tag',
            displayKey: fieldLabel,
            displayOperator: this.getConditionOperatorLabel(condition),
            displayValue:
              condition.valueLabel !== '' && condition.valueLabel != null
                ? condition.valueLabel
                : condition.value
          }
        }),
        ...this.labelConditions,
        ...(this.nodeCondition ? [this.nodeCondition] : [])
      ]
    },
    filterActions() {
      const actions = []
      if (this.hasNodeSearch) {
        actions.push({
          name: 'nodeFilter',
          title: this.$t('NodeFilterTitle'),
          icon: 'nav-network',
          checked: !!this.nodeCondition,
          callback: () => this.$refs.nodeSearch.showPopover()
        })
      }
      if (this.hasQuickFilter) {
        actions.push({
          name: 'quickFilter',
          title: this.$t('QuickFilter'),
          icon: 'list-filter',
          checked: this.quickFilterExpand,
          callback: () => this.$emit('update:quick-filter-expand', !this.quickFilterExpand)
        })
      }
      if (this.hasLabelSearch) {
        actions.push({
          name: 'labelFilter',
          title: this.$t('LabelFilterTitle'),
          icon: 'nav-tag',
          checked: this.labelConditions.length > 0,
          callback: () => this.$refs.labelSearch.showPopover()
        })
      }
      if (this.savedSearchPresets.length) {
        actions.push({
          name: 'searchHistory',
          title: this.$t('SavedSearchConditions'),
          icon: 'nav-history',
          callback: () => {
            this.searchHistoryVisible = true
          }
        })
      }
      return actions
    },
    menuFilters() {
      return this.filterActions.filter((action) => this.overflowTools.includes(action.name))
    },
    searchHistoryPopperOptions() {
      if (this.historyInMenu) {
        return {
          modifiers: [
            { name: 'preventOverflow', options: { padding: 8, altAxis: true, tether: false } }
          ]
        }
      }
      return {
        modifiers: [
          {
            name: 'flip',
            enabled: false
          },
          {
            name: 'preventOverflow',
            options: {
              mainAxis: false,
              altAxis: false,
              tether: false
            }
          }
        ]
      }
    }
  },
  watch: {
    selectedRows: {
      handler() {
        this.leftSideRenderVersion += 1
      },
      deep: true
    },
    searchPresetStorageKey: {
      handler() {
        this.loadSavedSearchPresets()
      },
      immediate: true
    }
  },
  mounted() {
    this.treeLayout = this.registerTreeToolbar?.(this.$refs.toolbar, this.onTreeToggle)
    this.toolbarMedia = window.matchMedia('(max-width: 767px)')
    this.phoneMedia = window.matchMedia('(max-width: 767px) and (pointer: coarse)')
    // Fit the panels before the next frame. ResizeObserver also handles
    // container-only changes such as dragging the asset tree.
    window.addEventListener('resize', this.onWindowResize)
    this.$nextTick(this.updateSearchLayout)
    if (typeof ResizeObserver !== 'undefined') {
      this.toolbarResizeObserver = new ResizeObserver(this.scheduleSearchLayout)
      this.observeToolbarLayout()
    }
    if (!this.hasSearch) {
      this.completeInitialization()
    }
  },
  activated() {
    this.scheduleSearchLayout()
  },
  deactivated() {
    this.releaseSidebarFit()
  },
  beforeUnmount() {
    this.releaseSidebarFit()
    this.treeLayout?.release()
    window.removeEventListener('resize', this.onWindowResize)
    this.toolbarResizeObserver?.disconnect()
    cancelAnimationFrame(this.toolbarResizeFrame)
  },
  updated() {
    this.observeToolbarLayout()
    this.scheduleSearchLayout()
  },
  methods: {
    releaseSidebarFit() {
      this.stopSidebarFit?.()
      this.stopSidebarFit = null
    },
    fitListPanels(toolbar, minToolbarWidth) {
      // Only active page lists own the main navigation, never embedded tables.
      const container = this.treeLayout?.container || toolbar
      if (
        !this.fitSidebarToContent ||
        !toolbar.closest('.list-table')?.hasAttribute('data-list-layout') ||
        toolbar.closest('.el-dialog, .el-drawer, .page.drawer')
      ) {
        return false
      }

      const treeWidth = this.treeLayout?.expandedWidth() || 0
      const preferredWidth = minToolbarWidth + treeWidth
      if (!this.stopSidebarFit || this.sidebarFitWidth !== preferredWidth) {
        const device = this.$store.state.app.device
        this.sidebarFitWidth = preferredWidth
        this.stopSidebarFit = this.fitSidebarToContent(container, preferredWidth, { list: true })
        if (device !== this.$store.state.app.device) return true
      }
      return this.treeLayout?.fit(treeWidth > 0 && container.clientWidth <= preferredWidth)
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
    async onTreeToggle() {
      const { toolbar, search } = this.$refs
      const input = this.$refs.autoDataSearch?.$el
      const before = input?.getBoundingClientRect()
      // Wait for v-show and the teleported toggle, then fit the tools before paint.
      await this.$nextTick()
      this.updateSearchLayout()
      if (!before?.width || !this.iHasLeftActions || this.phoneMedia.matches) return
      await this.$nextTick()
      if (!toolbar?.isConnected || !toolbar.classList.contains('single-search-row')) return
      const after = input.getBoundingClientRect()
      const offset = before.left - after.left
      if (
        Math.abs(offset) < 1 ||
        before.width !== after.width ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return
      }

      // Move the adjacent buttons with the input so they never cross it.
      const adjacent = toolbar.querySelector(offset < 0 ? '.left-side' : '.right-side')
      for (const element of [search, adjacent]) {
        element?.animate([{ transform: `translateX(${offset}px)` }, { transform: 'none' }], {
          duration: 150,
          easing: 'ease-out'
        })
      }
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
      const input = this.$refs.autoDataSearch?.$el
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
      const gap = parseFloat(style.getPropertyValue('--data-actions-gap'))
      const toolSize = parseFloat(style.getPropertyValue('--table-tool-size'))
      const width = toolbar.getBoundingClientRect().width
      const searchGap = parseFloat(getComputedStyle(search).columnGap) || 0

      // Refresh stays visible. Give filters and settings priority over import/export.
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
      // Leave room for the field, operator and both search buttons on a single row.
      this.compactActions = !!fitTools && !this.phoneMedia.matches && width < 500
      const searchWidth = parseFloat(style.getPropertyValue('--table-search-width'))
      const refreshWidth = hasRefresh ? toolSize + gap : 0
      const compactWidth = refreshWidth + (secondary.length ? toolSize + gap : 0)
      if (!fitTools || this.phoneMedia.matches) {
        this.releaseSidebarFit()
      }
      if (rightTools && (fitTools ? this.phoneMedia : this.toolbarMedia).matches) {
        this.toolbarMode = 'stacked'
        this.compactTools = true
        if (!fitTools) {
          this.setOverflowTools(secondary)
          return
        }
        // The second row can use the full width unless it shares the tree toggle.
        const toggle =
          !this.iHasLeftActions &&
          toolbarChildren.find((child) => child.classList.contains('tree-toggle-host'))
        const minSearch = parseFloat(style.getPropertyValue('--table-search-min-width'))
        const free = width - minSearch - (toggle ? outerWidth(toggle) : 0) - refreshWidth
        const slots = Math.floor(free / (toolSize + gap))
        const first = ['quickFilter', 'actionSetting'].filter((name) => secondary.includes(name))
        const ordered = [...first, ...secondary.filter((name) => !first.includes(name))]
        // Only reserve a slot for More if there are hidden actions.
        this.setOverflowTools(slots >= ordered.length ? [] : ordered.slice(Math.max(0, slots - 1)))
        return
      }
      if (!fitTools) {
        this.compactTools = false
        this.toolbarMode = width < 660 ? 'narrow' : 'full'
        this.setOverflowTools([])
        return
      }

      const right = rightTools?.$el
      const leading = toolbarChildren.filter((child) => child !== search && child !== right)
      const leadingWidth =
        leading.reduce((sum, child) => sum + outerWidth(child), 0) +
        gap * Math.max(0, leading.length - 1)
      const searchChildren = visibleChildren(search)
      const toolsWidth =
        (right?.getBoundingClientRect().width || 0) +
        searchChildren
          .filter((child) => child !== input)
          .reduce((sum, child) => sum + outerWidth(child), 0) +
        searchGap * (searchChildren.length - 1) +
        (right ? gap : 0)
      // Measure the complete toolset so hiding buttons cannot make them reappear.
      const key = [this.hasQuickFilter && this.quickFilterLabel, hasRefresh, ...secondary].join('|')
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
      const minWidth = (left ? outerWidth(left) : 0) + clearance + searchWidth + this.fullToolsWidth
      if (this.fitListPanels(toolbar, minWidth)) {
        this.$nextTick(this.updateSearchLayout)
        return
      }
      const searchOffset = !this.iHasLeftActions && leading.length ? clearance + gap : clearance
      const toolSpace = width - leadingWidth - searchWidth - searchOffset
      this.compactTools = toolSpace < this.fullToolsWidth
      // Align to the right on wide screens. Only pin the input while the
      // trailing tools are being moved into More.
      this.toolbarMode = this.compactTools && toolSpace >= compactWidth ? 'pinned' : 'inline'
      if (!this.compactTools) {
        this.setOverflowTools([])
        return
      }

      // Once the full set no longer fits, reserve Refresh and More, then
      // keep as many of the higher-priority actions as the remaining space allows.
      let needed = compactWidth
      let visible = 0
      for (const name of secondary.slice(0, -1)) {
        const itemWidth = toolSize + (filters.includes(name) ? searchGap : gap)
        if (needed + itemWidth > toolSpace) break
        needed += itemWidth
        visible++
      }
      this.setOverflowTools(secondary.slice(visible))
    },
    completeInitialization() {
      if (this.initializationDone) {
        return
      }
      this.initializationDone = true
      this.$emit('done')
    },
    handleSearchReady() {
      this.completeInitialization()
    },
    focusSearch() {
      return this.$refs.autoDataSearch?.focusSearch()
    },
    closeNodeSearch() {
      return this.$refs.nodeSearch?.closePopover()
    },
    handleTagSearch(val) {
      this.tagSearchQuery = val || {}
      this.searchWithFilters()
    },
    handleTagConditionsChange(conditions) {
      this.tagConditions = conditions || []
    },
    handleDateChange(val) {
      this.datePick(val)
    },
    handleLabelSearch(val, selection) {
      if (!val || val.length === 0) {
        this.labelSearchQuery = {}
        this.labelConditions = []
        this.searchWithFilters()
        return
      }

      const selectedLabels = Array.isArray(selection)
        ? selection
        : val.split(',').map((label) => {
            const separatorIndex = label.lastIndexOf(':')
            return [label.slice(0, separatorIndex), label.slice(separatorIndex + 1)]
          })
      this.labelSearchQuery = { labels: val }
      this.labelConditions = selectedLabels.map(([key, value]) => {
        const displayValue =
          value === '*'
            ? `${this.$t('LabelFilterKeyLabel')} ${key}`
            : `${this.$t('LabelFilterKeyLabel')} ${key}/${this.$t(
                'LabelFilterValueLabel'
              )} ${value}`
        return {
          id: `label:${key}:${value}`,
          source: 'label',
          displayKey: this.$t('Label'),
          displayValue,
          value: `${key}:${value}`,
          title: `${this.$t('Label')}: ${displayValue}`
        }
      })
      this.searchWithFilters()
    },
    handleNodeSearch(val, snapshot) {
      this.nodeSearchQuery = val || {}
      this.nodeSelectionSnapshot = snapshot || null
      this.nodeCondition = snapshot
        ? {
            id: 'node',
            source: 'node',
            displayKey: this.$t('NodeFilterConditionLabel'),
            displayValue: snapshot.label,
            title: `${this.$t('NodeFilterConditionLabel')}: ${snapshot.label}`
          }
        : null
      this.searchWithFilters()
    },
    searchWithFilters() {
      if (this.applyingSearchPreset) {
        return
      }
      this.searchTable({
        ...this.tagSearchQuery,
        ...this.labelSearchQuery,
        ...this.nodeSearchQuery
      })
    },
    handleActionsDone(actions) {
      this.iHasLeftActions = actions.filter((i) => i && i.has !== false).length > 0
    },
    removeSearchCondition(condition) {
      if (this.isEditingTagCondition(condition)) {
        this.cancelTagConditionEdit()
      }
      if (condition.source === 'tag') {
        this.$refs.autoDataSearch?.removeCondition(condition.conditionKey || condition.key)
      } else if (condition.source === 'label') {
        this.$refs.labelSearch?.removeLabel(condition.value)
      } else if (condition.source === 'node') {
        this.$refs.nodeSearch?.clearSelection()
      }
    },
    isEditingTagCondition(condition) {
      return (
        condition.source === 'tag' &&
        this.editingTagConditionKey === (condition.conditionKey || condition.key)
      )
    },
    startEditingTagCondition(condition) {
      if (condition.source !== 'tag' || this.isEditingTagCondition(condition)) {
        return
      }

      const conditionKey = condition.conditionKey || condition.key
      const config = this.$refs.autoDataSearch?.getConditionEditorConfig(conditionKey)
      if (!config) {
        return
      }

      this.hoveredTagValueId = ''
      this.editingTagConditionKey = conditionKey
      this.conditionEditorConfig = config
      this.conditionEditorValue = Array.isArray(config.value) ? [...config.value] : config.value
      this.$nextTick(() => {
        const editor = this.$el?.querySelector('.condition-chip.is-editing')
        const input = editor?.querySelector('input')
        if (config.type === 'select') {
          input?.focus()
          editor?.querySelector('.el-select__wrapper')?.click()
        } else {
          input?.focus()
          input?.select()
        }
      })
    },
    commitTagConditionEdit() {
      if (!this.editingTagConditionKey) {
        return
      }
      const updated = this.$refs.autoDataSearch?.updateConditionValue(
        this.editingTagConditionKey,
        this.conditionEditorValue
      )
      if (!updated) {
        this.cancelTagConditionEdit()
        return
      }
      this.cancelTagConditionEdit()
    },
    handleConditionEditorEnter(event) {
      if (event?.isComposing || event?.keyCode === 229) {
        return
      }
      event.preventDefault()
      this.commitTagConditionEdit()
    },
    cancelTagConditionEdit() {
      this.editingTagConditionKey = ''
      this.conditionEditorValue = ''
      this.conditionEditorConfig = {
        type: 'text',
        multiple: false,
        options: []
      }
    },
    handleConditionSelectChange() {
      if (!this.conditionEditorConfig.multiple) {
        this.commitTagConditionEdit()
      }
    },
    isConditionEditorOptionSelected(value) {
      const selectedValues = Array.isArray(this.conditionEditorValue)
        ? this.conditionEditorValue
        : [this.conditionEditorValue]
      return selectedValues.some((item) => String(item) === String(value))
    },
    isConditionValueHovered(condition) {
      return condition.source === 'tag' && this.hoveredTagValueId === condition.id
    },
    handleConditionValueHover(condition, hovered) {
      if (condition.source !== 'tag') {
        return
      }
      this.hoveredTagValueId = hovered ? condition.id : ''
    },
    handleConditionSelectVisibleChange(visible) {
      if (visible) {
        return
      }
      if (this.conditionEditorConfig.multiple) {
        this.commitTagConditionEdit()
      } else {
        this.cancelTagConditionEdit()
      }
    },
    clearAllSearchConditions() {
      this.cancelTagConditionEdit()
      this.$refs.autoDataSearch?.clearConditions()
      this.$refs.labelSearch?.clearSelection()
      this.$refs.nodeSearch?.clearSelection()
    },
    getSearchPresetPayload() {
      return {
        tagConditions: _.cloneDeep(this.tagConditions),
        tagSearchQuery: _.cloneDeep(this.tagSearchQuery),
        labelSelection: this.$refs.labelSearch?.getSelectionSnapshot?.() || [],
        nodeSelection: _.cloneDeep(this.nodeSelectionSnapshot)
      }
    },
    getConditionOperator(condition) {
      let operator = condition?.operator
      const values = String(condition?.value || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
      if (condition?.key?.startsWith('search') && values.length <= 1) {
        operator = 'icontains'
      }
      return operator
    },
    getConditionOperatorLabel(condition) {
      const operator = this.getConditionOperator(condition)
      const labels = {
        exact: this.$t('SearchOperatorEquals'),
        icontains: this.$t('SearchOperatorContains'),
        startswith: this.$t('SearchOperatorStartsWith'),
        icontains_any: this.$t('SearchOperatorContainsAny'),
        icontains_all: this.$t('SearchOperatorContainsAll'),
        in: this.$t('SearchOperatorEqualsAny')
      }
      return labels[operator] || ''
    },
    getTagConditionTitle(condition, preset) {
      const baseLabel =
        condition?.label ||
        (condition?.key?.startsWith('search') ? this.$t('Search') : condition?.key || '')
      const operatorLabel = this.getConditionOperatorLabel(condition)
      const label = operatorLabel ? `${baseLabel} ${operatorLabel}`.trim() : baseLabel
      let value =
        condition?.valueLabel !== '' && condition?.valueLabel != null
          ? condition.valueLabel
          : condition?.value

      if ((value === '' || value == null) && preset?.tagSearchQuery) {
        const queryKey = Object.keys(preset.tagSearchQuery).find((key) => {
          return (
            key === condition?.key ||
            key.replace(/__(?:exact|icontains|icontains_any|icontains_all|in)$/, '') ===
              condition?.key
          )
        })
        value = queryKey ? preset.tagSearchQuery[queryKey] : value
      }

      if (value === '' || value == null) {
        return label
      }
      return label ? `${label}: ${value}` : String(value)
    },
    getSearchPresetConditionTitles(preset) {
      const tagTitles = (preset?.tagConditions || [])
        .map((condition) => this.getTagConditionTitle(condition, preset))
        .filter(Boolean)
      const labelTitles = (preset?.labelSelection || []).map((selection) => {
        if (!Array.isArray(selection)) {
          return `${this.$t('Label')}: ${selection}`
        }
        const [key, value] = selection
        const displayValue = value === '*' ? this.$t('LabelFilterAllValues') : value
        return `${key}: ${displayValue}`
      })
      const nodeTitles = preset?.nodeSelection?.label
        ? [`${this.$t('NodeFilterConditionLabel')}: ${preset.nodeSelection.label}`]
        : []

      return [...tagTitles, ...labelTitles, ...nodeTitles]
    },
    getSearchPresetSummary(preset) {
      if (preset?.summary) {
        return preset.summary
      }
      return this.getSearchPresetConditionTitles(preset).join(' · ')
    },
    getSearchPresetDisplayTitle(preset) {
      const conditionTitles = this.getSearchPresetConditionTitles(preset)
      if (conditionTitles.length) {
        return conditionTitles.join('\n')
      }

      const summary = this.getSearchPresetSummary(preset)
      return summary && summary !== preset.name
        ? summary
            .split(/\s*·\s*/)
            .filter(Boolean)
            .join('\n')
        : ''
    },
    handlePresetSaveShow() {
      this.presetName = ''
      this.$nextTick(() => this.$refs.presetNameInput?.focus())
    },
    saveSearchPreset() {
      const payload = this.getSearchPresetPayload()
      const summary = this.getSearchPresetSummary(payload)
      const name = this.presetName.trim()
      if (!name) {
        return
      }
      const existing = this.savedSearchPresets.find((preset) => preset.name === name)
      const preset = {
        id: existing?.id || `${Date.now()}`,
        name,
        ...payload,
        summary
      }
      this.savedSearchPresets = [
        preset,
        ...this.savedSearchPresets.filter((item) => item.id !== preset.id)
      ]
      this.persistSearchPresets()
      this.presetSaveVisible = false
      this.presetName = ''
    },
    async applySearchPreset(preset) {
      this.searchHistoryVisible = false
      this.applyingSearchPreset = true
      this.$refs.autoDataSearch?.applyConditions(preset.tagConditions || [])
      this.$refs.labelSearch?.applySelectionSnapshot(preset.labelSelection || [])
      await this.$refs.nodeSearch?.applySelectionSnapshot(preset.nodeSelection)
      await this.$nextTick()
      this.applyingSearchPreset = false
      this.searchWithFilters()
    },
    removeSearchPreset(id) {
      this.savedSearchPresets = this.savedSearchPresets.filter((preset) => preset.id !== id)
      this.persistSearchPresets()
    },
    loadSavedSearchPresets() {
      const storage = new ObjectLocalStorage('tableSearchPresets')
      const presets = storage.get(this.searchPresetStorageKey, [])
      this.savedSearchPresets = Array.isArray(presets) ? presets : []
    },
    persistSearchPresets() {
      const storage = new ObjectLocalStorage('tableSearchPresets')
      storage.set(this.searchPresetStorageKey, this.savedSearchPresets)
    }
  }
}
</script>

<style lang="scss" scoped>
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
      flex: 0 1 var(--table-search-width);
      box-sizing: border-box;
      width: var(--table-search-width);
      height: var(--table-tool-size);
      min-height: var(--table-tool-size);
      min-width: var(--table-search-min-width);
      max-width: var(--table-search-width);
      font-size: 13px;
      border: 0;
      background: var(--panel-background-color, #fff);
      border-radius: var(--list-corner-radius, 4px);
      overflow: hidden;
      outline: none;
      box-shadow: none;
      transition: none;

      :deep(.filter-field) {
        border-radius: inherit;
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

    // 搜索和日期排在弹性占位之前，筛选图标紧邻右侧工具按钮。
    &::before {
      content: '';
      flex-grow: 1;
    }

    .search-primary,
    .search-history-button {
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
  --table-tool-size: 28px;
  --table-search-width: 280px;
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

  .left-side,
  :deep(.tree-toggle-host) {
    --table-tool-size: 30px;
  }

  // Give search the remaining space immediately. Using its previous width as
  // the flex basis would push the tools onto another line for one frame.
  .search:not(.has-extra-filters):has(> .action-search) {
    flex: 1 1 0;
  }

  // A desktop window stays on one row, even at phone-sized widths.
  &.single-search-row {
    container: list-toolbar / inline-size;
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

  .filter-label {
    display: none;
  }

  // Icon-only button: the count sits on the icon's corner.
  .quick-filter-toggle {
    position: relative;
  }

  .filter-count {
    position: absolute;
    top: 1px;
    right: 0;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    box-sizing: border-box;
    color: var(--el-color-white);
    background: var(--el-color-primary);
    border-radius: 7px;
    font-size: 10px;
    font-weight: 600;
    line-height: 14px;
    text-align: center;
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
      background-color: var(--el-fill-color-darker);
    }
  }

  &:not(.is-compact, .compact-tools) .quick-filter-toggle.table-tool-button {
    width: auto;
    padding: 0 8px;
    font-size: 12px;

    .svg-icon {
      font-size: var(--table-tool-icon-size);
    }

    .filter-label {
      display: inline;
      margin-left: 5px;
    }

    // With the label shown, the count follows it in line.
    .filter-count {
      position: static;
      min-width: 16px;
      height: 16px;
      margin-left: 5px;
      padding: 0 4px;
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      border-radius: 8px;
      line-height: 16px;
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

.table-action__toolbar.compact-tools {
  .search-primary {
    margin-right: 0;
  }
}

.table-action__toolbar:is(.pinned-search, .has-search-row) .search {
  .action-search:not(:has(~ .search-history-button)),
  .search-history-button {
    margin-right: auto;
  }
}

.table-action__toolbar.has-search-row {
  --data-actions-gap: 3px;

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
      min-width: min(var(--table-search-min-width), 100%);
      margin-left: 0;
    }
  }

  // Custom search slots and date ranges can wrap below the input.
  .search.has-extra-filters {
    flex-wrap: wrap;
  }

  // At 320px the list has 304px after page padding. Keep the field at 250px
  // and preserve the height of both touch targets.
  @media (max-width: 337px) {
    --data-actions-gap: 1px;

    .right-side :deep(.el-button) {
      width: 26px;
      min-width: 26px;
    }
  }
}

.condition-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);
  background-color: var(--panel-background-color, #fff);

  &__active,
  &__saved {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
  }

  &__title {
    margin-right: 2px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    flex: 0 0 auto;
  }

  &__action {
    height: auto;
    padding: 0 2px;
    color: var(--el-text-color-placeholder);
    font-family: inherit;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.4;
    border: 0;
    background: transparent;
    cursor: pointer;

    &:hover {
      color: var(--el-text-color-primary);
    }
  }
}

.condition-chip {
  height: 28px;
  padding: 0 8px;
  color: var(--el-text-color-regular);
  line-height: 26px;
  border-color: var(--el-border-color);
  background-color: transparent;
  max-width: min(480px, 100%);
  cursor: default;

  &.is-editing {
    max-width: min(560px, 100%);
    background-color: var(--el-fill-color-light);
  }

  :deep(.el-tag__content) {
    display: inline-flex;
    align-items: center;
    height: 100%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: inherit;
  }

  &:hover {
    color: var(--el-text-color-regular);
    border-color: var(--el-border-color);
    background-color: var(--el-fill-color-light);
  }

  :deep(.el-tag__close) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    margin-left: 6px;
    color: var(--el-text-color-primary) !important;
    font-size: 10px;
    border-radius: 50%;
    background-color: var(--el-fill-color-dark);

    &:hover {
      color: var(--el-text-color-primary) !important;
      background-color: var(--el-fill-color-darker);
    }
  }

  &__text {
    display: inline-flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__editor {
    display: inline-flex;
    align-items: center;
    min-width: 0;
    height: 100%;
  }

  &__key {
    color: var(--el-text-color-secondary);
    cursor: text;
    user-select: text;
  }

  &__operator {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    margin: 0 7px;
    padding: 3px 5px;
    color: var(--el-text-color-primary);
    font-size: 11px;
    font-weight: 500;
    line-height: 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background-color: var(--el-fill-color-light);
    box-shadow: inset 0 -1px 0 var(--el-border-color-lighter);
    cursor: default;
    flex: 0 0 auto;
  }

  &__value {
    display: inline-flex;
    align-items: center;
    color: var(--el-text-color-primary);
    user-select: text;

    &.is-editable {
      cursor: pointer;
    }
  }

  &__edit-icon {
    display: none;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    margin-left: 6px;
    color: var(--el-text-color-primary);
    font-size: 10px;
    border-radius: 50%;
    background-color: var(--el-fill-color-dark);
    flex: 0 0 auto;
  }

  &.is-value-hovered {
    :deep(.el-tag__close) {
      display: none;
    }

    .condition-chip__edit-icon {
      display: inline-flex;
    }
  }

  &__input,
  &__select {
    width: 180px;
    min-width: 90px;
    height: 24px;
  }

  :deep(.condition-chip__input .el-input__wrapper),
  :deep(.condition-chip__select .el-select__wrapper) {
    min-height: 24px;
    padding-top: 0;
    padding-bottom: 0;
    background-color: var(--panel-background-color, #fff);
    box-shadow: 0 0 0 1px var(--el-border-color) inset !important;
  }
}

.search-preset-editor {
  display: flex;
  align-items: center;
  gap: 8px;

  :deep(.el-input) {
    min-width: 0;
    flex: 1 1 auto;
  }

  :deep(.el-input__wrapper),
  :deep(.el-input__wrapper:hover),
  :deep(.el-input__wrapper.is-focus) {
    box-shadow: 0 0 0 1px var(--el-border-color) inset !important;
  }

  &__save {
    flex: 0 0 auto;
  }
}

.export-item {
  display: block;
  padding: 5px 20px;
}
</style>

<style lang="scss">
.search-history-popper {
  width: max-content !important;
  min-width: 110px !important;
  max-width: min(210px, calc(100vw - 32px)) !important;
  padding: 6px !important;

  .search-history-menu {
    width: max-content;
    min-width: 98px;
    max-width: min(198px, calc(100vw - 44px));
    max-height: min(300px, calc(100vh - 160px));
    overflow: auto;

    &__header {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      box-sizing: border-box;
      width: 100%;
      height: 32px;
      margin-bottom: 4px;
      padding: 0 8px;
      color: var(--el-text-color-placeholder);
      font-size: 12px;
      white-space: nowrap;
      border-bottom: 1px solid var(--el-border-color-lighter);
      background-color: var(--panel-background-color, #fff);
    }

    &__item {
      display: flex;
      align-items: center;
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      height: 34px;
      padding: 0 8px;
      color: var(--el-text-color-regular);
      border-radius: 3px;
      cursor: pointer;
      outline: none;

      &:hover,
      &:focus-visible {
        color: var(--el-text-color-primary);
        background-color: var(--el-fill-color-light);
      }

      &:hover .search-history-menu__delete,
      &:focus-within .search-history-menu__delete {
        opacity: 1;
      }
    }

    &__name {
      flex: 1 1 auto;
      min-width: 0;
      padding-right: 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__delete {
      position: sticky;
      right: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      min-width: 24px;
      height: 24px;
      margin-left: auto;
      padding: 0;
      color: var(--el-text-color-placeholder);
      border: 0;
      border-radius: 3px;
      background-color: inherit;
      cursor: pointer;
      opacity: 0;

      &:hover {
        color: var(--el-color-danger);
        background-color: var(--el-color-danger-light-9);
      }
    }
  }
}

.search-history-detail-popper {
  width: max-content;
  max-width: min(320px, calc(100vw - 32px)) !important;
  line-height: 1.5;
  text-align: left;
  white-space: pre-wrap !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.condition-chip-value-popper {
  .el-select-dropdown {
    width: max-content;
    min-width: 180px;
  }

  .el-select-dropdown__wrap {
    max-height: min(300px, calc(100vh - 160px));
  }

  .el-select-dropdown__list {
    min-height: 0;
    padding: 0;
  }

  .el-select-dropdown__item {
    width: max-content;
    min-width: 100%;
    height: 36px;
    padding: 0;
    color: var(--el-text-color-regular);
    font-weight: 400;
    line-height: normal;
    overflow: visible;

    &.is-selected {
      color: var(--el-text-color-regular);
      font-weight: 400;
      background-color: transparent;
    }

    &.is-hovering,
    &:hover,
    &:focus-visible {
      color: var(--el-text-color-regular);
      background-color: var(--el-fill-color-light);
      outline: none;
    }
  }

  &.el-select__popper .el-select-dropdown.is-multiple .el-select-dropdown__item.is-selected::after {
    display: none;
  }
}
</style>
