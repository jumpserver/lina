<template>
  <div v-show="isExpand">
    <div
      v-if="(filters && filters.length > 0) || (summary && summary.length > 0)"
      :class="isExpand ? 'expand' : 'shrink'"
      class="quick-filter"
    >
      <div v-show="isExpand" class="quick-filter-wrap">
        <div v-if="filters" class="quick-filter-zone">
          <div
            v-for="category in iFilters"
            :key="category.label"
            class="item-zone"
            role="group"
            :aria-label="category.label"
          >
            <h5>{{ category.label }}</h5>
            <div class="filter-options">
              <el-tooltip
                v-for="option in category.options"
                :key="option.label"
                :content="option.help"
                :disabled="!option.help || $hideButtonTooltips"
                :persistent="false"
                :show-after="350"
                :hide-after="0"
                :enterable="false"
                :trigger-keys="[]"
                popper-class="quick-filter-help"
                placement="top"
              >
                <button
                  :class="option.active ? 'active' : ''"
                  class="item"
                  type="button"
                  :aria-pressed="option.active"
                  :aria-description="option.help"
                  @click="handleFilterClick(option)"
                >
                  {{ option.label }}
                  <span v-if="option.hasCount && option.count != null" class="item-count">
                    {{ option.count }}
                  </span>
                </button>
              </el-tooltip>
            </div>
          </div>
        </div>
        <div v-if="summary" class="summary-zone">
          <span v-for="item of iSummary" :key="item.title" class="summary-block">
            <SummaryCard
              :class="item.active ? 'active' : ''"
              :count="item.count"
              :title="item.title"
              @click="handleFilterClick(item)"
            />
          </span>
        </div>
      </div>
      <div class="quick-filter-actions">
        <!-- Keep the slot reserved so selecting the first filter does not reflow the options. -->
        <button
          :class="{ 'is-hidden': !activeFilters.length }"
          :disabled="!activeFilters.length"
          class="clear-filters"
          type="button"
          @click="clearFilters"
        >
          {{ $t('Clear') }}
        </button>
        <button
          :aria-label="$t('TreeActionCollapse')"
          :title="$t('TreeActionCollapse')"
          class="expand-bar"
          type="button"
          @click="toggle"
        >
          <el-icon aria-hidden="true"><ArrowUp /></el-icon>
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { isEqual } from 'lodash-es'
import SummaryCard from '@/components/Cards/SummaryCard/index.vue'
import { setUrlParam } from '@/utils/common/index'

export default {
  name: 'QuickFilter',
  components: { SummaryCard },
  props: {
    filters: {
      type: Array,
      default: () => []
    },
    summary: {
      type: Array,
      default: null
    },
    expand: {
      type: Boolean,
      default: true
    },
    tableUrl: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      iFilters: [],
      iSummary: [],
      filtered: {},
      activeFilters: [],
      reCount: false
    }
  },
  emits: ['update:expand', 'filter', 'active-change'],
  computed: {
    isExpand: {
      set(val) {
        this.$emit('update:expand', val)
      },
      get() {
        return this.expand
      }
    }
  },
  watch: {
    // Let the toolbar show active filters while this panel is collapsed.
    activeFilters: {
      deep: true,
      immediate: true,
      handler(filters) {
        this.$emit(
          'active-change',
          filters.filter((option) => option.active)
        )
      }
    },
    filters: {
      deep: true,
      handler() {
        const previous = this.iFilters
        this.iFilters = this.cleanFilters()
        for (const category of this.iFilters) {
          const oldCategory = previous.find((item) => item.label === category.label)
          if (!oldCategory) continue
          for (const option of category.options) {
            option.active = oldCategory.options.some(
              (old) => old.active && isEqual(old.filter, option.filter)
            )
          }
        }
        this.activeFilters = [
          ...this.activeFilters.filter((item) => item.category === 'summary'),
          ...this.iFilters.flatMap((category) => category.options).filter((option) => option.active)
        ]
        const filtered = this.getActiveQuery()
        if (!isEqual(filtered, this.filtered)) {
          this.filtered = filtered
          this.$emit('filter', filtered)
        }
        this.generateCount()
      }
    },
    tableUrl() {
      this.generateCount()
    }
  },
  mounted() {
    this.iFilters = this.cleanFilters()
    this.iSummary = this.cleanSummary()
    this.activeFilters = this.iFilters
      .flatMap((category) => category.options)
      .filter((option) => option.active)
    this.generateCount()
  },
  methods: {
    async generateCount() {
      this.iFilters.forEach((category) => {
        category.options.forEach((option) => {
          if (option.hasCount) {
            option.count = null
            this.getCount(option)
          }
        })
      })

      this.iSummary.forEach((item) => {
        item.count = null
        this.getCount(item)
      })
    },
    async getCount(item) {
      if (item.count || item.count === 0) {
        return item.count
      }
      if (!item.filter) {
        return '-'
      }
      let url = this.tableUrl
      for (const [k, v] of Object.entries({ ...item.filter, limit: 1 })) {
        url = setUrlParam(url, k, v)
      }
      const res = await this.$axios.get(url, { raw: 1 })
      item.count = res.data.count
      return item.count
    },
    cleanSummary() {
      if (!this.summary) {
        return []
      }
      return this.summary.map((item) => {
        return {
          category: 'summary',
          label: item.title,
          ...item,
          count: null,
          filter: item.filter || {},
          active: false
        }
      })
    },
    cleanFilters() {
      if (!this.filters) {
        return []
      }
      return this.filters.map((category) => {
        return {
          ...category,
          options: category.options.map((option) => {
            return {
              category: category.label,
              ...option,
              active: Boolean(option.active),
              filter: option.filter || {}
            }
          })
        }
      })
    },
    toggle() {
      this.isExpand = !this.isExpand
    },
    clearFilters() {
      for (const item of this.activeFilters) item.active = false
      this.activeFilters = []
      this.filtered = {}
      this.$emit('filter', this.filtered)
    },
    getActiveQuery() {
      return Object.assign({}, ...this.activeFilters.map((item) => item.filter))
    },
    // Search tags use strings while quick filters and table columns use booleans.
    conflictingKeys(query, options = this.activeFilters) {
      return options.flatMap(({ conflicts }) =>
        Object.keys(conflicts || {}).filter((key) => String(query[key]) === String(conflicts[key]))
      )
    },
    removeConflicts(query) {
      const remaining = this.activeFilters.filter((item) => {
        const conflict =
          Object.keys(item.filter).some((key) => Object.hasOwn(query, key)) ||
          this.conflictingKeys(query, [item]).length > 0
        if (conflict) item.active = false
        return !conflict
      })
      if (remaining.length === this.activeFilters.length) return
      this.activeFilters = remaining
      this.filtered = this.getActiveQuery()
      return this.filtered
    },
    handleFilterClick(option) {
      if (!option.active) {
        this.removeConflicts(option.filter)
        this.activeFilters.push(option)
      } else {
        this.activeFilters = this.activeFilters.filter((item) => {
          return item !== option
        })
      }
      option.active = !option.active
      this.filtered = this.getActiveQuery()
      this.$emit('filter', this.filtered)
    }
  }
}
</script>
<style lang="scss" scoped>
:global(.el-popper.quick-filter-help) {
  max-width: min(320px, calc(100vw - 24px));
  line-height: 1.6;
}

.quick-filter {
  display: flex;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  padding: 14px 12px 14px 16px;
  container: filter-panel / inline-size;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);
  background-color: var(--panel-background-color, #fff);

  &.shrink {
    background: inherit;
    padding: 0;
    border: 0;
  }

  .quick-filter-wrap {
    flex: 1;
    min-width: 0;
    max-height: min(38dvh, 320px);
    overflow: auto;
    overscroll-behavior: contain;

    .summary-zone {
      padding-top: 10px;
      display: flex;
      justify-content: space-between;
    }

    .summary-block {
      .active {
        :deep(.no-margins .num) {
          color: var(--color-primary);

          &::after {
            content: '\e720';
            font-family: element-icons !important;
            font-size: 13px;
            line-height: 1;
          }
        }
      }
    }
  }
}

.quick-filter-zone {
  // Categories flow side by side, each with its heading above a run of text options.
  display: flex;
  flex-wrap: wrap;
  gap: 14px 48px;

  .item-zone {
    min-width: 0;
  }

  h5 {
    margin: 0 0 6px;
    color: var(--el-text-color-primary);
    font-size: 12px;
    font-weight: 600;
    line-height: 18px;
  }

  .filter-options {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    row-gap: 4px;
  }

  .item {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    max-width: 100%;
    padding: 0;
    color: var(--el-text-color-regular);
    background: transparent;
    border: 0;
    font: inherit;
    font-size: 12px;
    line-height: 20px;
    overflow-wrap: anywhere;
    cursor: pointer;

    &:not(:last-child)::after {
      content: '';
      flex: none;
      width: 1px;
      height: 10px;
      margin: 0 9px 0 6px;
      background-color: var(--el-border-color);
    }

    &:hover {
      color: var(--el-text-color-primary);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
      border-radius: 2px;
    }

    &.active {
      color: var(--el-color-primary);
      text-decoration: underline currentColor 1px;
      text-underline-offset: 4px;
    }

    .item-count {
      color: var(--el-text-color-placeholder);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }

    &.active .item-count {
      color: inherit;
    }
  }
}

.quick-filter-actions {
  display: flex;
  flex: none;
  align-items: center;
  align-self: center;
  gap: 4px;

  button {
    padding: 0;
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 1px;
    }
  }

  .clear-filters {
    height: 26px;
    padding: 0 6px;
    color: var(--el-text-color-secondary);
    border-radius: var(--list-corner-radius, 4px);
    font-size: 12px;
    text-underline-offset: 3px;

    &:hover {
      text-decoration: underline;
    }

    &.is-hidden {
      visibility: hidden;
    }
  }

  .expand-bar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    color: var(--el-text-color-secondary);
    border-radius: var(--list-corner-radius, 4px);

    &:hover {
      color: var(--el-text-color-primary);
      background: var(--el-fill-color-light);
    }

    i {
      font-size: 14px;
    }
  }
}
</style>
