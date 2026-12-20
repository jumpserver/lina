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
            <div>
              <h5>{{ category.label }}</h5>
              <div class="filter-options">
                <button
                  v-for="option in category.options"
                  :key="option.label"
                  :class="option.active ? 'active' : ''"
                  class="item"
                  type="button"
                  :aria-pressed="option.active"
                  @click="handleFilterClick(option)"
                >
                  {{ option.label }}
                  <span v-if="option.hasCount">
                    <span>({{ option.count }})</span>
                  </span>
                </button>
              </div>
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
      <div class="expand-bar-wrap">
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
        const filtered = this.activeFilters.reduce(
          (query, option) => ({ ...query, ...option.filter }),
          {}
        )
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
    handleFilterClick(option) {
      if (!option.active) {
        this.activeFilters = this.activeFilters.filter((item) => {
          const conflict = Object.keys(item.filter).some((key) => {
            return Object.keys(option.filter).includes(key)
          })
          if (conflict) {
            item.active = false
          }
          return !conflict
        })
        this.activeFilters.push(option)
      } else {
        this.activeFilters = this.activeFilters.filter((item) => {
          return item !== option
        })
      }
      option.active = !option.active
      this.filtered = this.activeFilters.reduce((acc, item) => {
        return { ...acc, ...item.filter }
      }, {})
      this.$emit('filter', this.filtered)
    }
  }
}
</script>
<style lang="scss" scoped>
.quick-filter {
  display: flex;
  box-sizing: border-box;
  width: 100%;
  padding: 10px 12px;
  container: filter-panel / inline-size;
  margin-bottom: 0;
  justify-content: center;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: 4px;
  background-color: var(--panel-background-color, #fff);
  box-shadow: none;

  &.shrink {
    background: inherit;
    padding: 0;
    margin-bottom: 0;
    border: 0;
    box-shadow: none;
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

    .quick-filter-zone {
      display: grid;
      gap: 4px;
      grid-template-columns: minmax(0, 1fr);

      .item-zone > div {
        display: grid;
        grid-template-columns: clamp(78px, 14%, 132px) minmax(0, 1fr);
        align-items: start;
        gap: 6px;
      }

      h5 {
        margin: 0;
        padding: 5px 0;
        color: var(--el-text-color-regular);
        font-size: 12px;
        font-weight: 500;
        line-height: 18px;
        overflow-wrap: anywhere;
      }

      .filter-options {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 4px;
      }

      .item {
        min-height: 28px;
        max-width: 100%;
        padding: 4px 8px;
        color: var(--el-text-color-primary);
        background: transparent;
        border: 0;
        border-radius: var(--list-corner-radius, 4px);
        font: inherit;
        font-size: 12px;
        line-height: 18px;
        overflow-wrap: anywhere;
        cursor: pointer;

        &:hover {
          background: var(--el-fill-color-light);
        }

        &:focus-visible {
          outline: 2px solid var(--el-color-primary);
          outline-offset: -2px;
        }

        &.active {
          color: color-mix(in srgb, var(--el-color-primary) 60%, var(--el-text-color-primary));
          background: var(--el-color-primary-light-9);
          font-weight: 600;
          box-shadow: inset 0 0 0 1px var(--el-color-primary-light-5);
        }
      }

      @container filter-panel (width < 480px) {
        .item-zone > div {
          grid-template-columns: 58px minmax(0, 1fr);
          gap: 0;
        }

        .item {
          padding-inline: 5px;
        }
      }
    }
  }
}

.expand-bar-wrap {
  display: flex;
  flex: 0 0 30px;
  align-items: center;
  justify-content: flex-end;
  align-self: flex-start;

  .expand-bar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    color: var(--color-text-secondary);
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    background: transparent;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      color: var(--color-primary);
    }

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }

    i {
      font-size: 12px;
    }
  }
}
</style>
