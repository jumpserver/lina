<template>
  <section
    class="settings-list"
    :class="[
      $attrs.class,
      {
        'settings-list--danger': actionTone === 'danger',
        'settings-list--danger-selection': selectionTone === 'danger'
      }
    ]"
    :style="[$attrs.style, layoutStyle()]"
    :aria-label="$attrs['aria-label']"
    :aria-busy="busy || actionsPending"
  >
    <p v-if="error" class="settings-list__error" role="alert">{{ error }}</p>
    <header v-if="hasToolbar()" class="settings-list__header">
      <div v-if="hasToolbarActions()" class="settings-list__controls">
        <slot
          name="toolbar-actions"
          :selected-ids="selectedIds"
          :selected-items="selectedItems"
          :disabled="disabled"
          :pending="busy || actionsPending || pendingIds.length > 0"
          :run-action="actOnSelection"
        >
          <el-button
            v-if="selectable && batchActionLabel"
            :type="batchActionType"
            :disabled="busy || pendingIds.length > 0 || disabled || !selectedIds.length"
            :loading="actionLoading"
            @click="actOnSelection"
          >
            {{ batchActionText }}
          </el-button>
        </slot>
      </div>
      <div
        v-if="showSearch || showRefresh || $slots['toolbar-extra'] || $slots['search-actions']"
        class="settings-list__toolbar"
        :class="{ 'settings-list__toolbar--extended': $slots['search-actions'] }"
      >
        <slot name="toolbar-extra" :query="query" :pending="busy || actionsPending" />
        <el-input
          v-if="showSearch"
          v-model="query"
          :disabled="searchDisabled"
          clearable
          :placeholder="searchPlaceholder"
          :aria-label="messages.search || $t('Search')"
          @focus="searchFocused = true"
          @blur="searchFocused = false"
        />
        <slot
          name="search-actions"
          :query="query"
          :disabled="disabled"
          :pending="busy || actionsPending || pendingIds.length > 0"
          :loading="loading"
          :action-loading="actionLoading"
          :actions-pending="actionsPending"
        />
        <el-button
          v-if="showRefresh"
          class="settings-list__icon-button"
          :loading="loading"
          :disabled="busy || pendingIds.length > 0"
          v-button-tooltip="$t('Refresh')"
          :aria-label="$t('Refresh')"
          @click="refresh"
        >
          <template #icon><Icon icon="refresh" aria-hidden="true" /></template>
        </el-button>
      </div>
    </header>
    <div v-if="hasToolbar()" class="settings-list__divider" aria-hidden="true"><span /></div>
    <div
      ref="viewport"
      class="settings-list__viewport"
      :class="{ 'settings-list__viewport--paged': pagination && paginationTotal > pageSize }"
      @scroll="handleScroll"
    >
      <table ref="table" class="settings-list__table">
        <thead>
          <tr>
            <th v-if="selectable" class="settings-list__check" scope="col">
              <el-checkbox
                :model-value="allFilteredSelected"
                :indeterminate="someFilteredSelected"
                :disabled="loading || disabled || !selectableItems.length"
                :aria-disabled="selectionPending || undefined"
                :title="messages.selectAll || $t('SelectAll')"
                :aria-label="messages.selectAll || $t('SelectAll')"
                @click.capture="guardPendingSelection"
                @keydown.capture="guardPendingSelection"
                @change="selectFiltered"
              />
            </th>
            <th
              v-for="(column, index) in columns"
              :key="column.key"
              class="settings-list__cell"
              :class="index ? 'settings-list__secondary' : 'settings-list__primary'"
              :style="columnStyle(column, index)"
              scope="col"
            >
              {{ column.label }}
              <span v-if="!index && columns.length > 1" class="settings-list__mobile-column">
                /
                {{
                  columns
                    .slice(1)
                    .map((item) => item.label)
                    .join(' / ')
                }}
              </span>
            </th>
            <th v-if="hasRowActions()" class="settings-list__action" scope="col">
              <ActionColumnHeader />
            </th>
          </tr>
        </thead>
        <tbody class="settings-list__rows">
          <tr
            v-if="quickAdd"
            class="settings-list__quick-add-row"
            :class="{ 'is-disabled': quickAddDisabled }"
            @click="activateQuickAddRow"
          >
            <td v-if="selectable" class="settings-list__check" />
            <td class="settings-list__primary" :colspan="columns.length">
              <div class="settings-list__quick-add-content">
                <slot name="quick-add" :disabled="quickAddDisabled" :add="addItem">
                  <button
                    type="button"
                    class="settings-list__quick-add-trigger"
                    :disabled="quickAddDisabled"
                    @click="addItem"
                  >
                    <el-icon aria-hidden="true"><Plus /></el-icon>
                    <span>{{ quickAddLabel || $t('Add') }}</span>
                  </button>
                </slot>
              </div>
            </td>
            <td v-if="hasRowActions()" class="settings-list__action" />
          </tr>
          <tr
            v-for="row in filteredItems"
            :key="row.id"
            class="settings-list__row"
            :class="{
              'is-selected': selectedIds.includes(row.id),
              'is-disabled': loading || pendingIds.includes(row.id) || disabled || row.disabled,
              'is-readonly': !selectable
            }"
            :aria-busy="pendingIds.includes(row.id)"
            @click="handleRowClick(row, $event)"
          >
            <td v-if="selectable" class="settings-list__check">
              <el-checkbox
                :model-value="selectedIds.includes(row.id)"
                :disabled="loading || pendingIds.includes(row.id) || disabled || row.disabled"
                :aria-disabled="selectionPending || undefined"
                :aria-label="itemLabel(row.item)"
                @click.capture="guardPendingSelection"
                @keydown.capture="guardPendingSelection"
                @click.stop
                @change="toggleItem(row.id, $event)"
              />
            </td>
            <td
              v-for="(column, index) in columns"
              :key="column.key"
              class="settings-list__cell"
              :class="index ? 'settings-list__secondary' : 'settings-list__primary'"
              :style="columnStyle(column, index)"
            >
              <span
                v-if="index && column.mobileLabel !== false"
                class="settings-list__mobile-label"
                >{{ column.label }}</span
              >
              <slot
                :name="`cell-${column.key}`"
                :item="row.item"
                :value="cellValue(row.item, column)"
                :column="column"
                :id="row.id"
                :highlighted="highlightedIds.includes(row.id)"
              >
                <CellActions
                  v-if="column.key === 'name' && column.label === $t('Name')"
                  :value="cellText(row.item, column)"
                  copy
                />
                <span
                  v-else
                  :class="[
                    column.muted ? 'settings-list__description' : 'settings-list__label',
                    {
                      'settings-list__label--highlighted': !index && highlightedIds.includes(row.id)
                    }
                  ]"
                  v-button-tooltip.verbatim="cellText(row.item, column)"
                  >{{ cellText(row.item, column) }}</span
                >
              </slot>
            </td>
            <td v-if="hasRowActions()" class="settings-list__action" @click.stop>
              <slot
                name="row-actions"
                :item="row.item"
                :id="row.id"
                :disabled="disabled || row.disabled"
                :pending="busy || actionsPending || pendingIds.includes(row.id)"
                :run-action="() => actOnItem(row.id)"
              >
                <el-button
                  v-if="actionLabel"
                  size="small"
                  :class="{ 'table-action-btn': actionIcon }"
                  :type="actionIcon === 'action-delete' ? 'danger' : ''"
                  v-button-tooltip="actionIcon ? actionLabel : undefined"
                  :disabled="busy || pendingIds.includes(row.id) || disabled || row.disabled"
                  :loading="!actionLoading && pendingIds.includes(row.id)"
                  :aria-label="`${actionLabel} ${itemLabel(row.item)}`"
                  @click.stop="actOnItem(row.id)"
                >
                  <template v-if="actionIcon" #icon><svg-icon :icon-class="actionIcon" /></template>
                  <template v-if="!actionIcon" #default>{{ actionLabel }}</template>
                </el-button>
              </slot>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filteredItems.length && !error" class="settings-list__empty" role="status">
        <slot name="empty" :query="query" :loading="loading" :filtered="items.length > 0">
          {{
            loading
              ? $t('Loading')
              : items.length && query.trim()
                ? messages.noMatch || $t('NoData')
                : messages.empty || $t('NoData')
          }}
        </slot>
      </div>
      <div v-if="hasMore && !pagination" class="settings-list__load-more">
        <el-button :loading="loadingMore" :disabled="busy || actionsPending" @click="loadMore">
          {{ $t('SettingsForm.LoadMore') }}
        </el-button>
      </div>
    </div>
    <footer v-if="pagination" class="settings-list__pagination">
      <span class="settings-list__pagination-divider" aria-hidden="true" />
      <el-pagination
        size="small"
        :current-page="currentPage"
        :page-size="pageSize"
        :total="paginationTotal"
        :pager-count="5"
        :disabled="paginationPending"
        layout="total, ->, slot, prev, pager, next"
        @update:current-page="changePage"
      >
        <span class="el-pagination__sizes">
          <SettingsSelect
            :value="pageSize"
            :options="pageSizeOptions"
            :fit-content="false"
            popper-class="settings-page-size-options"
            :disabled="paginationPending"
            size="small"
            :validate-event="false"
            @change="changePageSize"
          />
        </span>
      </el-pagination>
      <span
        class="settings-list__pagination-divider settings-list__pagination-divider--bottom"
        aria-hidden="true"
      />
    </footer>
    <span v-if="items.length" class="settings-list__announcement" aria-live="polite">{{
      summary
    }}</span>
  </section>
</template>

<script>
import { useLocale } from 'element-plus'
import CellActions from '@/components/Table/CellActions.vue'
import { searchFieldHint } from '@/utils/vue/searchFieldHint.js'
import ActionColumnHeader from '@/components/Table/ActionColumnHeader.vue'
import SettingsSelect from './SettingsSelect.vue'
import Icon from '@/components/Widgets/Icon/index.vue'

const isInteractive = (target) =>
  target?.closest(
    'button, input, textarea, select, a, label, [role="button"], [role="checkbox"], [role="switch"], [contenteditable="true"], .el-input'
  )

export default {
  name: 'SettingsList',
  inheritAttrs: false,
  components: { ActionColumnHeader, CellActions, Icon, SettingsSelect },
  setup() {
    const { t: translateElement } = useLocale()
    return { translateElement }
  },
  emits: [
    'refresh',
    'action',
    'add',
    'selection-change',
    'search-change',
    'load-more',
    'page-change',
    'page-size-change'
  ],
  props: {
    items: { type: Array, default: () => [] },
    columns: { type: Array, required: true },
    rowKey: { type: [String, Function], default: 'id' },
    searchFields: { type: Array, default: () => [] },
    rowDisabled: { type: Function, default: null },
    rowLabel: { type: Function, default: null },
    filterMethod: { type: Function, default: null },
    messages: { type: Object, default: () => ({}) },
    selectable: Boolean,
    selectionPending: Boolean,
    reserveSelection: Boolean,
    selectionTone: {
      type: String,
      default: 'default',
      validator: (value) => ['default', 'danger'].includes(value)
    },
    disabled: Boolean,
    loading: Boolean,
    actionLoading: Boolean,
    actionsPending: Boolean,
    pendingIds: { type: Array, default: () => [] },
    error: { type: String, default: '' },
    remoteSearch: Boolean,
    initialQuery: { type: String, default: '' },
    searchDisabled: Boolean,
    hasMore: Boolean,
    loadingMore: Boolean,
    pagination: Boolean,
    currentPage: { type: Number, default: 1 },
    pageSize: { type: Number, default: 100 },
    pageSizes: { type: Array, default: () => [20, 50, 100] },
    paginationTotal: { type: Number, default: 0 },
    paginationDisabled: Boolean,
    showSearch: { type: Boolean, default: true },
    showRefresh: { type: Boolean, default: true },
    maxVisibleRows: {
      type: Number,
      default: 0,
      validator: (value) => Number.isInteger(value) && value >= 0
    },
    actionLabel: { type: String, default: '' },
    actionIcon: { type: String, default: '' },
    batchActionLabel: { type: String, default: '' },
    batchActionType: {
      type: String,
      default: 'primary',
      validator: (value) => ['primary', 'danger'].includes(value)
    },
    actionTone: {
      type: String,
      default: 'default',
      validator: (value) => ['default', 'danger'].includes(value)
    },
    quickAdd: Boolean,
    quickAddLabel: { type: String, default: '' }
  },
  data() {
    return {
      query: this.initialQuery,
      searchFocused: false,
      selectedIds: [],
      selectedItemCache: new Map(),
      highlightedIds: [],
      highlightTimers: new Map(),
      rowLimitHeight: null,
      rowLimitObserver: null,
      rowLimitFrame: null
    }
  },
  computed: {
    pageSizeOptions() {
      const suffix = this.translateElement('el.pagination.pagesize')
      return this.pageSizes.map((value) => ({ value, label: value + suffix }))
    },
    rows() {
      return this.items.map((item) => ({
        id: typeof this.rowKey === 'function' ? this.rowKey(item) : item[this.rowKey],
        item,
        disabled: this.rowDisabled ? this.rowDisabled(item) : !!item.disabled
      }))
    },
    selectedItems() {
      if (this.reserveSelection) {
        const visible = new Map(this.rows.map((row) => [row.id, row.item]))
        return this.selectedIds
          .map((id) => visible.get(id) ?? this.selectedItemCache.get(id))
          .filter((item) => item !== undefined)
      }
      const ids = new Set(this.selectedIds)
      return this.rows.filter((row) => ids.has(row.id)).map((row) => row.item)
    },
    batchActionText() {
      return this.selectedIds.length
        ? `${this.batchActionLabel} (${this.selectedIds.length})`
        : this.batchActionLabel
    },
    quickAddDisabled() {
      return this.loading || this.disabled
    },
    summary() {
      return this.selectedIds.length
        ? this.messages.selected?.(this.selectedIds.length) ||
            `${this.$t('Selected')} ${this.selectedIds.length}`
        : `${this.$t('Total')} ${this.filteredItems.length}`
    },
    busy() {
      return this.loading || this.actionLoading
    },
    paginationPending() {
      return (
        this.paginationDisabled || this.busy || this.actionsPending || this.pendingIds.length > 0
      )
    },
    localSearchFields() {
      return this.searchFields.length ? this.searchFields : this.columns.map(({ key }) => key)
    },
    searchPlaceholder() {
      if (!this.searchFocused || this.remoteSearch || this.filterMethod) {
        return this.messages.searchPlaceholder || this.$t('Search')
      }
      const labels = new Map(this.columns.map(({ key, label }) => [key, label]))
      return searchFieldHint(this.localSearchFields.map((key) => labels.get(key)))
    },
    filteredItems() {
      const query = this.showSearch ? this.query.trim().toLowerCase() : ''
      if (!query || this.remoteSearch) return this.rows
      return this.rows.filter(({ item }) => {
        if (this.filterMethod) return this.filterMethod(item, query)
        return this.localSearchFields
          .map((key) => String(item[key] ?? ''))
          .join(' ')
          .toLowerCase()
          .includes(query)
      })
    },
    selectableItems() {
      return this.filteredItems.filter((row) => !row.disabled && !this.pendingIds.includes(row.id))
    },
    allFilteredSelected() {
      return (
        this.selectableItems.length > 0 &&
        this.selectableItems.every(({ id }) => this.selectedIds.includes(id))
      )
    },
    someFilteredSelected() {
      return (
        !this.allFilteredSelected &&
        this.selectableItems.some(({ id }) => this.selectedIds.includes(id))
      )
    }
  },
  watch: {
    maxVisibleRows() {
      this.stopRowLimitObserver()
      this.$nextTick(this.startRowLimitObserver)
    },
    filteredItems: {
      flush: 'post',
      handler() {
        this.scheduleRowLimitMeasure()
      }
    },
    query(value) {
      this.$emit('search-change', value)
    },
    currentPage() {
      if (this.pagination) this.scrollToTop()
    },
    pageSize() {
      if (this.pagination) this.scrollToTop()
    },
    reserveSelection() {
      this.reconcileSelection()
    },
    rows() {
      this.reconcileSelection()
      const existing = new Set(this.rows.map(({ id }) => id))
      for (const [id, timer] of this.highlightTimers) {
        if (!existing.has(id)) {
          clearTimeout(timer)
          this.highlightTimers.delete(id)
        }
      }
      this.highlightedIds = this.highlightedIds.filter((id) => existing.has(id))
    },
    selectedIds() {
      this.syncSelectionCache()
      this.$emit('selection-change', { ids: [...this.selectedIds], items: this.selectedItems })
    }
  },
  mounted() {
    this.startRowLimitObserver()
  },
  activated() {
    this.startRowLimitObserver()
  },
  deactivated() {
    this.clearHighlights()
    this.stopRowLimitObserver()
  },
  beforeUnmount() {
    this.clearHighlights()
    this.stopRowLimitObserver()
  },
  methods: {
    startRowLimitObserver() {
      if (!this.maxVisibleRows || this.rowLimitObserver || !this.$refs.table) return
      this.rowLimitObserver = new ResizeObserver(this.scheduleRowLimitMeasure)
      this.rowLimitObserver.observe(this.$refs.table)
      this.measureRowLimit()
    },
    stopRowLimitObserver() {
      this.rowLimitObserver?.disconnect()
      this.rowLimitObserver = null
      if (this.rowLimitFrame !== null) cancelAnimationFrame(this.rowLimitFrame)
      this.rowLimitFrame = null
      this.rowLimitHeight = null
    },
    scheduleRowLimitMeasure() {
      if (!this.rowLimitObserver || this.rowLimitFrame !== null) return
      this.rowLimitFrame = requestAnimationFrame(() => {
        this.rowLimitFrame = null
        this.measureRowLimit()
      })
    },
    measureRowLimit() {
      const table = this.$refs.table
      if (!table || !this.maxVisibleRows) return
      const rows = [...table.querySelectorAll('.settings-list__row')].slice(0, this.maxVisibleRows)
      // Measure real rows so wrapped translations and mobile stacked cells count correctly.
      const height =
        (table.tHead?.offsetHeight || 0) +
        (table.querySelector('.settings-list__quick-add-row')?.offsetHeight || 0) +
        rows.reduce((total, row) => total + row.offsetHeight, 0)
      this.rowLimitHeight = rows.length && height > 0 ? height : null
    },
    handleScroll(event) {
      const viewport = event.currentTarget
      if (viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80) this.loadMore()
    },
    loadMore() {
      if (
        !this.pagination &&
        this.hasMore &&
        !this.loadingMore &&
        !this.busy &&
        !this.actionsPending
      ) {
        this.$emit('load-more')
      }
    },
    changePage(page) {
      if (this.pagination && !this.paginationPending && page !== this.currentPage) {
        this.$emit('page-change', page)
      }
    },
    changePageSize(size) {
      if (this.pagination && !this.paginationPending && size !== this.pageSize) {
        this.$emit('page-size-change', size)
      }
    },
    scrollToTop() {
      if (this.$refs.viewport) this.$refs.viewport.scrollTop = 0
    },
    hasRowActions() {
      return !!(this.actionLabel || this.$slots['row-actions'])
    },
    hasToolbarActions() {
      return !!((this.selectable && this.batchActionLabel) || this.$slots['toolbar-actions'])
    },
    hasToolbar() {
      return !!(
        this.hasToolbarActions() ||
        this.showSearch ||
        this.showRefresh ||
        this.$slots['toolbar-extra'] ||
        this.$slots['search-actions']
      )
    },
    layoutStyle() {
      return {
        '--settings-list-row-limit': this.rowLimitHeight ? `${this.rowLimitHeight}px` : undefined,
        '--settings-list-mobile-columns': `${this.selectable ? '36px ' : ''}minmax(0, 1fr)${this.hasRowActions() ? ' max-content' : ''}`,
        '--settings-list-mobile-data-column': this.selectable ? 2 : 1,
        '--settings-list-mobile-action-column': this.selectable ? 3 : 2
      }
    },
    cellValue(item, column) {
      return item[column.key]
    },
    cellText(item, column) {
      const value = this.cellValue(item, column)
      return value == null || value === '' ? '—' : String(value)
    },
    itemLabel(item) {
      return this.rowLabel
        ? this.rowLabel(item)
        : this.columns.map((column) => this.cellText(item, column)).join(' ')
    },
    columnStyle(column, index) {
      return {
        '--settings-list-column-width':
          typeof column.width === 'number'
            ? `${column.width}px`
            : column.width || `${100 / this.columns.length}%`,
        '--settings-list-column-align': column.align || 'left',
        '--settings-list-cell-row': index + 1
      }
    },
    highlightItem(id) {
      if (!this.rows.some((row) => row.id === id)) return
      clearTimeout(this.highlightTimers.get(id))
      if (!this.highlightedIds.includes(id)) this.highlightedIds.push(id)
      this.highlightTimers.set(
        id,
        setTimeout(() => {
          this.highlightedIds = this.highlightedIds.filter((itemId) => itemId !== id)
          this.highlightTimers.delete(id)
        }, 1000)
      )
    },
    clearHighlights() {
      this.highlightTimers.forEach((timer) => clearTimeout(timer))
      this.highlightTimers.clear()
      this.highlightedIds = []
    },
    clearSearch() {
      this.query = ''
    },
    clearSelection() {
      this.setSelection([])
    },
    removeSelection(ids) {
      const removed = new Set(ids)
      const selected = this.selectedIds.filter((id) => !removed.has(id))
      if (selected.length !== this.selectedIds.length) this.setSelection(selected)
    },
    syncSelectionCache(ids = this.selectedIds) {
      if (!this.reserveSelection) {
        this.selectedItemCache.clear()
        return
      }
      const selected = new Set(ids)
      for (const id of this.selectedItemCache.keys()) {
        if (!selected.has(id)) this.selectedItemCache.delete(id)
      }
      for (const row of this.rows) {
        if (selected.has(row.id) && !row.disabled) this.selectedItemCache.set(row.id, row.item)
      }
    },
    setSelection(ids) {
      // Cache selected items before the caller can replace the current page.
      this.syncSelectionCache(ids)
      this.selectedIds = ids
    },
    reconcileSelection() {
      const visible = new Map(this.rows.map((row) => [row.id, row]))
      const selected = this.selectedIds.filter((id) => {
        const row = visible.get(id)
        return row ? !row.disabled : this.reserveSelection
      })
      this.syncSelectionCache(selected)
      if (selected.length !== this.selectedIds.length) this.selectedIds = selected
    },
    addItem() {
      if (
        this.quickAdd &&
        !this.quickAddDisabled &&
        !this.busy &&
        !this.actionsPending &&
        !this.pendingIds.length
      ) {
        this.$emit('add')
      }
    },
    activateQuickAddRow(event) {
      if (!isInteractive(event.target)) this.addItem()
    },
    handleRowClick(row, event) {
      if (!isInteractive(event.target)) this.toggleItem(row.id, !this.selectedIds.includes(row.id))
    },
    guardPendingSelection(event) {
      if (!this.selectionPending) return
      if (event.type === 'keydown' && ![' ', 'Spacebar', 'Enter'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
    },
    toggleItem(id, selected) {
      if (
        !this.selectable ||
        this.selectionPending ||
        this.loading ||
        this.pendingIds.includes(id) ||
        this.disabled ||
        !this.rows.some((row) => row.id === id && !row.disabled)
      ) {
        return
      }
      const selection = new Set(this.selectedIds)
      if (selected) selection.add(id)
      else selection.delete(id)
      this.setSelection([...selection])
    },
    selectFiltered(selected) {
      if (!this.selectable || this.selectionPending || this.loading || this.disabled) return
      const selection = new Set(this.selectedIds)
      this.selectableItems.forEach(({ id }) =>
        selected ? selection.add(id) : selection.delete(id)
      )
      this.setSelection([...selection])
    },
    refresh() {
      if (!this.busy && !this.actionsPending && !this.pendingIds.length) this.$emit('refresh')
    },
    actOnSelection() {
      if (
        !this.selectable ||
        this.busy ||
        this.actionsPending ||
        this.pendingIds.length ||
        this.disabled ||
        !this.selectedIds.length
      ) {
        return
      }
      this.$emit('action', {
        ids: [...this.selectedIds],
        items: this.selectedItems,
        source: 'batch'
      })
    },
    actOnItem(id) {
      const row = this.rows.find((item) => item.id === id)
      if (
        this.busy ||
        this.actionsPending ||
        this.pendingIds.includes(id) ||
        this.disabled ||
        !row ||
        row.disabled
      ) {
        return
      }
      this.$emit('action', { ids: [id], items: [row.item], source: 'row' })
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-list {
  --settings-list-toolbar-height: 28px;
  container: settings-list / inline-size;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;

  :deep(.el-button:not(.table-action-btn)) {
    flex: 0 0 auto;
    height: var(--settings-list-toolbar-height);
    min-height: var(--settings-list-toolbar-height);
    padding: 0 10px;
    margin: 0;
    border-radius: var(--list-corner-radius, 4px);
    font-size: 12px;
  }
}

.settings-list__header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding-bottom: 12px;
  overflow: hidden;
  // Use the same gutter as the table so the refresh button shares its right edge.
  scrollbar-gutter: stable;
}

.settings-list__controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1 0 auto;
  min-width: 0;
}

.settings-list__toolbar {
  display: flex;
  flex: 0 1 226px;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  margin-left: auto;

  > .el-input {
    flex: 1 1 auto;
    width: 190px;
    min-width: 0;
    --el-input-height: var(--settings-list-toolbar-height);
  }

  :deep(.el-input__wrapper) {
    min-height: var(--settings-list-toolbar-height);
    border-radius: var(--list-corner-radius, 4px);
  }

  :deep(.settings-list__icon-button) {
    width: var(--settings-list-toolbar-height);
    padding: 0;
    border: 0;
    color: var(--color-text-primary);
    background-color: transparent;
    font-size: 13px;

    &:hover:not(:disabled),
    &:active:not(:disabled) {
      background-color: rgba(0, 0, 0, 0.05);
    }

    &:disabled {
      color: var(--el-disabled-text-color);
    }
  }
}

.settings-list__toolbar--extended {
  flex-basis: 298px;
}

.settings-list__viewport--paged {
  // Reserve the same scroll area on a short final page; the dialog still shrinks on short screens.
  height: var(--settings-list-max-height, 404px);
}

.settings-list__viewport {
  flex: 1 1 auto;
  min-height: 0;
  max-height: min(
    var(--settings-list-max-height, 404px),
    var(--settings-list-row-limit, var(--settings-list-max-height, 404px))
  );
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.settings-list__divider {
  flex: 0 0 auto;
  overflow: hidden;
  // Match the table's usable width, including a native scrollbar gutter.
  scrollbar-gutter: stable;

  > span {
    display: block;
    border-top: 1px solid var(--el-border-color-lighter);
  }
}

.settings-list__table {
  width: 100%;
  border-spacing: 0;
  color: var(--color-text-primary);
  font-size: 13px;
  line-height: 20px;

  th,
  td {
    padding: 6px 8px;
    text-align: left;
    vertical-align: middle;
    overflow-wrap: anywhere;
  }

  // Keep the entire header above positioned checkbox descendants in body rows.
  thead {
    position: sticky;
    top: 0;
    z-index: 2;
    isolation: isolate;
    background: var(--el-bg-color-overlay, #fff);
  }

  th {
    background: var(--el-bg-color-overlay, #fff);
    border-bottom: 1px solid var(--el-border-color-lighter);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 400;
  }

  .settings-list__check {
    width: 36px;
    min-width: 36px;
    box-sizing: border-box;
    padding-right: 14px;
    line-height: 0;

    > .el-checkbox {
      height: 24px;
      margin: 0;
    }
  }

  .settings-list__cell {
    width: var(--settings-list-column-width);
    text-align: var(--settings-list-column-align, left);
  }

  .settings-list__action {
    width: 1%;
    text-align: center;
    white-space: nowrap;
  }
}

.settings-list__row {
  cursor: pointer;
  transition: background-color 120ms ease;

  &:hover,
  &:focus-within,
  &.is-selected {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-disabled,
  &.is-readonly {
    cursor: default;
  }

  + .settings-list__row > td {
    border-top: 1px solid var(--el-border-color-lighter);
  }

  &:last-child > td {
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
}

.settings-list__quick-add-row {
  cursor: pointer;
  transition: background-color 120ms ease;

  &:not(.is-disabled):hover,
  &:not(.is-disabled):focus-within {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-disabled {
    cursor: default;
  }

  > td {
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
}

.settings-list__table .settings-list__quick-add-row .settings-list__primary {
  width: auto;
}

.settings-list__quick-add-content {
  min-width: 0;
  font-size: 12px;

  :deep(.el-input) {
    width: 100%;
    min-width: 0;
    max-width: 100%;
  }
}

.settings-list__quick-add-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;

  :deep(svg) {
    stroke: currentColor;
    stroke-width: 32;
    stroke-linejoin: round;
  }

  &:disabled {
    color: var(--el-disabled-text-color);
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
    border-radius: var(--list-corner-radius, 4px);
  }
}

// Shared by quick-add and custom inline-edit slots, without owning their drafts.
:deep(.settings-list__entry) {
  width: 100%;
  min-width: 0;

  .el-input {
    width: 100%;
    min-width: 0;
    --el-input-height: 30px;
  }

  .el-input__wrapper {
    border: 1px solid var(--el-border-color);
    border-radius: var(--list-corner-radius, 4px);
    box-shadow: none;

    &.is-focus {
      border-color: var(--el-color-primary);
    }
  }

  .is-error .el-input__wrapper {
    border-color: var(--el-color-danger);
    box-shadow: none;
  }
}

.settings-list__action :deep(.el-button) {
  position: relative;
  margin: 0;

  &:not(.table-action-btn) {
    height: 26px;
    min-height: 26px;
    padding: 0 8px;
  }

  // Replace the label visually while pending instead of widening the column.
  &.is-loading {
    > .el-icon {
      position: absolute;
      inset: 0;
      margin: auto;
    }

    > span {
      visibility: hidden;
      margin-left: 0;
    }
  }
}

.settings-list--danger
  .settings-list__action
  :deep(.el-button:not(.is-disabled, .table-action-btn):hover) {
  color: var(--el-color-danger);
  border-color: var(--el-color-danger-light-5);
  background-color: var(--el-color-danger-light-9);
}

.settings-list--danger-selection :deep(.el-checkbox__input:not(.is-disabled)) {
  --el-checkbox-checked-bg-color: var(--el-color-danger);
  --el-checkbox-checked-input-border-color: var(--el-color-danger);
  --el-checkbox-input-border-color-hover: var(--el-color-danger);
}

.settings-list__label,
.settings-list__description {
  display: block;
  overflow-wrap: anywhere;
}

.settings-list__label {
  transition: color 600ms ease;
}

.settings-list__label--highlighted {
  color: var(--color-primary, var(--el-color-primary));
  transition: none;
}

.settings-list__description {
  color: var(--color-text-secondary);
  font-size: 12px;
}

.settings-list__mobile-column,
.settings-list__mobile-label {
  display: none;
}

.settings-list__empty {
  padding: 48px 12px;
  margin: 0;
  color: var(--color-text-secondary);
  text-align: center;
  line-height: 1.6;
}

.settings-list__error {
  flex: 0 0 auto;
  margin: 0 0 12px;
  color: var(--el-color-danger);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.settings-list__load-more {
  padding: 12px 8px;
  text-align: center;
}

.settings-list__pagination-divider {
  display: block;
  margin-bottom: 12px;
  border-top: 1px solid var(--el-border-color-lighter);

  &--bottom {
    margin-top: 12px;
    margin-bottom: 0;
  }
}

.settings-list__pagination {
  flex: 0 0 auto;
  min-width: 0;
  padding-top: 14px;
  overflow: hidden;
  scrollbar-gutter: stable;

  :deep(.el-pagination) {
    --el-pagination-item-gap: 8px;
    --el-pagination-border-radius: var(--list-corner-radius, 4px);
    flex-wrap: wrap;
    gap: 8px 0;
    min-width: 0;
    overflow: visible;
  }

  :deep(.el-pagination__rightwrapper) {
    flex: 0 1 auto;
    align-items: center;
    justify-content: flex-end;
    margin-inline-start: auto;
    min-width: 0;
  }

  :deep(.el-pagination__total),
  :deep(.el-pagination__sizes) {
    max-width: 100%;
    font-size: 12px;
  }

  :deep(.el-pagination__sizes .settings-select) {
    --settings-select-value-weight: 400;
    --settings-control-active-overlay: none;
    width: 92px;
  }

  :deep(.settings-select .el-select__placeholder > span) {
    font-size: 12px;
  }

  :deep(.settings-select .el-select__wrapper) {
    height: var(--settings-list-toolbar-height);
    background-color: var(--el-bg-color, #fff);

    &:not(.is-disabled):hover {
      border-color: var(--el-color-primary);
      box-shadow: none;
    }

    min-height: var(--settings-list-toolbar-height);
    border-radius: var(--list-corner-radius, 4px);
  }

  :deep(.el-pagination .btn-prev),
  :deep(.el-pagination .btn-next),
  :deep(.el-pager li) {
    height: var(--settings-list-toolbar-height);
    min-width: 26px;
    line-height: var(--settings-list-toolbar-height);
    border-radius: var(--list-corner-radius, 4px);
  }

  :deep(.el-pager li.is-active) {
    background: var(--el-fill-color-light, #f5f7fa);
    font-weight: 500;
  }
}

.settings-list__announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

// Keep the identifier and action readable when two data columns no longer fit.
@container settings-list (max-width: 420px) {
  .settings-list__header {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .settings-list__toolbar {
    width: 100%;
    margin-left: 0;

    > .el-input {
      width: 0;
    }
  }

  .settings-list__viewport {
    max-height: min(
      var(--settings-list-max-height, 404px),
      var(--settings-list-row-limit, var(--settings-list-max-height, 404px)),
      calc(38vh + 84px)
    );
    max-height: min(
      var(--settings-list-max-height, 404px),
      var(--settings-list-row-limit, var(--settings-list-max-height, 404px)),
      calc(38dvh + 84px)
    );
  }

  .settings-list__pagination {
    :deep(.el-pagination) {
      --el-pagination-item-gap: 2px;
    }

    :deep(.el-pagination__rightwrapper) {
      flex-basis: 100%;
      justify-content: flex-end;
    }

    :deep(.el-pagination__sizes .el-select) {
      width: 90px;
    }
  }

  .settings-list__table,
  .settings-list__table thead,
  .settings-list__table tbody {
    display: block;
  }

  .settings-list__table thead {
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .settings-list__table tr {
    display: grid;
    grid-template-columns: var(--settings-list-mobile-columns);
    align-items: center;
  }

  .settings-list__table th,
  .settings-list__table td {
    position: static;
    width: auto;
    min-width: 0;
    border: 0;
  }

  .settings-list__table .settings-list__check {
    grid-column: 1;
    grid-row: 1;
  }

  .settings-list__table .settings-list__cell,
  .settings-list__table .settings-list__quick-add-row .settings-list__primary {
    grid-column: var(--settings-list-mobile-data-column);
    grid-row: var(--settings-list-cell-row, 1);
    width: auto;
    text-align: left;
  }

  .settings-list__table td.settings-list__secondary {
    padding-top: 0;
  }

  .settings-list__table thead .settings-list__secondary {
    display: none;
  }

  .settings-list__table .settings-list__action {
    grid-column: var(--settings-list-mobile-action-column);
    grid-row: 1;
    width: auto;
  }

  .settings-list__row + .settings-list__row {
    border-top: 1px solid var(--el-border-color-lighter);

    > td {
      border: 0;
    }
  }

  .settings-list__row:last-child {
    border-bottom: 1px solid var(--el-border-color-lighter);

    > td {
      border-bottom: 0;
    }
  }

  .settings-list__quick-add-row {
    border-bottom: 1px solid var(--el-border-color-lighter);

    > td {
      border: 0;
    }
  }

  .settings-list__mobile-column,
  .settings-list__mobile-label {
    display: inline;
  }

  .settings-list__mobile-label {
    margin-inline-end: 0.4em;
    color: var(--color-text-secondary);
    font-size: 12px;
  }
}

@container settings-list (max-width: 335px) {
  .settings-list__pagination :deep(.el-pager li:not(.is-active, :first-child, :last-child)) {
    display: none;
  }
}

@container settings-list (max-width: 260px) {
  .settings-list__pagination :deep(.el-pager:has(li:nth-child(4)) li:not(.is-active)) {
    display: none;
  }
}

@media (pointer: coarse) {
  .settings-list :deep(.el-button) {
    --table-row-action-size: 44px;
    min-height: 44px;
  }

  .settings-list__toolbar :deep(.el-input__wrapper) {
    min-height: 44px;
  }

  .settings-list__toolbar :deep(.el-input__inner) {
    font-size: 16px;
  }

  .settings-list__toolbar :deep(.settings-list__icon-button) {
    width: 44px;
  }

  .settings-list__pagination {
    :deep(.el-pagination .btn-prev),
    :deep(.el-pagination .btn-next),
    :deep(.el-pager li),
    :deep(.el-select__wrapper) {
      min-height: 44px;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-list__row,
  .settings-list__quick-add-row,
  .settings-list__label {
    transition: none;
  }
}
</style>
