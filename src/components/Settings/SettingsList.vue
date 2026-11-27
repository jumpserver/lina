<template>
  <section
    class="settings-list"
    :class="[$attrs.class, { 'settings-list--danger': actionTone === 'danger' }]"
    :style="[$attrs.style, layoutStyle()]"
    :aria-label="$attrs['aria-label']"
    :aria-busy="busy || actionsPending"
  >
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
            type="primary"
            :disabled="busy || pendingIds.length > 0 || disabled || !selectedIds.length"
            :loading="actionLoading"
            @click="actOnSelection"
          >
            {{ batchActionText }}
          </el-button>
        </slot>
      </div>
      <div
        v-if="showSearch || showRefresh || $slots['toolbar-extra']"
        class="settings-list__toolbar"
      >
        <slot name="toolbar-extra" :query="query" :pending="busy || actionsPending" />
        <el-input
          v-if="showSearch"
          v-model="query"
          clearable
          :placeholder="messages.searchPlaceholder || $t('Search')"
          :title="messages.search || $t('Search')"
          :aria-label="messages.search || $t('Search')"
        />
        <el-button
          v-if="showRefresh"
          class="settings-list__icon-button"
          :loading="loading"
          :disabled="busy || pendingIds.length > 0"
          :title="$t('Refresh')"
          :aria-label="$t('Refresh')"
          @click="refresh"
        >
          <template #icon><Icon icon="refresh" aria-hidden="true" /></template>
        </el-button>
      </div>
    </header>
    <div v-if="hasToolbar()" class="settings-list__divider" aria-hidden="true"><span /></div>
    <div class="settings-list__viewport">
      <p v-if="error" class="settings-list__error" role="alert">{{ error }}</p>
      <table class="settings-list__table">
        <thead>
          <tr>
            <th v-if="selectable" class="settings-list__check" scope="col">
              <el-checkbox
                :model-value="allFilteredSelected"
                :indeterminate="someFilteredSelected"
                :disabled="loading || disabled || !selectableItems.length"
                :title="messages.selectAll || $t('SelectAll')"
                :aria-label="messages.selectAll || $t('SelectAll')"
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
              {{ $t('Actions') }}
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
                    {{ quickAddLabel || $t('Add') }}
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
                :aria-label="itemLabel(row.item)"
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
              >
                <span
                  :class="[
                    column.muted ? 'settings-list__description' : 'settings-list__label',
                    {
                      'settings-list__label--highlighted': !index && highlightedIds.includes(row.id)
                    }
                  ]"
                  :title="cellText(row.item, column)"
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
                  :disabled="busy || pendingIds.includes(row.id) || disabled || row.disabled"
                  :loading="!actionLoading && pendingIds.includes(row.id)"
                  :aria-label="`${actionLabel} ${itemLabel(row.item)}`"
                  @click.stop="actOnItem(row.id)"
                  >{{ actionLabel }}</el-button
                >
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
    </div>
    <span v-if="items.length" class="settings-list__announcement" aria-live="polite">{{
      summary
    }}</span>
  </section>
</template>

<script>
import Icon from '@/components/Widgets/Icon/index.vue'

const isInteractive = (target) =>
  target?.closest(
    'button, input, textarea, select, a, label, [role="button"], [role="checkbox"], [role="switch"], [contenteditable="true"], .el-input'
  )

export default {
  name: 'SettingsList',
  inheritAttrs: false,
  components: { Icon },
  emits: ['refresh', 'action', 'add', 'selection-change'],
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
    disabled: Boolean,
    loading: Boolean,
    actionLoading: Boolean,
    actionsPending: Boolean,
    pendingIds: { type: Array, default: () => [] },
    error: { type: String, default: '' },
    showSearch: { type: Boolean, default: true },
    showRefresh: { type: Boolean, default: true },
    actionLabel: { type: String, default: '' },
    batchActionLabel: { type: String, default: '' },
    actionTone: {
      type: String,
      default: 'default',
      validator: (value) => ['default', 'danger'].includes(value)
    },
    quickAdd: Boolean,
    quickAddLabel: { type: String, default: '' }
  },
  data() {
    return { query: '', selectedIds: [], highlightedIds: [], highlightTimers: new Map() }
  },
  computed: {
    rows() {
      return this.items.map((item) => ({
        id: typeof this.rowKey === 'function' ? this.rowKey(item) : item[this.rowKey],
        item,
        disabled: this.rowDisabled ? this.rowDisabled(item) : !!item.disabled
      }))
    },
    selectedItems() {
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
    filteredItems() {
      const query = this.showSearch ? this.query.trim().toLowerCase() : ''
      if (!query) return this.rows
      return this.rows.filter(({ item }) => {
        if (this.filterMethod) return this.filterMethod(item, query)
        const fields = this.searchFields.length
          ? this.searchFields
          : this.columns.map(({ key }) => key)
        return fields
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
    rows() {
      const available = new Set(this.rows.filter((row) => !row.disabled).map(({ id }) => id))
      const selected = this.selectedIds.filter((id) => available.has(id))
      if (selected.length !== this.selectedIds.length) this.selectedIds = selected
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
      this.$emit('selection-change', { ids: [...this.selectedIds], items: this.selectedItems })
    }
  },
  deactivated() {
    this.clearHighlights()
  },
  beforeUnmount() {
    this.clearHighlights()
  },
  methods: {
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
        this.$slots['toolbar-extra']
      )
    },
    layoutStyle() {
      return {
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
      this.selectedIds = []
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
    toggleItem(id, selected) {
      if (
        !this.selectable ||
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
      this.selectedIds = [...selection]
    },
    selectFiltered(selected) {
      if (!this.selectable || this.loading || this.disabled) return
      const selection = new Set(this.selectedIds)
      this.selectableItems.forEach(({ id }) =>
        selected ? selection.add(id) : selection.delete(id)
      )
      this.selectedIds = [...selection]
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

  :deep(.el-button) {
    flex: 0 0 auto;
    height: var(--settings-list-toolbar-height);
    min-height: var(--settings-list-toolbar-height);
    padding: 0 10px;
    margin: 0;
    border-radius: var(--list-corner-radius, 4px);
    font-size: 12px;
    font-weight: 400;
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

.settings-list__viewport {
  flex: 1 1 auto;
  min-height: 0;
  max-height: var(--settings-list-max-height, 404px);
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
    text-align: right;
    white-space: nowrap;
  }

  th.settings-list__action {
    text-align: center;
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
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;

  &:disabled {
    color: var(--el-disabled-text-color);
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
}

.settings-list__action :deep(.el-button) {
  position: relative;
  height: 26px;
  min-height: 26px;
  padding: 0 8px;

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

.settings-list--danger .settings-list__action :deep(.el-button:not(.is-disabled):hover) {
  color: var(--el-color-danger);
  border-color: var(--el-color-danger-light-5);
  background: var(--el-color-danger-light-9);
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
  margin: 0 0 12px;
  color: var(--el-color-danger);
  line-height: 1.5;
  overflow-wrap: anywhere;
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
    max-height: min(var(--settings-list-max-height, 404px), calc(38vh + 84px));
    max-height: min(var(--settings-list-max-height, 404px), calc(38dvh + 84px));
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

@media (pointer: coarse) {
  .settings-list :deep(.el-button) {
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
}

@media (prefers-reduced-motion: reduce) {
  .settings-list__row,
  .settings-list__quick-add-row,
  .settings-list__label {
    transition: none;
  }
}
</style>
