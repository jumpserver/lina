<template>
  <div class="quick-filter">
    <div class="quick-filter-options">
      <div
        v-for="category in groups"
        :key="category.key || category.label"
        class="item-zone"
        role="group"
        :aria-label="category.label"
      >
        <div v-if="category.label !== $t('QuickFilter')" class="quick-filter-heading">
          <span v-button-tooltip.overflow.verbatim="category.label">{{ category.label }}</span>
        </div>
        <button
          v-for="option in category.options"
          :key="option.label"
          v-button-tooltip="option.help || option.label"
          class="item"
          type="button"
          :aria-pressed="appliedFilters.has(option)"
          :aria-description="$tooltipText(option.help)"
          @click="handleFilterClick(option)"
        >
          <component
            :is="FilterValueIcon"
            quick
            :icon="quickFilterIcon(option)"
            :field="option.choiceField"
            :value="option.filter?.[option.choiceField]"
            class="item-icon filter-option-icon"
          />
          <span class="item-label">{{ option.label }}</span>
          <span v-if="option.hasCount" class="item-count">{{ option.count ?? '–' }}</span>
          <span class="item-check filter-option-icon" aria-hidden="true">
            <svg-icon v-if="appliedFilters.has(option)" icon-class="tree-check" />
          </span>
        </button>
      </div>
    </div>
    <div v-if="appliedFilters.size" class="quick-filter-footer">
      <span>{{ $t('Selected') }} {{ appliedFilters.size }}</span>
      <el-button link size="small" class="clear-filters" @click="clearFilters">{{
        $t('Clear')
      }}</el-button>
    </div>
  </div>
</template>

<script>
import { isEqual } from 'lodash-es'
import { setUrlParam } from '@/utils/common/index'
import { quickFilterIcon } from '../../TagSearch/fieldIcon'
import FilterValueIcon from '../../FilterValueIcon.vue'

export default {
  name: 'QuickFilter',
  props: {
    currentQuery: { type: Object, default: () => ({}) },
    filters: {
      type: Array,
      default: () => []
    },
    summary: {
      type: Array,
      default: null
    },
    tableUrl: {
      type: String,
      default: ''
    }
  },
  setup() {
    return { quickFilterIcon, FilterValueIcon }
  },
  data() {
    return {
      iFilters: [],
      iSummary: [],
      filtered: {},
      activeFilters: []
    }
  },
  emits: ['filter', 'active-change', 'remove-matching'],
  computed: {
    groups() {
      const groups = this.iFilters.filter((category) => category.options.length)
      if (this.iSummary.length) {
        groups.push({ key: 'summary', label: this.$t('QuickFilter'), options: this.iSummary })
      }
      return groups
    },
    // A checked option can also come from a header or a submitted search.
    appliedFilters() {
      return new Set(this.groups.flatMap(({ options }) => options.filter(this.isApplied)))
    }
  },
  watch: {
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
          hasCount: true,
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
            const keys = Object.keys(option.filter || {})
            return {
              category: category.label,
              ...option,
              choiceField: keys.length === 1 ? keys[0] : undefined,
              active: Boolean(option.active),
              filter: option.filter || {}
            }
          })
        }
      })
    },
    clearFilters() {
      const fields = [...this.appliedFilters].flatMap((option) => Object.keys(option.filter))
      this.$emit('remove-matching', fields)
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
    supportsFilters(filters) {
      return filters.every((filter) =>
        this.groups.some(({ options }) => options.some((item) => isEqual(filter, item.filter)))
      )
    },
    restoreFilters(filters = []) {
      const available = this.groups.flatMap(({ options }) => options)
      for (const item of available) {
        item.active = filters.some((filter) => isEqual(filter, item.filter))
      }
      this.activeFilters = available.filter((item) => item.active)
      this.filtered = this.getActiveQuery()
      return this.filtered
    },
    isApplied(option) {
      if (option.active) return true
      const entries = Object.entries(option.filter)
      return (
        entries.length > 0 &&
        entries.every(
          ([key, value]) =>
            value !== '' &&
            value != null &&
            String(this.currentQuery?.[key]).toLowerCase() === String(value).toLowerCase()
        )
      )
    },
    removeConflicts(query, fields = Object.keys(query)) {
      const remaining = this.activeFilters.filter((item) => {
        const conflict =
          Object.keys(item.filter).some((key) => fields.includes(key)) ||
          this.conflictingKeys(query, [item]).length > 0
        if (conflict) item.active = false
        return !conflict
      })
      if (remaining.length === this.activeFilters.length) return
      this.activeFilters = remaining
      this.filtered = this.getActiveQuery()
      return this.filtered
    },
    changeScope(option, key, value) {
      const expected = { ...option.filter, [key]: value }
      const next = this.groups
        .flatMap((group) => group.options)
        .find(
          ({ filter }) =>
            Object.hasOwn(filter, key) &&
            isEqual({ ...filter, [key]: String(filter[key]) }, expected)
        )
      if (next && !next.active) this.handleFilterClick(next)
    },
    handleFilterClick(option) {
      if (!option.active && this.isApplied(option)) {
        this.$emit('remove-matching', Object.keys(option.filter))
        return
      }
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
@use '@/styles/mixin';
@use '@/styles/dropdown-menu' as menu;

.quick-filter {
  display: flex;
  flex-direction: column;
  max-height: inherit;
}

.quick-filter-options {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.item-zone + .item-zone::before {
  content: '';
  display: block;
  @include menu.divider;
}

.quick-filter-heading {
  @include menu.heading(10px);
  display: flex;
  align-items: center;
  color: var(--dropdown-muted-color);
}

.quick-filter-footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  padding: 5px 6px 0 10px;
  color: var(--dropdown-muted-color);
  border-top: 1px solid var(--el-border-color-lighter);

  .clear-filters {
    min-height: 0;
    height: 24px;
    padding: 0 4px;
    color: var(--dropdown-text-color);
    font-size: menu.$font-size;
    &:hover,
    &:focus-visible {
      outline: none;
      background-color: var(--dropdown-item-bg);
    }
  }
}

.item-label,
.quick-filter-heading span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item {
  @include mixin.dropdown-item;
  display: flex;
  align-items: center;
  width: 100%;
  height: menu.$row-height;
  padding: 0 10px;
  gap: 10px;
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  cursor: pointer;
  &:hover,
  &:focus-visible {
    outline: none;
    background-color: var(--dropdown-item-bg);
  }
  .item-label {
    margin-inline-end: auto;
  }
  .item-count {
    min-width: 20px;
    padding: 0 6px;
    border-radius: 8px;
    font-size: 11px;
    line-height: 16px;
    font-variant-numeric: tabular-nums;
    color: var(--dropdown-muted-color);
    background-color: color-mix(in srgb, var(--el-text-color-primary) 7%, transparent);
  }
}
</style>
