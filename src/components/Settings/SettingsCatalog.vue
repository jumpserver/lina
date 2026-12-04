<template>
  <section
    class="settings-catalog settings-data-form"
    :class="{ 'settings-data-form--pointer': pointerInteraction }"
    :style="catalogStyle"
    :aria-label="title || undefined"
    :aria-busy="loading"
  >
    <header
      v-if="title || total !== null || $slots['heading-actions'] || categories.length || searchable"
      class="settings-catalog__heading"
      :class="{
        'settings-catalog__toolbar': categories.length || searchable,
        'settings-catalog__heading--divided': toolbarDivider,
        'settings-catalog__heading--full-width': toolbarFullWidth,
        'settings-catalog__heading--grouped': grouped,
        'settings-catalog__heading--actions-start': actionsPosition === 'start',
        'settings-catalog__heading--with-categories': categories.length,
        'settings-catalog__heading--without-title': !title && total === null && !categories.length
      }"
    >
      <div v-if="title || total !== null" class="settings-catalog__heading-title">
        <h3 v-if="title">{{ title }}</h3>
        <span v-if="total !== null" class="settings-catalog__total">{{ total }}</span>
      </div>
      <div v-if="categories.length" class="settings-catalog__categories">
        <el-button
          v-for="item in categories"
          :key="item.id"
          class="settings-catalog__category"
          :class="{ 'is-selected': item.id === category }"
          :aria-pressed="item.id === category"
          @click="selectCategory(item.id)"
        >
          {{ item.label }}
          <span
            v-if="item.count !== undefined && item.count !== null"
            class="settings-catalog__count"
          >
            {{ item.count }}
          </span>
        </el-button>
      </div>
      <div v-if="searchable || $slots['heading-actions']" class="settings-catalog__heading-tools">
        <template v-for="tool in toolbarOrder" :key="tool">
          <el-input
            v-if="tool === 'search' && searchable"
            class="settings-catalog__search"
            :model-value="query"
            :placeholder="searchPlaceholder"
            :aria-label="searchPlaceholder || title"
            :aria-keyshortcuts="searchShortcut ? '/' : undefined"
            clearable
            @update:model-value="$emit('update:query', $event)"
          >
            <template v-if="showSearchIcon" #prefix>
              <el-icon aria-hidden="true"><Search /></el-icon>
            </template>
          </el-input>
          <div
            v-else-if="tool === 'actions' && $slots['heading-actions']"
            class="settings-catalog__heading-actions"
          >
            <slot name="heading-actions" />
          </div>
        </template>
      </div>
    </header>
    <div
      v-if="error"
      class="settings-catalog__message settings-catalog__message--error"
      role="alert"
    >
      <slot name="error" :error="error" :retry="retry">
        <span>{{ error }}</span>
        <el-button v-if="retryLabel" @click="retry">{{ retryLabel }}</el-button>
      </slot>
    </div>
    <div v-if="loading" class="settings-catalog__message" role="status">
      <slot name="loading">
        <el-icon class="is-loading" aria-hidden="true"><Loading /></el-icon>
        <span v-if="loadingText">{{ loadingText }}</span>
      </slot>
    </div>
    <div
      v-if="!empty"
      class="settings-catalog__grid"
      :class="{
        'settings-catalog__grid--equal-height': equalHeight,
        'settings-catalog__grid--grouped': grouped
      }"
      :style="gridStyle"
    >
      <template v-if="grouped">
        <template v-for="layout in groupLayouts" :key="layout.group.id">
          <div class="settings-catalog__group-heading" :style="groupHeadingStyle(layout)">
            <h4>
              <button
                type="button"
                class="settings-catalog__group-toggle"
                :aria-expanded="layout.expanded"
                :aria-controls="groupItemsId(layout.group)"
                @click="toggleGroup(layout.group.id)"
              >
                <span>{{ layout.group.label }}</span>
                <span
                  v-if="layout.group.count !== undefined && layout.group.count !== null"
                  class="settings-catalog__count"
                >
                  {{ layout.group.count }}
                </span>
                <el-icon aria-hidden="true">
                  <ArrowDown v-if="layout.expanded" /><ArrowRight v-else />
                </el-icon>
              </button>
            </h4>
          </div>
          <div
            v-show="layout.expanded"
            :id="groupItemsId(layout.group)"
            class="settings-catalog__group-items"
          >
            <div
              v-for="(item, index) in layout.group.items"
              :key="itemId(item)"
              class="settings-catalog__item"
              :style="groupItemStyle(layout, index)"
            >
              <slot name="item" :item="item" :group="layout.group" />
            </div>
          </div>
        </template>
      </template>
      <slot v-else />
    </div>
    <div
      v-else-if="!loading && !error && (emptyText || $slots.empty)"
      class="settings-catalog__empty"
      role="status"
    >
      <slot name="empty">{{ emptyText }}</slot>
    </div>
  </section>
</template>

<script>
import { useId } from 'vue'
import inputModality from './inputModality'
import './controlStyles.scss'

const MIN_CARD_WIDTH = 330
const MAX_CARD_WIDTH = 360
const GRID_GAP = 16
const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]'

function isVisible(element) {
  if (!element?.isConnected || !element.getClientRects().length) return false
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  if (element.checkVisibility) {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const style = getComputedStyle(element)
  return style.visibility !== 'hidden' && style.visibility !== 'collapse'
}

export default {
  name: 'SettingsCatalog',
  mixins: [inputModality],
  props: {
    title: { type: String, default: '' },
    total: { type: [Number, String], default: null },
    grouped: Boolean,
    groups: { type: Array, default: () => [] },
    itemKey: { type: [String, Function], default: 'id' },
    categories: { type: Array, default: () => [] },
    category: { type: [Number, String], default: '' },
    query: { type: String, default: '' },
    searchable: { type: Boolean, default: true },
    searchPlaceholder: { type: String, default: '' },
    searchShortcut: Boolean,
    searchWidth: { type: [Number, String], default: 320 },
    showSearchIcon: Boolean,
    toolbarDivider: Boolean,
    toolbarFullWidth: Boolean,
    actionsPosition: {
      type: String,
      default: 'end',
      validator: (value) => ['start', 'end'].includes(value)
    },
    emptyText: { type: String, default: '' },
    loadingText: { type: String, default: '' },
    retryLabel: { type: String, default: '' },
    error: { type: String, default: '' },
    equalHeight: Boolean,
    loading: Boolean,
    empty: Boolean
  },
  emits: ['update:category', 'update:query', 'retry'],
  setup() {
    return { catalogId: `settings-catalog-${useId()}` }
  },
  data() {
    return { columnCount: 1, expandedGroups: {} }
  },
  computed: {
    toolbarOrder() {
      return this.actionsPosition === 'start' ? ['actions', 'search'] : ['search', 'actions']
    },
    catalogStyle() {
      return {
        '--settings-catalog-search-width':
          typeof this.searchWidth === 'number' ? `${this.searchWidth}px` : this.searchWidth,
        '--settings-catalog-content-width': this.grouped
          ? `${this.columnCount * MAX_CARD_WIDTH + (this.columnCount - 1) * GRID_GAP}px`
          : '100%'
      }
    },
    visibleGroups() {
      return this.groups.filter((group) => Array.isArray(group.items) && group.items.length)
    },
    groupLayouts() {
      let nextRow = 1
      return this.visibleGroups.map((group) => {
        const expanded = this.expandedGroups[group.id] ?? true
        const cardRows = Math.ceil(group.items.length / this.columnCount)
        const layout = {
          group,
          expanded,
          cardRows,
          headingRow: nextRow,
          cardRow: nextRow + 1
        }
        nextRow += expanded ? cardRows + 1 : 1
        return layout
      })
    },
    groupRowTracks() {
      if (!this.grouped) return undefined
      // Keep every group in one grid so card rows share a height. The same
      // measured column count controls placement and the explicit title tracks.
      const cardTrack = this.equalHeight ? 'minmax(min-content, 1fr)' : 'auto'
      return {
        '--settings-catalog-group-rows':
          this.visibleGroups
            .map((group) => {
              if (this.expandedGroups[group.id] === false) return 'auto'
              const rows = `repeat(${Math.ceil(group.items.length / this.columnCount)}, ${cardTrack})`
              return `auto ${rows}`
            })
            .join(' ') || 'none'
      }
    },
    gridStyle() {
      return {
        '--settings-catalog-columns': this.columnCount,
        '--settings-catalog-card-max-width': `${MAX_CARD_WIDTH}px`,
        '--settings-catalog-gap': `${GRID_GAP}px`,
        '--settings-catalog-grid-columns': `repeat(${this.columnCount}, minmax(0, ${MAX_CARD_WIDTH}px))`,
        ...this.groupRowTracks
      }
    }
  },
  watch: {
    searchShortcut() {
      this.updateSearchShortcutListener()
    },
    searchable() {
      this.updateSearchShortcutListener()
    }
  },
  mounted() {
    this.catalogActive = true
    this.observeCatalogWidth()
    this.updateSearchShortcutListener()
  },
  activated() {
    this.catalogActive = true
    this.observeCatalogWidth()
    this.updateSearchShortcutListener()
  },
  deactivated() {
    this.catalogActive = false
    this.stopCatalogObserver()
    this.removeSearchShortcutListener()
  },
  beforeUnmount() {
    this.catalogActive = false
    this.stopCatalogObserver()
    this.removeSearchShortcutListener()
  },
  methods: {
    updateSearchShortcutListener() {
      this.removeSearchShortcutListener()
      if (this.catalogActive && this.searchShortcut && this.searchable) {
        document.addEventListener('keydown', this.focusSearchByShortcut)
      }
    },
    removeSearchShortcutListener() {
      document.removeEventListener('keydown', this.focusSearchByShortcut)
    },
    focusSearchByShortcut(event) {
      if (
        !this.catalogActive ||
        !this.searchShortcut ||
        !this.searchable ||
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return
      }
      const path = event.composedPath?.() || [event.target]
      const editing = [...path, document.activeElement].some(
        (element) => element?.isContentEditable || element?.closest?.(EDITABLE_SELECTOR)
      )
      const activeCatalog = event.target?.closest?.('.settings-catalog')
      if (editing || (activeCatalog && activeCatalog !== this.$el) || !isVisible(this.$el)) return
      if (
        [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')].some(
          isVisible
        )
      ) {
        return
      }
      const input = this.$el.querySelector('.settings-catalog__search input')
      if (!input || input.disabled || input.readOnly || !isVisible(input)) return
      event.preventDefault()
      input.focus()
    },
    updateColumnCount(width) {
      // A hidden keep-alive tab must not overwrite its last measured layout.
      if (!Number.isFinite(width) || width <= 0) return
      // Wide layouts use the preferred card width; compact layouts may shrink
      // their cards to the minimum before dropping another column.
      const cardWidth = width >= 3 * MAX_CARD_WIDTH + 2 * GRID_GAP ? MAX_CARD_WIDTH : MIN_CARD_WIDTH
      const columns = Math.max(1, Math.floor((width + GRID_GAP) / (cardWidth + GRID_GAP)))
      if (columns !== this.columnCount) this.columnCount = columns
    },
    observeCatalogWidth() {
      this.stopCatalogObserver()
      this.updateColumnCount(this.$el.getBoundingClientRect().width)
      const observer = new ResizeObserver((entries) => {
        if (this.catalogResizeObserver !== observer) return
        const entry = entries.find((item) => item.target === this.$el)
        if (!entry || entry.contentRect.width <= 0) return
        this.pendingCatalogWidth = entry.contentRect.width
        if (this.catalogLayoutFrame != null) return
        // Changing columns also changes the observed catalog height. Defer that
        // write to the next frame instead of creating a ResizeObserver loop.
        this.catalogLayoutFrame = requestAnimationFrame(() => {
          this.catalogLayoutFrame = null
          if (this.catalogResizeObserver === observer) {
            this.updateColumnCount(this.pendingCatalogWidth)
          }
        })
      })
      this.catalogResizeObserver = observer
      observer.observe(this.$el)
    },
    stopCatalogObserver() {
      this.catalogResizeObserver?.disconnect()
      this.catalogResizeObserver = null
      cancelAnimationFrame(this.catalogLayoutFrame)
      this.catalogLayoutFrame = null
    },
    groupItemsId(group) {
      return `${this.catalogId}-group-${encodeURIComponent(String(group.id))}`
    },
    toggleGroup(id) {
      this.expandedGroups[id] = !(this.expandedGroups[id] ?? true)
    },
    groupHeadingStyle(layout) {
      return {
        gridRow: layout.headingRow,
        gridColumn: '1 / -1'
      }
    },
    groupItemStyle(layout, index) {
      return {
        gridRow: layout.cardRow + Math.floor(index / this.columnCount),
        gridColumn: (index % this.columnCount) + 1
      }
    },
    itemId(item) {
      return typeof this.itemKey === 'function' ? this.itemKey(item) : item[this.itemKey]
    },
    selectCategory(id) {
      if (id !== this.category) this.$emit('update:category', id)
    },
    retry() {
      this.$emit('retry')
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-catalog {
  --settings-catalog-control-height: 32px;
  --settings-control-background: var(--el-fill-color-light);
  --settings-control-hover-background: var(--el-fill-color);
  container: settings-catalog / inline-size;
  min-width: 0;
  color: var(--color-text-primary);
}

.settings-catalog__heading,
.settings-catalog__grid,
.settings-catalog__message,
.settings-catalog__empty {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--settings-catalog-content-width);
}

.settings-catalog__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
}

.settings-catalog__heading--divided {
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--el-border-color-light);
}

.settings-catalog__heading-title {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.settings-catalog__heading-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
  margin-inline-start: auto;
}

.settings-catalog__heading-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: inherit;
  gap: 8px;
  min-width: 0;
  max-width: 100%;

  :deep(.el-button) {
    height: var(--settings-catalog-control-height);
    min-height: var(--settings-catalog-control-height);
  }
}

.settings-catalog__heading--with-categories {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;

  .settings-catalog__heading-title {
    grid-column: 1;
    grid-row: 1;
  }

  .settings-catalog__heading-tools {
    grid-column: 2;
    grid-row: 1;
  }

  .settings-catalog__categories {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}

.settings-catalog__heading--grouped {
  .settings-catalog__heading-tools {
    flex-basis: 100%;
    width: 100%;
    justify-content: flex-start;
    margin-inline-start: 0;
  }

  .settings-catalog__heading-actions {
    margin-inline-start: auto;
  }
}

.settings-catalog__heading--actions-start {
  .settings-catalog__heading-actions {
    margin-inline-start: 0;
  }

  .settings-catalog__search {
    margin-inline-start: auto;
  }
}

.settings-catalog__total,
.settings-catalog__count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
}

.settings-catalog__categories {
  display: flex;
  flex: 1 1 360px;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.el-button.settings-catalog__category {
  --el-button-bg-color: transparent;
  --el-button-border-color: transparent;
  --el-button-text-color: var(--el-text-color-regular);
  height: auto;
  min-height: 30px;
  max-width: 100%;
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--list-corner-radius, 4px);
  font-size: 12px;
  line-height: 1.5;
  white-space: normal;

  :deep(> span) {
    flex-wrap: wrap;
    justify-content: center;
    gap: 5px;
    overflow-wrap: anywhere;
  }

  &.is-selected {
    --el-button-bg-color: var(--el-bg-color, #fff);
    box-shadow: 0 1px 4px rgb(0 0 0 / 7%);
  }
}

.settings-catalog__search {
  --el-input-height: var(--settings-catalog-control-height);
  flex: 0 1 var(--settings-catalog-search-width);
  width: var(--settings-catalog-search-width);
  height: var(--settings-catalog-control-height);
  min-width: 0;
  max-width: 100%;

  :deep(.el-input__wrapper) {
    border-radius: var(--list-corner-radius, 4px);
  }
}

.settings-catalog__heading--without-title {
  justify-content: flex-start;

  .settings-catalog__heading-tools {
    justify-content: flex-start;
    margin-inline-start: 0;
  }
}

.settings-catalog__heading--full-width {
  max-width: none;
}

.settings-catalog__grid {
  display: grid;
  grid-template-columns: var(--settings-catalog-grid-columns);
  justify-content: start;
  align-items: start;
  gap: 20px var(--settings-catalog-gap);
}

.settings-catalog__grid--equal-height {
  --settings-catalog-card-height: 100%;
  grid-auto-rows: 1fr;
  align-items: stretch;
}

.settings-catalog__grid--grouped {
  grid-template-rows: var(--settings-catalog-group-rows);
}

.settings-catalog__group-heading {
  display: flex;
  align-items: start;
  min-width: 0;
  width: 100%;
  align-self: start;
  // Keep the original 16px after a title, including when its group is collapsed.
  margin-block-end: -4px;

  h4 {
    width: 100%;
    min-width: 0;
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }
}

.settings-catalog__group-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 4px;
  margin: -4px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;

  &::before {
    flex: 0 0 3px;
    height: 1em;
    border-radius: 2px;
    background: var(--el-color-primary);
    content: '';
  }

  > span:first-child {
    flex: 0 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .settings-catalog__count,
  .el-icon {
    flex: 0 0 auto;
  }

  .el-icon {
    font-size: 12px;
  }

  &:hover {
    background: var(--settings-control-background);
  }

  &:active {
    background: var(--settings-control-hover-background);
  }
}

@media (hover: hover) {
  .settings-catalog__group-toggle[aria-expanded='true']:not(:hover):not(:focus-visible) .el-icon {
    opacity: 0;
  }
}

.settings-catalog__group-items {
  display: contents;
}

.settings-catalog__item {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.settings-catalog__message,
.settings-catalog__empty {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-catalog__message {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;

  .el-button {
    border-radius: var(--list-corner-radius, 4px);
  }
}

.settings-catalog__message--error {
  color: var(--el-color-danger);
}

.settings-catalog__empty {
  padding: 44px 16px;
  text-align: center;
}

@container settings-catalog (max-width: 600px) {
  .settings-catalog__heading--with-categories:not(.settings-catalog__heading--grouped) {
    display: flex;
  }

  .settings-catalog__heading-title {
    flex-basis: auto;
  }

  .settings-catalog__categories {
    order: 2;
    flex-basis: 100%;
    width: 100%;
  }
}
</style>
