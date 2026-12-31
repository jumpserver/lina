<template>
  <section
    class="settings-catalog settings-data-form"
    :class="{ 'settings-data-form--pointer': pointerInteraction }"
    :style="catalogStyle"
    :aria-label="title || undefined"
    :aria-busy="loading"
    @reveal-setting="revealItem($event.detail)"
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
          :aria-label="item.count == null ? undefined : `${item.label} (${item.count})`"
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
      <div
        v-if="searchable || $slots['heading-actions']"
        class="settings-catalog__heading-tools"
        :class="{ 'settings-catalog__heading-tools--collapsible': searchable && collapsibleSearch }"
      >
        <template v-for="tool in toolbarOrder" :key="tool">
          <SettingsCatalogSearch
            v-if="tool === 'search' && searchable"
            :query="query"
            :placeholder="searchPlaceholder || title"
            :search-fields="searchFields"
            :width="searchWidth"
            :collapsible-search="collapsibleSearch"
            :search-shortcut="searchShortcut"
            :show-shortcut-hint="showShortcutHint"
            :show-search-icon="showSearchIcon"
            @update:query="$emit('update:query', $event)"
          />
          <div
            v-else-if="tool === 'actions' && $slots['heading-actions']"
            class="settings-catalog__heading-actions"
          >
            <slot name="heading-actions" />
          </div>
        </template>
      </div>
    </header>
    <el-button
      v-if="revealedId"
      class="settings-catalog__restore"
      link
      type="primary"
      @click="revealedId = null"
    >
      {{ $t('SettingsSearch.RestoreFilter') }}
    </el-button>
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
      v-if="!empty || revealedId"
      class="settings-catalog__grid"
      :class="{
        'settings-catalog__grid--equal-height': equalHeight,
        'settings-catalog__grid--grouped': grouped && !hideGroupHeadings
      }"
      :style="gridStyle"
    >
      <template v-if="grouped">
        <div
          v-for="layout in groupLayouts"
          :key="layout.group.id"
          class="settings-catalog__group"
          :style="{ gridRow: 'span ' + (layout.expanded ? layout.cardRows + 1 : 1) }"
        >
          <div
            v-if="!hideGroupHeadings"
            class="settings-catalog__group-heading settings-section-heading"
          >
            <h4>
              <SettingsSectionToggle
                marked
                class="settings-catalog__group-toggle"
                :expanded="layout.expanded"
                :aria-controls="groupItemsId(layout.group)"
                @toggle="toggleGroup(layout)"
              >
                <span>{{ layout.group.label }}</span>
                <span
                  v-if="layout.group.count !== undefined && layout.group.count !== null"
                  class="settings-catalog__count"
                >
                  {{ layout.group.count }}
                </span>
              </SettingsSectionToggle>
            </h4>
          </div>
          <div
            v-show="hideGroupHeadings || layout.expanded"
            :id="groupItemsId(layout.group)"
            class="settings-catalog__group-items"
          >
            <div
              v-for="item in layout.group.items"
              :key="itemId(item)"
              :data-setting-card="itemId(item)"
              class="settings-catalog__item"
            >
              <slot name="item" :item="item" :group="layout.group" />
            </div>
          </div>
        </div>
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
import SettingsCatalogSearch from './SettingsCatalogSearch.vue'
import SettingsSectionToggle from './SettingsSectionToggle.vue'
import './controlStyles.scss'

const MIN_CARD_WIDTH = 330
const PREFERRED_CARD_WIDTH = 360
const GRID_GAP = 16

export default {
  name: 'SettingsCatalog',
  components: { SettingsCatalogSearch, SettingsSectionToggle },
  mixins: [inputModality],
  props: {
    title: { type: String, default: '' },
    total: { type: [Number, String], default: null },
    grouped: Boolean,
    hideGroupHeadings: Boolean,
    groups: { type: Array, default: () => [] },
    unfilteredGroups: { type: Array, default: () => [] },
    itemKey: { type: [String, Function], default: 'id' },
    cardMinWidth: { type: Number, default: MIN_CARD_WIDTH },
    cardMaxWidth: { type: Number, default: PREFERRED_CARD_WIDTH },
    categories: { type: Array, default: () => [] },
    category: { type: [Number, String], default: '' },
    query: { type: String, default: '' },
    searchable: { type: Boolean, default: true },
    searchPlaceholder: { type: String, default: '' },
    searchFields: { type: Array, default: () => [] },
    searchShortcut: Boolean,
    collapsibleSearch: Boolean,
    showShortcutHint: Boolean,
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
    return { columnCount: 1, expandedGroups: {}, searchGroups: {}, revealedId: null }
  },
  computed: {
    toolbarOrder() {
      return this.actionsPosition === 'start' ? ['actions', 'search'] : ['search', 'actions']
    },
    catalogStyle() {
      return {
        '--settings-catalog-content-width': this.grouped
          ? `${this.columnCount * this.cardMaxWidth + (this.columnCount - 1) * GRID_GAP}px`
          : '100%'
      }
    },
    visibleGroups() {
      if (this.revealedId) {
        return this.unfilteredGroups
          .map((group) => ({
            ...group,
            items: group.items.filter((item) => this.itemId(item) === this.revealedId),
            count: 1
          }))
          .filter((group) => group.items.length)
      }
      return this.groups.filter((group) => Array.isArray(group.items) && group.items.length)
    },
    groupLayouts() {
      return this.visibleGroups.map((group) => {
        const expanded = this.query.trim()
          ? (this.searchGroups[group.id] ?? true)
          : (this.expandedGroups[group.id] ?? true)
        const cardRows = Math.ceil(group.items.length / this.columnCount)
        return { group, expanded, cardRows }
      })
    },
    groupRowTracks() {
      if (!this.grouped || this.hideGroupHeadings) return undefined
      // Keep every group in one grid so card rows share a height. The same
      // measured column count controls placement and the explicit title tracks.
      const cardTrack = this.equalHeight ? 'minmax(min-content, 1fr)' : 'auto'
      return {
        '--settings-catalog-group-rows':
          this.groupLayouts
            .map(({ expanded, cardRows }) => {
              if (!expanded) return 'auto'
              return `auto repeat(${cardRows}, ${cardTrack})`
            })
            .join(' ') || 'none'
      }
    },
    gridStyle() {
      // Don't reserve empty tracks when a short list fits on one row.
      const columns = this.hideGroupHeadings
        ? Math.min(
            this.columnCount,
            this.visibleGroups.reduce((n, group) => n + group.items.length, 0) || 1
          )
        : this.columnCount
      return {
        '--settings-catalog-columns': columns,
        '--settings-catalog-card-max-width': `${this.cardMaxWidth}px`,
        '--settings-catalog-gap': `${GRID_GAP}px`,
        '--settings-catalog-grid-columns': `repeat(${columns}, minmax(0, var(--settings-catalog-card-max-width)))`,
        ...this.groupRowTracks
      }
    }
  },
  watch: {
    groups() {
      this.revealedId = null
    },
    query() {
      // Reveal matches without losing the user's collapsed groups when search is cleared.
      this.searchGroups = {}
    }
  },
  mounted() {
    this.observeCatalogWidth()
  },
  activated() {
    this.observeCatalogWidth()
  },
  deactivated() {
    this.stopCatalogObserver()
  },
  beforeUnmount() {
    this.stopCatalogObserver()
  },
  methods: {
    revealItem(id) {
      // Reveal a filtered-out card without overwriting the local query or status.
      const contains = (group) => group.items.some((item) => this.itemId(item) === id)
      const match = this.groups.find(contains)
      const group = match || this.unfilteredGroups.find(contains)
      this.revealedId = !match && group ? id : null
      if (!group) return
      const states = this.query.trim() ? this.searchGroups : this.expandedGroups
      states[group.id] = true
    },
    updateColumnCount(width) {
      // A hidden keep-alive tab must not overwrite its last measured layout.
      if (!Number.isFinite(width) || width <= 0) return
      // A larger cap lets cards use spare space without dropping a column.
      const cardWidth =
        width >= 3 * PREFERRED_CARD_WIDTH + 2 * GRID_GAP
          ? Math.max(this.cardMinWidth, PREFERRED_CARD_WIDTH)
          : this.cardMinWidth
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
    toggleGroup({ group, expanded }) {
      const states = this.query.trim() ? this.searchGroups : this.expandedGroups
      states[group.id] = !expanded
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
  container: settings-catalog / inline-size;
  min-width: 0;
  color: var(--color-text-primary);
}

.settings-catalog__restore {
  min-height: var(--settings-catalog-control-height);
  margin-block: -12px 8px;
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

.settings-catalog__heading-tools--collapsible {
  flex-wrap: nowrap;

  // Base the breakpoint on the whole toolbar. Hiding the filter must not
  // make the search field switch back to desktop mode mid-interaction.
  @container settings-catalog (width < 560px) {
    &:has(.settings-catalog__search-area.is-open) .settings-catalog__heading-actions {
      display: none;
    }

    :deep(.settings-catalog__search-area:not(.is-open) .settings-catalog__search-trigger) {
      display: inline-flex;
    }

    :deep(.settings-catalog__search-area:not(.is-open) .settings-catalog__search) {
      display: none;
    }

    :deep(.settings-catalog__search-area.is-open .settings-catalog__search) {
      flex: 1;

      @media (prefers-reduced-motion: no-preference) {
        animation: expand-catalog-search 160ms ease-out;
      }
    }
  }
}

@keyframes expand-catalog-search {
  from {
    clip-path: inset(
      0 0 0 calc(100% - var(--settings-catalog-control-height)) round var(--list-corner-radius, 4px)
    );
  }
  to {
    clip-path: inset(0 round var(--list-corner-radius, 4px));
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

  :deep(.settings-catalog__search) {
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

.settings-catalog__group {
  display: contents;
}

.settings-catalog__grid--grouped {
  grid-template-rows: var(--settings-catalog-group-rows);

  // Bound each sticky heading to its group while sharing card heights across groups.
  .settings-catalog__group {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: var(--settings-catalog-grid-columns);
    grid-template-rows: subgrid;
    align-self: stretch;
    align-items: inherit;
    gap: inherit;
    min-width: 0;
  }
}

.settings-catalog__group-heading {
  grid-column: 1 / -1;
  min-width: 0;
  width: 100cqi;
  align-self: start;
  // Keep the title baseline and 16px gap to the cards with the larger hit area.
  margin-block: -6px -10px;
  --settings-section-background: var(--page-content-background-color, #f3f3f4);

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
  > span:first-child {
    flex: 0 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .settings-catalog__count {
    flex: 0 0 auto;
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
