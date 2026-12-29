<template>
  <div
    class="auto-data-table"
    :style="{ '--trailing-actions-width': trailingActionsWidth }"
    @scroll.capture.passive="handleCellScroll"
  >
    <div class="auto-data-table__content">
      <DataTable
        v-bind="$attrs"
        v-if="!deferRows"
        :preparing-columns="loading"
        ref="dataTable"
        :config="iConfig"
        :preferences="preferences"
        :url="waitingForSort ? '' : iConfig.url"
        @sort-change="saveTableSort"
        @size-change="savePageSize"
        @column-auto-fit="handleColumnResize"
        @column-pin-toggle="toggleColumnPin"
        @filter-change="filterChange"
        @header-dragend="handleColumnResize"
        @loaded="handleLoaded"
        @error="finishInitialLayout"
      />
    </div>
    <ColumnSettingPopover
      ref="columnSettingPopover"
      :preferences="popoverColumns"
      :has-custom-settings="preferences.changed || pinnedColumnProps.length > 0"
      :order-locked="config.columnOrder === 'configured'"
      :pin-states="columnPinStates"
      :url="config.url"
      @close="renderPendingColumns.flush()"
      @column-move-to-top="moveColumnToTop"
      @column-pin-toggle="toggleColumnPin"
      @columns-update="handlePopoverColumnsChange"
    />
  </div>
</template>

<script>
import { getActionMeta, getFilterMeta, getOrderingMeta } from '@/api/common'
import DataTable from '@/components/Table/DataTable/index.vue'
import { newURL, replaceAllUUID } from '@/utils/common/index'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import Sortable from 'sortablejs'
import { TablePreferences } from './preferences'
import ColumnSettingPopover from './components/ColumnSettingPopover.vue'
import { getColumnHeaderFloorWidth, orderActionColumn, TableColumnsGenerator } from './utils'
import { CELL_SELECTOR, markClippedCells, updateCellOverflow } from './cell-overflow'
import { getPreferenceColumns, isColumnDraggable, reorderColumnsByHeader } from './column-order'
import { startColumnDrag } from './column-drag'
import {
  captureColumnScroll,
  fitPinnedColumns,
  fitTextColumnWidths,
  getRenderedColumnWidths,
  getSelectionColumnWidth,
  isColumnResizeEdge,
  releaseColumnScroll
} from './column-width'
import * as _ from 'lodash-es'
import { markRaw, toRaw } from 'vue'

// The single menu button must clear both cell insets, including the scrollbar.
const NARROW_ACTION_COLUMN_WIDTH = '60px'
const DEFAULT_HIDDEN_COLUMN_NAMES = new Set(['id'])
const MAX_PINNED_COLUMNS = 3

function canPinColumn({ prop, fixed, type }) {
  return !!prop && !fixed && prop !== 'actions' && !['selection', 'index', 'expand'].includes(type)
}

function isDefaultHiddenColumn(column) {
  const name = typeof column === 'object' ? column?.prop : column
  return DEFAULT_HIDDEN_COLUMN_NAMES.has(name)
}

export default {
  name: 'AutoDataTable',
  components: {
    DataTable,
    ColumnSettingPopover
  },
  emits: ['loaded'],
  inject: {
    getTreeColumnLayout: { default: null }
  },
  props: {
    deferRows: Boolean,
    config: {
      type: Object,
      default: () => ({})
    },
    excludedFilters: { type: Array, default: () => [] },
    singleChoiceFields: { type: Array, default: () => [] },
    filterTable: {
      type: Function,
      default: () => ({})
    },
    getTableMetadata: {
      type: Function,
      default: null
    }
  },
  data() {
    return {
      loading: true,
      method: 'get',
      meta: {},
      // Start the data request while OPTIONS is in flight. Columns are filled
      // in on the same DataTable instance, preserving its request and rows.
      iConfig: { ...this.config, columns: [] },
      autoConfig: {},
      cleanedColumnsShow: {},
      renderPendingColumns: _.debounce(
        () => this.renderVisibleColumns({ visibilityOnly: true }),
        32
      ),
      totalColumns: [],
      popoverColumns: {
        totalColumnsList: [],
        minCols: [],
        currentCols: [],
        defaultCols: [],
        order: []
      },
      isDeactivated: false,
      sortable: null,
      columnResizeObserver: null,
      columnResizeFrame: null,
      cellOverflowFrame: null,
      columnContainerWidth: 0,
      treeColumnLayout: null,
      pinningMediaQuery: null,
      pinningDisabled: typeof window !== 'undefined' ? window.innerWidth < 992 : false,
      naturalColumnWidths: {},
      preferences: null,
      columnPinStorage: null,
      pinnedColumnProps: [],
      columnConfigVersion: 0,
      columnConfigPending: false,
      inited: false
    }
  },
  computed: {
    // A saved sort needs to be checked against the generated columns before
    // the first request. Other lists still load rows and metadata in parallel.
    waitingForSort() {
      return !!this.preferences.sort && !this.iConfig.columns.length && this.columnConfigPending
    },
    resizedColumnWidths() {
      return this.preferences.widths
    },
    columnPinStates() {
      // Settings also offers pinning for fields not yet rendered in the header.
      const enabled = !this.pinningDisabled && this.config.hasColumnPinning !== false
      const pins = new Set(this.pinnedColumnProps)
      return Object.fromEntries(
        this.totalColumns.map((column) => {
          const { prop } = column
          const allowed = enabled && canPinColumn(column)
          const pinned = allowed && pins.has(prop)
          const visible = allowed && (pinned || pins.size < MAX_PINNED_COLUMNS)
          return [prop, { pinned, visible }]
        })
      )
    },
    trailingActionsWidth() {
      const last = this.iConfig.columns.at(-1)
      return last?.prop === 'actions' && last.fixed === 'right' ? last.width : '0px'
    },
    tableColumnsStorage() {
      // Some lists assign their URL after mounting; wait for their real identity.
      if (!this.config.name && !this.config.url) return null
      let tableName = this.config.name || this.$route.name + '_' + newURL(this.config.url).pathname
      tableName = replaceAllUUID(tableName)
      return new ObjectLocalStorage('tableColumns', tableName)
    },
    columnOrderStorage() {
      // Keep tableColumns compatible with the consumers that read only visible
      // fields. Remember hidden slots independently, under the same table key.
      const storage = this.tableColumnsStorage
      return storage && new ObjectLocalStorage('tableColumnOrder', storage.attr)
    },
    sourceConfig() {
      // Snapshot editable settings without cloning Vue component definitions
      // or potentially large static data. In-place settings edits remain visible.
      return _.cloneDeepWith(this.config, (value, key) => {
        if (key === 'formatter' || key === 'totalData') {
          return toRaw(value)
        }
      })
    }
  },
  watch: {
    deferRows(deferred) {
      if (!deferred) this.finishInitialLayout()
    },
    pinningDisabled() {
      this.refreshPinningAvailability()
      this.scheduleColumnFit()
    },
    sourceConfig(next, previous) {
      if (this.isDeactivated || !next.url) {
        return
      }
      const resourceChanged = next.url.split(/[?#]/, 1)[0] !== previous?.url?.split(/[?#]/, 1)[0]
      // Restoring a header filter needs the generated columns before the
      // first row request. Keep the initial query current while it settles.
      if (this.deferRows && !resourceChanged) {
        this.iConfig = { ...this.iConfig, url: next.url, extraQuery: next.extraQuery }
        return
      }
      if (!this.inited) {
        this.iConfig = { ...next, columns: this.iConfig.columns }
        // The resource can arrive late or change before the first OPTIONS
        // finishes. Start a new column version to ignore the stale response.
        if (resourceChanged) {
          return this.optionUrlMetaAndGenCols()
        }
        // Search initialization can resolve saved filters while OPTIONS is
        // pending. Replace the speculative request before revealing its rows.
        if (next.url === previous.url && !_.isEqual(next.extraQuery, previous.extraQuery)) {
          this.$nextTick(() => this.$refs.dataTable?.getList())
        }
        return
      }
      const { url: nextUrl, ...nextOptions } = next
      const { url: previousUrl, ...previousOptions } = previous
      const urlChanged = nextUrl !== previousUrl
      const configChanged = !_.isEqual(nextOptions, previousOptions)
      if (!urlChanged && !configChanged) {
        return
      }

      // ListTable metadata is scoped to the resource path, not its filters.
      // Selecting a node must retain column/component identity and fitted widths.
      if (
        urlChanged &&
        !configChanged &&
        !this.columnConfigPending &&
        this.getTableMetadata &&
        !resourceChanged
      ) {
        this.iConfig.url = nextUrl
        return
      }

      return this.optionUrlMetaAndGenCols({ reload: !urlChanged })
    }
  },
  created() {
    this.optionUrlMetaAndGenCols()
  },
  mounted() {
    this.initPinningMediaQuery()
    if (typeof ResizeObserver === 'undefined') {
      return
    }
    this.columnResizeObserver = new ResizeObserver(([entry]) => {
      if (this.isDeactivated || !this.$el.isConnected) {
        return
      }
      const width = Math.round(entry?.contentRect.width || 0)
      if (!width) return
      if (this.loading) this.finishInitialLayout()
      // Keep the columns stable when only the tree visibility changes.
      const layout = this.getTreeColumnLayout?.(this.$el)
      if (layout && layout === this.treeColumnLayout?.key) {
        if (this.pinnedColumnProps.length) this.scheduleColumnFit(width)
        return
      }
      if (!layout && !this.treeColumnLayout && width === this.columnContainerWidth) return
      this.treeColumnLayout = layout ? { key: layout, width: 0 } : null
      this.columnContainerWidth = width
      this.scheduleColumnFit(width)
    })
    this.columnResizeObserver.observe(this.$el)
    this.initializeStaticColumnWidths()
  },
  beforeUnmount() {
    this.columnConfigVersion += 1
    this.renderPendingColumns.cancel()
    if (this.pinningMediaQuery) {
      if (typeof this.pinningMediaQuery.removeEventListener === 'function') {
        this.pinningMediaQuery.removeEventListener('change', this.handlePinningMediaChange)
      } else {
        this.pinningMediaQuery.removeListener(this.handlePinningMediaChange)
      }
    }
    this.columnResizeObserver?.disconnect()
    this.cancelColumnFit()
    cancelAnimationFrame(this.cellOverflowFrame)
    this.destroyColumnDraggable()
  },
  updated() {
    this.$nextTick(() => this.setColumnDraggable())
    this.scheduleCellOverflowMarks()
  },
  deactivated() {
    this.isDeactivated = true
    this.renderPendingColumns.flush()
    this.cancelColumnFit()
    this.destroyColumnDraggable()
  },
  activated() {
    this.isDeactivated = false
    this.$nextTick(() => {
      this.setColumnDraggable()
      this.scheduleColumnFit()
      this.scheduleCellOverflowMarks()
    })
  },
  methods: {
    // OPTIONS and the first page race. Measure the real cells under the
    // preview, then expose the header and body together at their final widths.
    async finishInitialLayout() {
      if (!this.loading || this.columnConfigPending || this.deferRows) return
      await this.$nextTick()
      const table = this.$refs.dataTable?.dataTable
      if (!table || table.tableLoading || !this.$el?.clientWidth || this.columnConfigPending) return
      this.cancelColumnFit()
      this.fitColumnsToContainer()
      await this.$nextTick()
      if (
        !this.loading ||
        this.$refs.dataTable?.dataTable !== table ||
        table.tableLoading ||
        this.columnConfigPending
      ) {
        return
      }
      table.$refs.table?.doLayout()
      this.loading = false
      this.setColumnDraggable()
    },
    handleLoaded(payload) {
      this.$emit('loaded', payload)
      this.finishInitialLayout()
      this.$nextTick(() => {
        // Keep column positions when filtering or paging, even for no matches.
        this.scheduleCellOverflowMarks()
      })
    },
    scheduleCellOverflowMarks() {
      // Column fitting renders new widths a frame later, so measure after it.
      cancelAnimationFrame(this.cellOverflowFrame)
      this.cellOverflowFrame = requestAnimationFrame(() => {
        this.cellOverflowFrame = requestAnimationFrame(() => {
          this.cellOverflowFrame = null
          if (!this.isDeactivated && this.$el?.isConnected) markClippedCells(this.$el)
        })
      })
    },
    handleCellScroll(event) {
      const target = event.target
      if (target?.matches?.(CELL_SELECTOR)) updateCellOverflow(target)
      else if (target?.classList?.contains('el-scrollbar__wrap')) releaseColumnScroll(target)
    },
    handleColumnResize(width, previousWidth, column, event) {
      // Element Plus also emits dragend on a click without a resize.
      if (!column.property || Math.abs(width - previousWidth) < 1) {
        return
      }
      this.resizedColumnWidths[column.property] = width
      this.preferences.save()
      // A manual drag should settle exactly where the preview stopped. Re-fitting
      // all columns here would move other dividers, including pinned ones.
      if (event && this.iConfig.tableAttrs?.fit === false) {
        this.commitColumnWidths(
          this.iConfig.columns.map((col) =>
            col.prop === column.property ? { ...col, width: `${width}px` } : col
          )
        )
        return
      }
      this.scheduleColumnFit()
    },
    saveTableSort({ prop, order }) {
      this.preferences.sort = order ? { prop, order } : null
      this.preferences.save()
    },
    savePageSize(size) {
      if (!this.preferences.saveSize || size === this.preferences.pageSize) return
      this.preferences.pageSize = size
      this.preferences.save()
    },
    initPinningMediaQuery() {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return
      }
      this.pinningMediaQuery = window.matchMedia('(max-width: 991px)')
      this.pinningDisabled = this.pinningMediaQuery.matches
      if (typeof this.pinningMediaQuery.addEventListener === 'function') {
        this.pinningMediaQuery.addEventListener('change', this.handlePinningMediaChange)
      } else {
        this.pinningMediaQuery.addListener(this.handlePinningMediaChange)
      }
    },
    handlePinningMediaChange(event) {
      this.pinningDisabled = event.matches
    },
    scheduleColumnFit(containerWidth) {
      this.cancelColumnFit()
      if (this.isDeactivated || !this.$el?.isConnected) {
        return
      }
      this.columnResizeFrame = requestAnimationFrame(() => {
        this.columnResizeFrame = null
        this.fitColumnsToContainer(undefined, containerWidth)
      })
    },
    cancelColumnFit() {
      if (!this.columnResizeFrame) {
        return
      }
      cancelAnimationFrame(this.columnResizeFrame)
      this.columnResizeFrame = null
    },
    initializeStaticColumnWidths(sourceColumns = this.iConfig.columns) {
      if (!Array.isArray(sourceColumns)) {
        return
      }

      const columns = sourceColumns.map((currentColumn) => {
        const col = { ...currentColumn }
        col.width = col.width || col.minWidth
        delete col.minWidth
        return col
      })

      this.naturalColumnWidths = Object.fromEntries(columns.map((item) => [item.prop, item.width]))
      const containerWidth = Math.floor(this.$el?.clientWidth || 0)
      if (containerWidth) {
        this.columnContainerWidth = containerWidth
      }
      this.fitColumnsToContainer(columns, containerWidth)
      // Newly shown cells can be wider than their configured widths. Measure them
      // after Vue mounts the columns, before the browser paints a temporary layout.
      this.$nextTick(() => {
        if (this.isDeactivated || !this.$el?.isConnected) return
        this.cancelColumnFit()
        this.fitColumnsToContainer()
      })
    },
    fitColumnsToContainer(sourceColumns = this.iConfig.columns, observedWidth = 0) {
      if (
        this.$el?.querySelector?.('.el-table[data-resizing-column]') ||
        !Array.isArray(sourceColumns) ||
        sourceColumns.length === 0 ||
        Object.keys(this.naturalColumnWidths).length === 0
      ) {
        return
      }

      const scrollViewport = this.$el?.querySelector('.el-table__body-wrapper .el-scrollbar__wrap')
      // Remember the inner viewport, excluding table borders. The spacer before
      // the pinned actions absorbs the extra room when the tree folds.
      const layout = this.treeColumnLayout
      if (layout && !layout.width) layout.width = scrollViewport?.clientWidth || 0
      const containerWidth =
        layout?.width || scrollViewport?.clientWidth || observedWidth || this.$el?.clientWidth
      if (!containerWidth) {
        this.commitColumnWidths(sourceColumns)
        return
      }

      const selectionWidth = this.iConfig.isTree
        ? 0
        : getSelectionColumnWidth(this.iConfig, this.$attrs)
      const availableWidth = Math.max(0, Math.floor(containerWidth - selectionWidth))

      const { contentWidths, headerWidths } = getRenderedColumnWidths(
        this.$el,
        sourceColumns,
        this.resizedColumnWidths
      )
      const minimums = {}
      const narrowView = window.innerWidth < 720
      const naturalColumns = sourceColumns.map((currentColumn) => {
        const col = { ...currentColumn }
        // Leave custom action cells and the resource picker's +/- controls intact.
        if (
          col.prop === 'actions' &&
          col.formatter?.name === 'ActionsFormatter' &&
          !col.hideHeaderLabel
        ) {
          col.actionsMenuOnly = narrowView
          if (narrowView) {
            col.width = NARROW_ACTION_COLUMN_WIDTH
            return col
          }
        }
        const naturalWidth = this.naturalColumnWidths[col.prop]
        const headerWidth = headerWidths[col.prop] || 0
        // Text can shrink, but the title and all its inline controls must still fit.
        minimums[col.prop] = Math.max(Number.parseFloat(naturalWidth) || 0, headerWidth)
        const savedWidth = this.resizedColumnWidths[col.prop]
        if (naturalWidth || savedWidth) {
          const pinnedWidth = col.pinState?.pinned && Number.parseFloat(col.width)
          const width =
            savedWidth || pinnedWidth
              ? Math.max(savedWidth || pinnedWidth, headerWidth)
              : Math.max(minimums[col.prop], contentWidths[col.prop] || 0)
          col.width = `${width}px`
          delete col.minWidth
        }
        return col
      })
      // The sidebar can change the live viewport without changing the layout key.
      fitPinnedColumns(
        naturalColumns,
        (scrollViewport?.clientWidth || containerWidth) - selectionWidth
      )
      // Before scrolling, a column may shrink to its header and rendered values.
      const floors = Object.fromEntries(
        naturalColumns.map((col) => [
          col.prop,
          Math.max(
            headerWidths[col.prop] || getColumnHeaderFloorWidth(col),
            contentWidths[col.prop] || 0
          )
        ])
      )
      const pixelWidths = fitTextColumnWidths(
        naturalColumns,
        minimums,
        this.resizedColumnWidths,
        availableWidth,
        floors
      )
      const naturalTotalWidth = pixelWidths.reduce((total, width) => total + width, 0)
      if (!naturalTotalWidth) {
        return
      }

      let flexibleColumnIndexes = naturalColumns
        .map((col, index) => ({ col, index }))
        .filter(
          ({ col }) =>
            col.prop !== 'actions' &&
            !col.fixed &&
            col.fitWidth !== false &&
            !this.resizedColumnWidths[col.prop]
        )
        .map(({ index }) => index)

      // Compact-only views (for example, id + actions) have no naturally flexible
      // column. Let the first data column absorb the empty space so the fixed-width
      // actions column still reaches the right edge of the table.
      if (naturalTotalWidth < availableWidth && flexibleColumnIndexes.length === 0) {
        const fallbackIndex = naturalColumns.findIndex(
          (col) => col.prop !== 'actions' && !col.fixed && !this.resizedColumnWidths[col.prop]
        )
        if (fallbackIndex !== -1) {
          flexibleColumnIndexes = [fallbackIndex]
        }
      }
      const flexibleColumnIndexSet = new Set(flexibleColumnIndexes)
      // Share spare space evenly after satisfying content widths. Proportional
      // scaling would keep giving the widest column the largest empty area.
      const extraWidth =
        flexibleColumnIndexes.length > 0
          ? Math.max(0, availableWidth - naturalTotalWidth) / flexibleColumnIndexes.length
          : 0
      const fittedColumns = naturalColumns.map((col, index) => {
        const isFlexible = flexibleColumnIndexSet.has(index)
        const width = Math.floor(pixelWidths[index] + (isFlexible ? extraWidth : 0))
        col.width = `${width}px`
        return col
      })

      if (flexibleColumnIndexes.length > 0) {
        const fittedTotalWidth = fittedColumns.reduce(
          (total, col) => total + (Number.parseFloat(col.width) || 0),
          0
        )
        const remainingWidth = Math.max(0, availableWidth - fittedTotalWidth)
        if (remainingWidth > 0) {
          const targetIndex = flexibleColumnIndexes[0]
          const targetWidth = Number.parseFloat(fittedColumns[targetIndex].width) || 0
          fittedColumns[targetIndex].width = `${targetWidth + remainingWidth}px`
        }
      }

      this.commitColumnWidths(fittedColumns)
    },
    commitColumnWidths(columns) {
      const currentByProp = new Map(this.iConfig.columns.map((column) => [column.prop, column]))
      // Preserve unchanged column objects so their formatter props stay stable.
      const nextColumns = columns.map((column) => {
        const current = currentByProp.get(column.prop)
        return current && _.isEqual(current, column) ? current : column
      })
      if (
        nextColumns.length === this.iConfig.columns.length &&
        nextColumns.every((column, index) => column === this.iConfig.columns[index])
      ) {
        return
      }

      this.iConfig = {
        ...this.iConfig,
        columns: nextColumns
      }
    },
    openColumnSetting(trigger) {
      this.$refs.columnSettingPopover?.open(trigger)
    },
    normalizeColumnNames(value, fallback = []) {
      const source = Array.isArray(value) ? value : Array.isArray(fallback) ? fallback : []
      // Default columns are ordered by the generator. Saved user order must
      // also apply to ID/name instead of moving those columns back to the front.
      const columns = source.filter((item) => item !== undefined && item !== null)
      if (this.config.columnOrder === 'configured') {
        const order = new Map(
          this.config.columns.map((column, index) => [
            typeof column === 'object' ? column.prop : column,
            index
          ])
        )
        const position = (column) =>
          order.get(typeof column === 'object' ? column.prop : column) ?? Infinity
        columns.sort((left, right) => position(left) - position(right))
      }
      return orderActionColumn(columns, this.config.actionsColumnPosition)
    },
    destroyColumnDraggable() {
      this._columnDrag?.cancel()
      this._columnDrag = null
      this.sortable?.destroy()
      this.sortable = null
    },
    setColumnDraggable() {
      if (this.isDeactivated || !this.$el?.isConnected) {
        return
      }
      if (this.config.columnOrder === 'configured') {
        this.destroyColumnDraggable()
        return
      }
      const el = this.$el.querySelector(
        '.el-table__header-wrapper thead tr, .el-table__body-header tr'
      )
      if (this.sortable?.el === el) {
        return
      }
      this.destroyColumnDraggable()
      if (!el) {
        return
      }

      this.sortable = markRaw(
        Sortable.create(el, {
          // Sortable handles the gesture and edge scrolling. Only Vue moves
          // columns, once the user releases the pointer.
          sort: false,
          forceFallback: true,
          fallbackOnBody: true,
          fallbackClass: 'table-column-drag-proxy',
          fallbackTolerance: 4,
          // Swiping the header scrolls the list. Only a touch hold starts reordering.
          delayOnTouchOnly: true,
          delay: 220,
          touchStartThreshold: 5,
          draggable: 'th.is-column-draggable-header',
          handle: 'th',
          filter: (event, cell) => {
            const control = event.target.closest(
              'button, .caret-wrapper, .el-table__column-filter-trigger'
            )
            return !!control || isColumnResizeEdge(event, cell)
          },
          preventOnFilter: false,
          onStart: ({ item, originalEvent }) => {
            this._columnDrag = startColumnDrag(item, originalEvent)
          },
          onEnd: ({ originalEvent }) => {
            const result = this._columnDrag?.finish(originalEvent)
            this._columnDrag = null
            if (result) this.applyDraggedColumnOrder(result.order, result.movedProp)
          }
        })
      )
    },
    moveColumnToTop(prop) {
      const { totalColumnsList, currentCols, order } = this.popoverColumns
      // Move within the full order, even if column settings currently filters the list.
      const columns = getPreferenceColumns(totalColumnsList, currentCols, order)
      const movable = columns.filter(isColumnDraggable).map((col) => col.prop)
      if (!movable.includes(prop)) return
      const first = [prop, ...movable.filter((name) => name !== prop)]
      const next = reorderColumnsByHeader(columns, first, prop)
      const shown = new Set(currentCols)
      if (next !== columns || !shown.has(prop)) {
        shown.add(prop)
        const names = next.map((col) => col.prop)
        this.handlePopoverColumnsChange({
          columns: names.filter((name) => shown.has(name)),
          order: names
        })
      }
      const viewport = this.$el.querySelector('.el-table__body-wrapper .el-scrollbar__wrap')
      if (viewport) viewport.scrollLeft = 0
    },
    applyDraggedColumnOrder(headerProps, movedProp) {
      const columns = reorderColumnsByHeader(this.iConfig.columns, headerProps, movedProp)
      if (columns === this.iConfig.columns) {
        return
      }
      const columnNames = columns.map((column) => column.prop)
      this.tableColumnsStorage?.set(columnNames)
      this.cleanedColumnsShow.show = columnNames
      this.popoverColumns.currentCols = columnNames
      this.iConfig = { ...this.iConfig, columns }
    },
    generateTotalColumns(filters) {
      const generator = new TableColumnsGenerator(this.config, this.meta, filters)
      this.totalColumns = generator.generateColumns()
      for (const column of this.totalColumns) {
        if (this.singleChoiceFields.includes(column.prop)) delete column.multiLookup
      }
      if (this.config.columnOrder === 'configured') {
        this.totalColumns = this.totalColumns.map((column) => ({ ...column, draggable: false }))
      }
      this.iConfig = {
        ...this.config,
        columns: [...this.totalColumns],
        tableAttrs: {
          fit: false,
          // Render the header and rows in one scrollport. Our fixed-layout CSS
          // still sizes the table from the explicit column widths.
          tableLayout: 'auto',
          ...this.config.tableAttrs
        }
      }
    },
    async optionUrlMetaAndGenCols({ reload = false } = {}) {
      this.renderPendingColumns.cancel()
      const key = this.tableColumnsStorage?.attr
      if (!this.preferences || this.preferences.key !== key) {
        this.preferences = new TablePreferences(key, this.config)
      }
      if (!this.config.url) {
        return this.finishInitialLayout()
      }
      const version = ++this.columnConfigVersion
      this.columnConfigPending = true
      const url =
        this.config.url.indexOf('?') === -1
          ? `${this.config.url}?display=1`
          : `${this.config.url}&display=1`

      /**
       * 原有代码无法正确的同步 storage 的原因是 currentOrder 总是在 totalColumns 之前进行的
       * 这导致在首次加载时，currentOrder总是为空数组，因为此时cleanedColumnsShow.show还未初始化
       */
      try {
        const data = this.getTableMetadata
          ? await this.getTableMetadata()
          : await this.$store.dispatch('common/getUrlMeta', { url })
        if (version !== this.columnConfigVersion) {
          return
        }
        const method = this.method.toUpperCase()
        const actionMeta = getActionMeta(data, method)
        const filters = getFilterMeta(data)
        const ordering = getOrderingMeta(data)
        this.meta = this.applyOrdering(actionMeta, ordering)

        // Some displayed columns (e.g. account.asset.platform) are added by
        // the view. Keep their query capabilities separate from GET fields.
        this.generateTotalColumns(_.omit(filters, this.excludedFilters || []))
        this.preferences.validateWidths(this.totalColumns)
        this.filterShowColumns({ reload })
        this.generatePopoverColumns()
      } catch (error) {
        this.$log.error('Error occur: ', error)
      } finally {
        if (version === this.columnConfigVersion) {
          this.columnConfigPending = false
          this.finishInitialLayout()
        }
      }
    },
    applyOrdering(actionMeta, ordering) {
      const meta = Object.fromEntries(
        Object.entries(actionMeta).map(([name, value]) => [name, { ...value }])
      )
      for (const { name } of ordering.fields || []) {
        if (name && meta[name]) {
          meta[name].order = true
        }
      }
      return meta
    },
    // 生成给子组件使用的TotalColList
    cleanColumnsShow(configShowColumnsNames = this.tableColumnsStorage?.get()) {
      const totalColumnsNames = this.totalColumns.map((obj) => obj.prop)
      // 默认列
      let defaultColumnsNames = _.get(this.iConfig, 'columnsShow.default', [])
      if (defaultColumnsNames.length === 0) {
        defaultColumnsNames = totalColumnsNames
      }
      defaultColumnsNames = defaultColumnsNames.filter((name) => !isDefaultHiddenColumn(name))

      // 最小列
      const minColumnsNames = _.get(this.iConfig, 'columnsShow.min', ['actions']).filter(
        (name) => !isDefaultHiddenColumn(name) && totalColumnsNames.includes(name)
      )

      // Compare the same effective defaults that restoring the list will apply.
      const resolveColumns = (value) => {
        const names = this.normalizeColumnNames(value, defaultColumnsNames)
        const visible = names.length ? names : totalColumnsNames
        return this.normalizeColumnNames(_.union(visible, minColumnsNames))
      }

      this.cleanedColumnsShow = {
        default: resolveColumns(defaultColumnsNames),
        show: resolveColumns(configShowColumnsNames),
        min: minColumnsNames,
        configShow: configShowColumnsNames
      }
      this.$log.debug('Cleaned columns show: ', this.cleanedColumnsShow)
    },
    filterShowColumns({ reload = false, visibilityOnly = false, columns } = {}) {
      this.cleanColumnsShow(columns)
      // Paint the checkboxes immediately and batch rapid toggles into one table layout.
      if (visibilityOnly) {
        this.renderPendingColumns()
        return
      }
      this.renderPendingColumns.cancel()
      this.renderVisibleColumns({ reload })
    },
    renderVisibleColumns({ reload = false, visibilityOnly = false } = {}) {
      const restoreScroll = visibilityOnly && captureColumnScroll(this.$el)
      const showFieldNames = this.normalizeColumnNames(this.cleanedColumnsShow.show)
      const showFields = this.totalColumns.filter((obj) => {
        return showFieldNames.indexOf(obj.prop) > -1
      })
      const sort = this.preferences.sort
      if (sort && !showFields.some((col) => col.prop === sort.prop && col.sortable)) {
        // Don't apply an invisible or obsolete ordering after a field is hidden.
        this.preferences.sort = null
        this.preferences.save()
        if (!this.columnConfigPending) reload = true
      }
      this.restoreColumnPins(showFields)
      const columns = this.orderingColumns(showFields).map((col) => ({
        ...col,
        pinOriginalFixed: col.fixed,
        pinState: {}
      }))
      this.refreshPinningAvailability(columns)
      // Publish the final fitted columns once, keeping the previous objects
      // available for reuse instead of replacing them before fitting widths.
      this.initializeStaticColumnWidths(columns)

      this.$nextTick(() => {
        // Apply the offset after the newly mounted columns have been measured.
        if (restoreScroll) this.$nextTick(restoreScroll)
        if (reload && this.$refs.dataTable) {
          this.$refs.dataTable.getList()
        }
        this.inited = true
        this.setColumnDraggable()
      })
    },
    orderingColumns(columns) {
      const cols = Array.isArray(this.config.columns) ? [...this.config.columns] : []
      const show = this.normalizeColumnNames(this.cleanedColumnsShow.show, cols)
      const ordering = (show || cols || []).map((item) => {
        let prop = item
        if (typeof item === 'object') {
          prop = item.prop
        }
        return prop
      })
      const sorted = _.sortBy(columns, (item) => {
        const i = ordering.indexOf(item.prop)
        item.order = i
        return i === -1 ? 999 : i
      })
      return [
        ...sorted.filter((item) => item.type === 'expand'),
        ...sorted.filter((item) => item.type === 'index'),
        ...sorted.filter((item) => !['expand', 'index'].includes(item.type))
      ]
    },
    restoreColumnPins(fields) {
      // Bind the preference to the rendered list, after its metadata has arrived.
      const key = this.tableColumnsStorage?.attr
      if (this.columnPinStorage?.attr !== key) {
        this.columnPinStorage = key ? new ObjectLocalStorage('tableColumnPins', key) : null
        const saved = this.columnPinStorage?.get()
        this.pinnedColumnProps = Array.isArray(saved) ? saved : []
      }
      if (!this.pinnedColumnProps.length) return
      const allowed = new Set(fields.filter(canPinColumn).map(({ prop }) => prop))
      this.pinnedColumnProps = [...new Set(this.pinnedColumnProps)]
        .filter((prop) => allowed.has(prop))
        .slice(0, MAX_PINNED_COLUMNS)
    },
    refreshPinningAvailability(columns = this.iConfig.columns) {
      // Narrow screens suspend sticky positioning without removing the saved pins.
      // Keep the reactive state read by the header slot when only visibility changes.
      for (const col of columns) {
        const state = this.columnPinStates[col.prop]
        col.fixed = state.pinned ? 'left' : col.pinOriginalFixed
        Object.assign(col.pinState, state)
      }
    },
    toggleColumnPin(prop) {
      // A click on a hidden field checks it immediately before requesting a pin.
      this.renderPendingColumns.flush()
      const column = this.iConfig.columns.find((item) => item.prop === prop)
      if (!column?.pinState?.visible) {
        return
      }

      const pinnedIndex = this.pinnedColumnProps.indexOf(prop)
      if (pinnedIndex !== -1) {
        this.pinnedColumnProps.splice(pinnedIndex, 1)
      } else {
        if (this.pinnedColumnProps.length >= MAX_PINNED_COLUMNS) {
          return
        }
        this.pinnedColumnProps.push(prop)
      }

      this.columnPinStorage?.set(this.pinnedColumnProps)
      this.refreshPinningAvailability()
      this.scheduleColumnFit()
    },
    generatePopoverColumns() {
      const order = this.columnOrderStorage?.get()
      this.popoverColumns = {
        totalColumnsList: this.normalizeColumnNames(this.totalColumns),
        currentCols: this.normalizeColumnNames(this.cleanedColumnsShow.show),
        defaultCols: this.cleanedColumnsShow.default,
        minCols: this.cleanedColumnsShow.min,
        order: Array.isArray(order) ? order : []
      }
    },
    handlePopoverColumnsChange({ columns, order, visibilityOnly }) {
      const reset = columns === null
      let reload = false
      if (reset) {
        const preferences = this.preferences
        if (preferences) {
          reload = !!preferences.sort || preferences.pageSize !== preferences.defaultSize
          preferences.reset()
        }
        columns = this.cleanedColumnsShow.default
        order = []
      }
      if (order) {
        this.popoverColumns.order = this.normalizeColumnNames(order)
        this.columnOrderStorage?.set(this.popoverColumns.order)
      }
      columns = this.normalizeColumnNames(columns, this.cleanedColumnsShow.default)
      this.tableColumnsStorage?.set(columns)
      if (this.columnPinStorage) {
        // Persist explicit hiding/reset before the debounced column render.
        const pins = reset ? [] : this.pinnedColumnProps.filter((prop) => columns.includes(prop))
        if (reset || pins.length !== this.pinnedColumnProps.length) {
          this.pinnedColumnProps = pins
          this.columnPinStorage.set(pins)
        }
      }
      this.filterShowColumns({ columns, visibilityOnly, reload })
      this.popoverColumns.currentCols = this.normalizeColumnNames(this.cleanedColumnsShow.show)
    },
    filterChange(filters) {
      const key = Object.keys(filters)[0]
      const values = filters[key]
      const multiple =
        values.length > 1 && this.totalColumns.find((col) => col.prop === key)?.multiLookup
      this.filterTable({ [key]: multiple ? values : values[0] })
    }
  }
}
</script>

<style lang="scss" scoped>
// Show only the insertion line, keeping the original header in place.
:global(.table-column-drag-proxy) {
  display: none !important;
}

:global(body.is-reordering-columns *) {
  cursor: grabbing !important;
}

.auto-data-table {
  width: 100%;
  min-width: 0;

  // Fill the space left by a narrower table before the trailing actions. An
  // unsized cell absorbs only the spare width, keeping every data column stable.
  :deep(.el-table--layout-auto .el-table__body-wrapper .el-scrollbar__wrap > .el-scrollbar__view) {
    min-width: calc(100% + var(--column-resize-scroll-offset, 0px));
  }

  :deep(.el-table--layout-auto .el-table__body) {
    min-width: 100%;
  }

  :deep(.el-table--layout-auto .el-table__body > :is(thead, tbody) > tr::after) {
    content: '';
    display: table-cell;
    position: sticky;
    right: var(--trailing-actions-width);
    background-color: inherit;
    border-bottom: var(--el-table-border);
  }

  :deep(.el-table--layout-auto .el-table__body .el-table-fixed-column--right:last-child) {
    left: calc(100% - var(--trailing-actions-width));
  }

  :deep(.el-table__header tr),
  :deep(.el-table__body-header tr) {
    cursor: pointer;
    user-select: none;
  }

  :deep(th.is-column-draggable-header.sortable-chosen) {
    cursor: grabbing;
  }

  // Element Plus sets the resize cursor on body.
  body[style*='cursor: col-resize'] & :deep(th) {
    cursor: col-resize;
  }

  // Headers always stay on one line. The column generator reserves enough width for
  // the complete label, and the table scrolls horizontally when the viewport is narrow.
  :deep(.el-table__header th .cell),
  :deep(.el-table__body-header th .cell) {
    height: auto;
    overflow: visible;
    line-height: 1.4;
    text-overflow: clip;
    white-space: nowrap;
  }

  :deep(.el-table__header th .cell > span),
  :deep(.el-table__body-header th .cell > span) {
    white-space: nowrap;
  }

  // Keep fitting values out of the scroll chain. Only cells measured as
  // clipped need their own horizontal scrollport inside the scrolling table.
  :deep(.el-table__body td.el-table__cell > .cell) {
    max-width: 100%;
    overflow: clip !important;
    line-height: 1.5;
    text-overflow: clip !important;
    white-space: nowrap !important;
  }

  :deep(.el-table__body td.el-table__cell .is-clipped) {
    overflow: auto hidden !important;
    text-overflow: clip;
    scrollbar-width: none;
    -ms-overflow-style: none;

    // Fade only the edges that hide content. Keep the ends of a fully
    // scrolled value and controls outside the scrollport readable.
    --cell-fade-size: min(28px, 25%);
    --cell-fade-left: 0px;
    --cell-fade-right: var(--cell-fade-size);
    --cell-fade: linear-gradient(
      to right,
      transparent,
      #000 var(--cell-fade-left),
      #000 calc(100% - var(--cell-fade-right)),
      transparent
    );
    -webkit-mask-image: var(--cell-fade);
    mask-image: var(--cell-fade);
  }

  :deep(.el-table__body td.el-table__cell .is-clipped.has-left-overflow) {
    --cell-fade-left: var(--cell-fade-size);
  }

  :deep(.el-table__body td.el-table__cell .is-clipped.is-scrolled-end) {
    --cell-fade-right: 0px;
  }

  :deep(.el-table__body td.el-table__cell .is-clipped::-webkit-scrollbar) {
    display: none;
  }

  :deep(.el-table__body td.el-table__cell .cell *) {
    white-space: nowrap !important;
    overflow-wrap: normal !important;
    word-break: normal !important;
  }

  :deep(
    .el-table__body
      td.el-table__cell
      .cell
      > :not(.label-container):not(.copyable):not(.truncate-content):not(.table-actions-formatter)
  ) {
    min-width: max-content;
    max-width: none !important;
  }

  :deep(.el-table__body td.custom-render-table-column .platform-td),
  :deep(.el-table__body td.custom-render-table-column .tag),
  :deep(.el-table__body td.custom-render-table-column .protocol-cell) {
    display: flex;
    flex-wrap: nowrap;
  }

  :deep(.el-table__body td.custom-render-table-column .tag > span),
  :deep(.el-table__body td.custom-render-table-column .el-tag) {
    max-width: none;
    overflow: visible;
    text-overflow: clip;
    white-space: nowrap;
  }

  :deep(.el-table__body td.custom-render-table-column .label-formatter-col) {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    padding-right: 0;
    overflow: hidden;
  }

  :deep(.el-table__body td.custom-render-table-column .label-container) {
    width: 100%;
    min-width: 0;
    max-width: 100%;
    height: 23px;
    min-height: 23px;
    flex-wrap: nowrap;
    justify-content: flex-start;
    overflow: hidden;
  }

  :deep(.el-table__body td.custom-render-table-column .label-wrapper) {
    display: flex;
    width: 100%;
    height: 23px;
    min-width: 0;
    max-width: 100%;
    flex-wrap: nowrap;
    align-items: center;
    overflow-x: auto;
    overflow-y: hidden;
    white-space: nowrap;
  }

  :deep(.el-table__body td.custom-render-table-column .label-container .tag-formatter) {
    max-width: none;
    overflow: visible;
    text-overflow: clip;
    white-space: nowrap;
  }
}
</style>
