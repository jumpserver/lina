<template>
  <div :class="{ 'has-selected-field': hasSelectedField }" class="filter-field">
    <span class="search-leading-icon" aria-hidden="true">
      <svg-icon icon-class="search" />
    </span>
    <div
      v-if="filteredFields.length > 0"
      :class="{
        'is-empty': !hasSelectedField,
        'is-open': cascaderVisible
      }"
      class="filter-selector"
      @click.capture.stop.prevent="openFilterMenu"
    >
      <span
        v-if="hasSelectedField"
        v-button-tooltip="!cascaderVisible && filterSelectorLabel"
        class="filter-selector__label"
      >
        {{ filterSelectorLabel }}
      </span>

      <el-cascader
        ref="Cascade"
        v-model="fieldMenuValue"
        :aria-label="$t('Filter')"
        class="filter-cascader"
        :fallback-placements="['top-start']"
        :options="filteredFields"
        placement="bottom-start"
        :popper-options="fieldMenuPopperOptions"
        :props="cascaderConfig"
        :popper-class="`tag-search-field-popper ${fieldMenuClass}`"
        @change="handleMenuItemChange"
        @expand-change="positionFieldSubmenu"
        @visible-change="handleCascaderVisibleChange"
      >
        <template #default="{ node, data }">
          <span
            :class="{
              'has-checkbox': isMultiChoiceNode(node),
              'has-radio': isSingleChoiceNode(node),
              'is-current-field': isCurrentFieldOption(node, data)
            }"
            class="field-menu-option"
            @click="handleFieldOptionClick($event, node, data)"
          >
            <span v-button-tooltip.overflow="data.label" class="field-menu-option__label">
              {{ data.label }}
            </span>
            <span
              v-if="isMultiChoiceNode(node)"
              :class="{ 'is-checked': isChoiceValueSelected(node, data) }"
              aria-hidden="true"
              class="choice-value-checkbox"
            />
            <span
              v-if="isSingleChoiceNode(node)"
              :class="{ 'is-checked': isSingleChoiceValueSelected(node, data) }"
              aria-hidden="true"
              class="choice-value-radio"
            />
          </span>
        </template>
      </el-cascader>
    </div>

    <el-dropdown
      v-if="supportsOperatorSelection"
      ref="OperatorDropdown"
      v-bind="operatorMenuProps"
      :class="{ 'is-open': operatorMenuVisible }"
      :hide-timeout="100"
      :show-timeout="0"
      class="filter-selector operator-selector"
      popper-class="tag-search-operator-popper"
      trigger="click"
      @command="handleOperatorChange"
      @visible-change="handleOperatorVisibleChange"
    >
      <span
        :aria-label="operatorLabel"
        v-button-tooltip="operatorLabel"
        class="operator-selector__trigger"
      >
        <span class="operator-selector__symbol" :data-symbol="operatorSymbol">{{
          operatorSymbol
        }}</span>
      </span>
      <template #dropdown>
        <el-dropdown-menu
          ref="OperatorMenu"
          :aria-label="$t('SearchOperatorTitle')"
          @focus.self="focusCurrentOperator"
        >
          <template v-for="(group, groupIndex) in operatorGroups" :key="group.label">
            <li v-if="groupIndex" class="operator-menu__divider" role="separator" />
            <li class="operator-menu__group-title" role="presentation">
              {{ group.label }}
            </li>
            <el-dropdown-item
              v-for="option in group.options"
              :key="option.value"
              :class="{ 'is-active': option.value === filterOperator }"
              :aria-current="option.value === filterOperator ? 'true' : undefined"
              :command="option.value"
            >
              <span
                v-button-tooltip="getOperatorDescription(option.value)"
                class="operator-option__content"
              >
                <span class="operator-option__label">{{ option.label }}</span>
                <span class="operator-option__symbol">{{ option.symbol }}</span>
              </span>
            </el-dropdown-item>
          </template>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <span
      v-else-if="hasOperatorDisplay"
      :aria-label="operatorLabel"
      v-button-tooltip="operatorLabel"
      class="filter-selector operator-selector operator-selector--static"
    >
      <span class="operator-selector__symbol" :data-symbol="operatorSymbol">{{
        operatorSymbol
      }}</span>
    </span>

    <el-input
      ref="SearchInput"
      v-model="filterValue"
      v-button-tooltip="searchHint"
      class="search-input jms-input-spacing"
      :placeholder="$t('Search')"
      :aria-label="$t('Search')"
      :aria-description="$t('SearchShortcutPlaceholder')"
      aria-keyshortcuts="/"
      enterkeyhint="search"
      :validate-event="false"
      @blur="handleBlur"
      @click.stop
      @compositionend="handleCompositionEnd"
      @compositionstart="handleCompositionStart"
      @focus="handleFocus"
      @input="handleSearchInput"
      @keydown.backspace="handleFieldBackspace"
      @keydown.down="handleFieldMenuKeydown"
      @keydown.esc.stop.prevent="handleSearchEscape"
      @keyup.enter="handleEnter"
      @mousedown.stop="handleInputMouseDown"
      @mouseup.stop
    >
      <template #suffix>
        <button
          v-if="hasSearchValue"
          v-button-tooltip="$t('Clear')"
          :aria-label="$t('Clear')"
          class="clear-draft-button"
          type="button"
          @click.stop="handleClearSearchDraft"
          @mousedown.stop.prevent
        >
          <el-icon aria-hidden="true"><CircleCloseFilled /></el-icon>
        </button>
        <kbd v-else-if="!hasSearchInteraction" class="keydown-focus" aria-hidden="true">/</kbd>
      </template>
    </el-input>
  </div>
</template>

<script>
import { autoUpdate, computePosition, flip, hide, offset, shift } from '@floating-ui/dom'
import * as _ from 'lodash-es'
import { isVisible } from '@/components/Settings/searchShortcut'
import { bulkActionMenuProps } from '../actionMenu'

const OPERATOR_MENU_FOCUS_DELAY = 320
const FIELD_SUBMENU_MIN_WIDTH = 160
const FIELD_SUBMENU_GAP = 4
const FIELD_MENU_EDGE = 8

export default {
  name: 'TagSearch',
  emits: ['blur', 'conditions-change', 'interaction-change', 'request-focus', 'tag-search'],
  props: {
    config: {
      type: Object,
      default: () => ({})
    },
    options: {
      type: Array,
      default: () => []
    },
    getUrlQuery: {
      type: Boolean,
      default: () => false
    },
    default: {
      type: Object,
      default: null
    },
    searchConfig: {
      type: Object,
      default: () => ({})
    },
    closeOnSingleChoice: Boolean,
    fieldMenuClass: {
      type: String,
      default: ''
    },
    alignFieldMenuRight: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      filterKey: 'search',
      filterValue: '',
      filterOperator: 'icontains_any',
      valueLabel: '',
      fieldMenuValue: null,
      clearFieldQueryOnClose: false,
      stopFieldSubmenu: null,
      filterTags: this.default || {},
      focus: false,
      cascaderVisible: false,
      fieldMenuOpenTimer: null,
      waitForInputClickToOpenFieldMenu: false,
      pendingFieldFocusSearchInput: false,
      operatorMenuProps: bulkActionMenuProps,
      operatorMenuVisible: false,
      pendingOperatorFocusSearchInput: false,
      operatorFocusTimer: null,
      isComposing: false,
      skipNextEnter: false,
      visibilityObserver: null,
      searchInViewport: true,
      restoreFieldMenuOnVisible: false,
      restoreOperatorMenuOnVisible: false
    }
  },
  computed: {
    fieldMenuPopperOptions() {
      return {
        modifiers: [
          {
            name: 'offset',
            options: {
              offset: ({ popper }) => {
                const input = this.$el.parentElement.getBoundingClientRect()
                const left = this.alignFieldMenuRight ? input.right - popper.width : input.left
                // Leave room for longer choices without moving the field menu between hovers.
                const rightSpace = window.innerWidth - left - popper.width
                const requiredSpace = FIELD_SUBMENU_MIN_WIDTH + FIELD_SUBMENU_GAP + FIELD_MENU_EDGE
                const x = Math.max(left, rightSpace) < requiredSpace ? FIELD_MENU_EDGE : left
                return [x - this.$el.getBoundingClientRect().left, 4]
              }
            },
            effect: ({ instance }) => {
              const observer = new ResizeObserver(() => instance.update())
              observer.observe(this.$el)
              const toolbar = this.$el.closest('.table-action__toolbar')
              if (toolbar) observer.observe(toolbar)
              return () => observer.disconnect()
            }
          },
          {
            name: 'preventOverflow',
            options: { tether: false, padding: FIELD_MENU_EDGE, altAxis: true }
          }
        ]
      }
    },
    cascaderConfig() {
      return {
        ...this.config,
        // Use the cascader's hover zone for mouse travel and keep tap-to-expand on touch.
        expandTrigger: this.$hideButtonTooltips ? 'click' : 'hover'
      }
    },
    selectorOptions() {
      return this.options.filter((field) => field.value !== 'search')
    },
    filteredFields() {
      // When switching fields, keep the value draft separate from field lookup.
      if (this.hasSelectedField) return this.selectorOptions
      const query = String(this.filterValue ?? '')
        .trim()
        .toLowerCase()
      if (!query) return this.selectorOptions
      return this.selectorOptions.filter((field) =>
        [field.label, field.value].some((text) =>
          String(text ?? '')
            .toLowerCase()
            .includes(query)
        )
      )
    },
    defaultFilterKey() {
      return 'search'
    },
    hasSelectedField() {
      return this.filterKey !== 'search' && !!this.keyLabel
    },
    hasSearchValue() {
      if (typeof this.filterValue === 'string') {
        return this.filterValue.trim() !== ''
      }
      return this.filterValue != null
    },
    hasSearchInteraction() {
      return (
        this.focus ||
        this.hasSearchValue ||
        this.hasSelectedField ||
        this.cascaderVisible ||
        this.operatorMenuVisible
      )
    },
    keyLabel() {
      if (!this.filterKey) return ''
      for (const field of this.options) {
        if (field.value === this.filterKey) {
          return field?.label
        }
      }
      return ''
    },
    filterSelectorLabel() {
      return this.keyLabel
    },
    supportsOperatorSelection() {
      return this.hasOperatorDisplay && this.supportedOperators.length > 0
    },
    hasOperatorDisplay() {
      if (!this.hasSelectedField) {
        return false
      }
      return !this.isFixedChoiceOption(this.getOptionByKey(this.filterKey))
    },
    supportedOperators() {
      return this.getSupportedOperators(this.filterKey)
    },
    operatorGroups() {
      const groups = [
        {
          label: this.$t('SearchOperatorSingleValueGroup'),
          options: [
            {
              value: 'icontains',
              symbol: ':',
              label: this.$t('SearchOperatorContains')
            },
            {
              value: 'exact',
              symbol: '=',
              label: this.$t('SearchOperatorEquals')
            },
            {
              value: 'startswith',
              symbol: '^',
              label: this.$t('SearchOperatorStartsWith')
            }
          ]
        },
        {
          label: this.$t('SearchOperatorMultipleValueGroup'),
          options: [
            {
              value: 'icontains_any',
              symbol: 'any',
              label: this.$t('SearchOperatorContainsAny')
            },
            {
              value: 'icontains_all',
              symbol: 'all',
              label: this.$t('SearchOperatorContainsAll')
            },
            {
              value: 'in',
              symbol: 'in',
              label: this.$t('SearchOperatorEqualsAny')
            }
          ]
        }
      ]
      return groups
        .map((group) => ({
          ...group,
          options: group.options.filter((option) => this.supportedOperators.includes(option.value))
        }))
        .filter((group) => group.options.length > 0)
    },
    operatorLabel() {
      return this.getOperatorLabel(this.filterOperator)
    },
    operatorSymbol() {
      return this.getOperatorSymbol(this.filterOperator)
    },
    conditionItems() {
      return Object.entries(this.filterTags).map(([conditionKey, condition]) => ({
        ...condition,
        key: condition.key || conditionKey,
        conditionKey,
        title: this.getTagTitle(condition)
      }))
    },
    filterMaps() {
      const data = {}
      const keyword = 'search'
      const appendValue = (queryKey, value) => {
        const currentValue = data[queryKey]
        if (currentValue === undefined) {
          data[queryKey] = value
        } else {
          data[queryKey] = Array.isArray(currentValue)
            ? [...currentValue, value]
            : [currentValue, value]
        }
      }
      const appendMergedValues = (queryKey, value) => {
        data[queryKey] =
          data[queryKey] === undefined
            ? this.mergeConditionValues(value)
            : this.mergeConditionValues(data[queryKey], value)
      }
      const appendContainsValue = (queryKey, value, forceAll = false) => {
        const baseKey = queryKey.replace(/__(?:icontains|icontains_all)$/, '')
        const containsKey = `${baseKey}__icontains`
        const containsAllKey = `${baseKey}__icontains_all`
        const hasPreviousValue =
          data[containsKey] !== undefined || data[containsAllKey] !== undefined

        if (!forceAll && !hasPreviousValue) {
          data[containsKey] = value
          return
        }
        if (data[containsKey] !== undefined) {
          appendMergedValues(containsAllKey, data[containsKey])
          delete data[containsKey]
        }
        appendMergedValues(containsAllKey, value)
      }
      const appendDefaultSearchBatch = (value) => {
        const batch = this.normalizeConditionValues(value).join('|')
        if (!batch) {
          return
        }
        data[keyword] = data[keyword] ? `${data[keyword]},${batch}` : batch
      }
      for (const conditionKey in this.filterTags) {
        const condition = this.filterTags[conditionKey]
        let key = condition.key || conditionKey
        const value = this.isBooleanOption(this.getOptionByKey(key))
          ? String(condition.value).toLowerCase()
          : condition.value
        if (key === '') {
          key = keyword
        }
        if (key.startsWith(keyword)) {
          const operator = condition.operator || this.getDefaultOperator(key, value)
          if (operator === 'icontains_all') {
            appendValue('search__icontains_all', value)
          } else {
            appendDefaultSearchBatch(value)
          }
        } else {
          const operator = condition.operator || this.getDefaultOperator(key, value)
          const queryKey = this.getQueryKeyForOperator(key, operator)
          if (this.isMethodOption(key)) {
            data[queryKey] = value
          } else if (this.isOverwriteOperator(operator)) {
            data[queryKey] = value
          } else if (operator === 'icontains_all') {
            appendContainsValue(queryKey, value, true)
          } else if (operator === 'icontains') {
            appendContainsValue(queryKey, value)
          } else {
            appendValue(queryKey, value)
          }
        }
      }
      return data
    },
    searchHint() {
      const hasInputContent = String(this.filterValue ?? '').length > 0
      if (this.focus || hasInputContent || this.cascaderVisible || this.operatorMenuVisible) {
        return ''
      }
      const operator = this.hasSelectedField ? this.filterOperator : 'icontains_any'
      return this.getOperatorDescription(operator)
    }
  },
  watch: {
    filteredFields(fields) {
      if (!fields.length) {
        this.$refs.Cascade?.togglePopperVisible?.(false)
      } else if (this.focus) {
        // This also covers fields that arrive after the input has been focused.
        this.scheduleFilterMenuOpen()
      }
    },
    hasSearchInteraction: {
      handler(value) {
        this.$emit('interaction-change', value)
      },
      immediate: true
    },
    options: {
      handler(newVal, oldVal) {
        if (newVal && newVal.length > 0) {
          if (
            this.filterKey !== this.defaultFilterKey &&
            !newVal.some((field) => field.value === this.filterKey)
          ) {
            this.filterKey = this.defaultFilterKey
          }
          const routeFilter = this.checkInTableColumns(newVal)
          if (oldVal.length > 0 && newVal.length !== oldVal.length) {
            const beforeRouteFilter = this.checkInTableColumns(oldVal)
            // 如果2次过滤的参数相同就不在重复请求
            if (_.isEqual(routeFilter, beforeRouteFilter)) {
              return
            }
          }
          this.filterTagSearch(routeFilter)
        }
      },
      deep: true
    },
    filterTags: {
      handler(newValue) {
        this.$emit('tag-search', this.filterMaps)
        this.$emit('conditions-change', this.conditionItems)
      },
      deep: true,
      immediate: true
    },
    $route(to, from) {
      if (from.query !== to.query) {
        this.filterTags = {}
        if (to.query && Object.keys(to.query).length) {
          const routeFilter = this.checkInTableColumns(this.options)
          this.filterTagSearch(routeFilter)
        }
      }
    }
  },
  mounted() {
    document.addEventListener('keyup', this.handleKeyUp)
    document.addEventListener('keydown', this.handleDocumentKeyDown, true)
    document.addEventListener('pointerdown', this.handleDocumentPointerDown, true)
    this.initVisibilityObserver()
  },
  beforeUnmount() {
    document.removeEventListener('keyup', this.handleKeyUp)
    document.removeEventListener('keydown', this.handleDocumentKeyDown, true)
    document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true)
    this.visibilityObserver?.disconnect()
    this.stopFieldSubmenu?.()
    clearTimeout(this.operatorFocusTimer)
    clearTimeout(this.fieldMenuOpenTimer)
  },
  methods: {
    initVisibilityObserver() {
      if (typeof IntersectionObserver === 'undefined' || !this.$el) {
        return
      }
      this.visibilityObserver = new IntersectionObserver(
        ([entry]) => this.handleSearchVisibilityChange(entry?.isIntersecting === true),
        { threshold: 0 }
      )
      this.visibilityObserver.observe(this.$el)
    },
    handleSearchVisibilityChange(visible) {
      if (visible === this.searchInViewport) {
        return
      }
      this.searchInViewport = visible
      if (!visible) {
        this.restoreFieldMenuOnVisible = this.cascaderVisible
        this.restoreOperatorMenuOnVisible = this.operatorMenuVisible
        if (this.cascaderVisible) {
          this.$refs.Cascade?.togglePopperVisible?.(false)
        }
        if (this.operatorMenuVisible) {
          this.$refs.OperatorDropdown?.handleClose?.()
        }
        return
      }

      const restoreFieldMenu = this.restoreFieldMenuOnVisible
      const restoreOperatorMenu = this.restoreOperatorMenuOnVisible
      this.restoreFieldMenuOnVisible = false
      this.restoreOperatorMenuOnVisible = false
      this.$nextTick(() => {
        if (restoreFieldMenu && this.filteredFields.length) {
          this.openFilterMenu()
        } else if (restoreOperatorMenu) {
          this.$refs.OperatorDropdown?.handleOpen?.()
        }
      })
    },
    focusSearch() {
      if (!this.$refs.SearchInput) {
        return false
      }
      this.$refs.SearchInput.focus()
      return true
    },
    handleFocus() {
      this.focus = true
      this.scheduleFilterMenuOpen()
    },
    handleInputMouseDown() {
      this.waitForInputClickToOpenFieldMenu = false
      this.scheduleFilterMenuOpen()
    },
    handleSearchInput() {
      this.waitForInputClickToOpenFieldMenu = false
      this.clearFieldQueryOnClose = false
      if (this.cascaderVisible && !this.hasSelectedField) this.resetFieldResults()
    },
    handleCompositionStart() {
      this.isComposing = true
    },
    handleCompositionEnd() {
      this.isComposing = false
      // 第一次 Enter 只确认输入法候选词。compositionend 会先于 keyup 触发，
      // 因此跳过紧随其后的 keyup，让第二次 Enter 再执行搜索。
      this.skipNextEnter = true
      setTimeout(() => {
        this.skipNextEnter = false
      }, 300)
    },
    handleEnter(event) {
      if (this.skipNextEnter) {
        this.skipNextEnter = false
        return
      }
      if (this.isComposing || event?.isComposing || event?.keyCode === 229) {
        return
      }
      this.$nextTick(() => this.handleConfirm())
    },
    handleBlur() {
      this.focus = false
      this.waitForInputClickToOpenFieldMenu = false
      this.$emit('blur')
    },
    // 获取url中的查询条件，判断是不是包含在当前查询条件里
    checkInTableColumns(options) {
      const searchFieldOptions = {}
      const queryInfoValues = options.map((i) => i.value)
      const routeQuery = this.getUrlQuery ? this.$route?.query : {}
      const routeQueryKeysLength = Object.keys(routeQuery).length
      if (routeQueryKeysLength < 1) return searchFieldOptions

      for (const [key, rawValue] of Object.entries(routeQuery)) {
        const values = Array.isArray(rawValue) ? rawValue : [rawValue]
        for (const value of values) {
          const valueDecode = decodeURI(value)
          const isSearch = ['search', 'search__icontains_any', 'search__icontains_all'].includes(
            key
          )

          if (isSearch) {
            const operator = key === 'search__icontains_all' ? 'icontains_all' : 'icontains_any'
            const batches =
              key === 'search' ? valueDecode.split(',').filter(Boolean) : [valueDecode]
            for (const batch of batches) {
              const conditionKey = this.getUniqueConditionStorageKey(
                'search',
                operator,
                searchFieldOptions
              )
              searchFieldOptions[conditionKey] = {
                key: 'search',
                label: '',
                value: key === 'search' ? batch.replace(/\|/g, ',') : batch,
                operator
              }
            }
            continue
          }

          const normalizedKey = this.getTagKeyFromQueryKey(key)
          if (queryInfoValues.includes(normalizedKey)) {
            const operator = this.getCompatibleOperator(
              this.getOperatorFromQueryKey(key),
              valueDecode,
              normalizedKey
            )
            const conditionKey = this.getUniqueConditionStorageKey(
              normalizedKey,
              operator,
              searchFieldOptions
            )
            searchFieldOptions[conditionKey] = this.getInQueryInfoFields(
              normalizedKey,
              value,
              operator
            )
          }
        }
      }
      return searchFieldOptions
    },
    getInQueryInfoFields(key, value, operator = 'exact') {
      let searchFieldOption = {}
      let valueDecode = decodeURI(value)
      const currentOptions = this.options || []

      for (let k = 0, len = currentOptions.length; k < len; k++) {
        const current = currentOptions[k]
        if (key === current.value) {
          const curChildren = current.children || []
          if (this.isBooleanOption(current)) {
            const normalizedValue = String(valueDecode).toLowerCase()
            if (normalizedValue === 'true' || normalizedValue === 'false') {
              valueDecode = normalizedValue
            }
          }
          searchFieldOption = {
            ...current,
            key,
            label: current.label,
            value: valueDecode,
            operator
          }

          if (curChildren.length > 0) {
            for (const item of curChildren) {
              if (valueDecode === String(item.value)) {
                searchFieldOption.valueLabel = item.label
                break
              }
            }
          }
          break
        }
      }

      return searchFieldOption
    },
    filterTagSearch(routeFilter) {
      const asFilterTags = _.cloneDeep(this.filterTags)
      this.filterTags = {
        ...asFilterTags,
        ...routeFilter
      }
    },
    getValueLabel(key, value) {
      for (const field of this.options) {
        if (field.value !== key) {
          continue
        }
        if (!field.children) {
          continue
        }
        for (const child of field.children) {
          if (String(child.value) === String(value)) {
            return child.label
          }
        }
      }
      return ''
    },
    getTagTitle(tag) {
      let operator = tag?.operator || this.getDefaultOperator(tag?.key, tag?.value)
      if (this.isSearchKey(tag?.key) && !this.hasMultipleConditionValues(tag?.value)) {
        operator = 'icontains'
      }
      const operatorLabel = this.getOperatorLabel(operator)
      const label = tag?.label ? `${tag.label} ${operatorLabel}: ` : `${operatorLabel}: `
      const value =
        tag?.valueLabel !== '' && tag?.valueLabel != null ? tag.valueLabel : (tag?.value ?? '')
      return `${label}${value}`
    },
    normalizeConditionValues(value) {
      const values = Array.isArray(value) ? value : [value]
      return values
        .flatMap((item) => {
          if (typeof item !== 'string') {
            return item == null ? [] : [String(item)]
          }
          return item.split(/[,，\r\n]+/)
        })
        .map((item) => item.trim())
        .filter(Boolean)
    },
    mergeConditionValues(...values) {
      const seen = new Set()
      return values
        .flatMap((value) => this.normalizeConditionValues(value))
        .filter((value) => {
          if (seen.has(value)) {
            return false
          }
          seen.add(value)
          return true
        })
        .join(',')
    },
    hasMultipleConditionValues(value) {
      return this.normalizeConditionValues(value).length > 1
    },
    getOptionByKey(key) {
      return this.options.find((field) => field.value === key)
    },
    getConditionStorageKey(key, operator) {
      return `${key}::${operator}`
    },
    getUniqueConditionStorageKey(key, operator, conditions = this.filterTags) {
      const baseKey = this.getConditionStorageKey(key, operator)
      if (!conditions[baseKey]) {
        return baseKey
      }
      let index = 2
      while (conditions[`${baseKey}::${index}`]) {
        index += 1
      }
      return `${baseKey}::${index}`
    },
    isSearchKey(key = this.filterKey) {
      return !key || key === this.defaultFilterKey || key.startsWith('search_')
    },
    isFixedChoiceOption(option) {
      return (
        option?.type === 'boolean' ||
        option?.type === 'choice' ||
        option?.type === 'labeled_choice' ||
        (option?.children && option.children.length > 0)
      )
    },
    isBooleanOption(option) {
      return option?.type === 'boolean' || option?.isBooleanChoice === true
    },
    isMethodOption(key) {
      return this.getOptionByKey(key)?.custom === true
    },
    isOverwriteOperator(operator) {
      return operator === 'exact' || operator === 'in'
    },
    shouldOverwriteCondition(key, operator) {
      return this.isMethodOption(key) || this.isOverwriteOperator(operator)
    },
    hasExplicitLookup(key) {
      return /__(?:exact|icontains|startswith|in|icontains_any|icontains_all)$/.test(key)
    },
    shouldUseExactQuery(key) {
      const option = this.getOptionByKey(key)
      return this.hasExplicitLookup(key) || this.isFixedChoiceOption(option)
    },
    getQueryKey(key) {
      return this.getQueryKeyForOperator(key, this.shouldUseExactQuery(key) ? 'exact' : 'icontains')
    },
    getMultipleQueryKey(key) {
      return this.getQueryKeyForOperator(key, 'in')
    },
    getQueryKeyForOperator(key, operator) {
      if (this.isMethodOption(key)) {
        return key
      }
      const baseKey = key.replace(
        /__(?:exact|icontains|startswith|in|icontains_any|icontains_all)$/,
        ''
      )
      if (this.options.some((field) => field.value === key) && this.hasExplicitLookup(key)) {
        return key
      }
      if (operator === 'exact') {
        return baseKey
      }
      return `${baseKey}__${operator}`
    },
    getTagKeyFromQueryKey(key) {
      if (this.options.some((field) => field.value === key)) {
        return key
      }
      return key.replace(/__(?:exact|icontains|startswith|in|icontains_any|icontains_all)$/, '')
    },
    getOperatorFromQueryKey(key) {
      const match = key.match(/__(exact|icontains|startswith|in|icontains_any|icontains_all)$/)
      return match?.[1] || 'exact'
    },
    getDefaultOperator(key, value) {
      if (this.isSearchKey(key)) {
        return 'icontains_any'
      }
      if (this.hasExplicitLookup(key)) {
        return this.getOperatorFromQueryKey(key)
      }
      if (this.isFixedChoiceOption(this.getOptionByKey(key))) {
        return this.hasMultipleConditionValues(value) ? 'in' : 'exact'
      }
      const preferredOperator = this.hasMultipleConditionValues(value)
        ? 'icontains_any'
        : 'icontains'
      const supportedOperators = this.getSupportedOperators(key)
      return supportedOperators.includes(preferredOperator)
        ? preferredOperator
        : supportedOperators[0] || preferredOperator
    },
    getCompatibleOperator(operator, value, key = this.filterKey) {
      if (this.isSearchKey(key)) {
        return operator === 'icontains_all' ? 'icontains_all' : 'icontains_any'
      }
      if (this.hasExplicitLookup(key)) {
        return this.getOperatorFromQueryKey(key)
      }
      if (this.isFixedChoiceOption(this.getOptionByKey(key))) {
        return this.hasMultipleConditionValues(value) ? 'in' : 'exact'
      }
      const supportedOperators = this.getSupportedOperators(key)
      return supportedOperators.includes(operator) ? operator : supportedOperators[0] || 'icontains'
    },
    getSupportedOperators(key) {
      if (this.isSearchKey(key)) {
        return Array.isArray(this.searchConfig.operators)
          ? this.searchConfig.operators
          : ['icontains_any']
      }
      if (this.hasExplicitLookup(key)) {
        return [this.getOperatorFromQueryKey(key)]
      }
      const option = this.getOptionByKey(key)
      const operators = Array.isArray(option?.operators)
        ? option.operators
        : ['icontains', 'exact', 'startswith', 'icontains_any', 'icontains_all', 'in']
      return operators.filter((operator) =>
        ['icontains', 'exact', 'startswith', 'icontains_any', 'icontains_all', 'in'].includes(
          operator
        )
      )
    },
    getOperatorLabel(operator) {
      const labels = {
        exact: this.$t('SearchOperatorEquals'),
        icontains: this.$t('SearchOperatorContains'),
        startswith: this.$t('SearchOperatorStartsWith'),
        icontains_any: this.$t('SearchOperatorContainsAny'),
        icontains_all: this.$t('SearchOperatorContainsAll'),
        in: this.$t('SearchOperatorEqualsAny')
      }
      return labels[operator] || labels.icontains
    },
    getOperatorDescription(operator) {
      const descriptions = {
        icontains: this.$t('SearchContainsPlaceholder'),
        exact: this.$t('SearchExactPlaceholder'),
        startswith: this.$t('SearchStartsWithPlaceholder'),
        icontains_any: this.$t('SearchContainsAnyPlaceholder'),
        icontains_all: this.$t('SearchContainsAllPlaceholder'),
        in: this.$t('SearchEqualsAnyPlaceholder')
      }
      return descriptions[operator] || descriptions.icontains
    },
    getOperatorSymbol(operator) {
      const symbols = {
        icontains: ':',
        exact: '=',
        startswith: '^',
        icontains_any: 'any',
        icontains_all: 'all',
        in: 'in'
      }
      return symbols[operator] || symbols.icontains
    },
    handleOperatorChange(operator) {
      this.filterOperator = operator
      this.pendingOperatorFocusSearchInput = true
      this.$nextTick(() => {
        if (!this.operatorMenuVisible) {
          this.focusPendingOperatorSearchInput()
        }
      })
    },
    handleOperatorVisibleChange(visible) {
      this.operatorMenuVisible = visible
      if (visible) {
        clearTimeout(this.operatorFocusTimer)
        this.pendingOperatorFocusSearchInput = false
        this.$nextTick(this.focusCurrentOperator)
      } else {
        this.focusPendingOperatorSearchInput()
      }
    },
    focusCurrentOperator(event) {
      const menu = this.$refs.OperatorMenu?.$el
      if (!this.operatorMenuVisible || !menu) return
      // Element Plus focuses the menu again after the transition. Preserve any
      // arrow-key or pointer navigation that already happened while opening.
      const previous = event?.relatedTarget
      const item =
        (menu.contains(previous) && previous) ||
        menu.querySelector('[aria-current="true"]') ||
        menu.querySelector('[role="menuitem"]')
      item?.focus({ preventScroll: true })
    },
    focusPendingOperatorSearchInput() {
      if (!this.pendingOperatorFocusSearchInput) {
        return
      }
      clearTimeout(this.operatorFocusTimer)
      this.operatorFocusTimer = setTimeout(() => {
        if (!this.pendingOperatorFocusSearchInput) {
          return
        }
        this.pendingOperatorFocusSearchInput = false
        const activeElement = document.activeElement
        const operatorSelector = this.$el?.querySelector?.('.operator-selector')
        const operatorPopper = this.$refs.OperatorMenu?.$el
        const canRestoreFocus =
          activeElement === document.body ||
          operatorSelector?.contains(activeElement) ||
          operatorPopper?.contains(activeElement)
        if (canRestoreFocus) {
          this.focusSearchInput()
        }
      }, OPERATOR_MENU_FOCUS_DELAY)
    },
    getConditionQueryKeys(key) {
      if (this.isSearchKey(key)) {
        return ['search', 'search__icontains_any', 'search__icontains_all']
      }
      const baseKey = this.getTagKeyFromQueryKey(key)
      const operators = ['icontains', 'icontains_any', 'icontains_all', 'in']
      return [
        ...new Set([
          key,
          baseKey,
          `${baseKey}__exact`,
          ...operators.map((operator) => this.getQueryKeyForOperator(baseKey, operator))
        ])
      ]
    },
    findOptionPath(value, options = this.options, parentPath = []) {
      for (const option of options) {
        const currentPath = [...parentPath, option.value]
        if (option.value === value) {
          return currentPath
        }
        if (option.children?.length) {
          const childPath = this.findOptionPath(value, option.children, currentPath)
          if (childPath) {
            return childPath
          }
        }
      }
      return null
    },
    normalizeSelectedPath(value) {
      if (Array.isArray(value)) {
        return value
      }
      return this.findOptionPath(value) || [value]
    },
    isCurrentFieldOption(node, option) {
      return this.hasSelectedField && node?.level === 1 && option?.value === this.filterKey
    },
    getCascaderRootValue(node) {
      return (
        node?.pathValues?.[0] ||
        node?.pathNodes?.[0]?.value ||
        node?.parent?.value ||
        node?.parent?.data?.value
      )
    },
    isMultiChoiceNode(node) {
      if (!node || node.level < 2) {
        return false
      }
      const field = this.getOptionByKey(this.getCascaderRootValue(node))
      return (
        !this.isBooleanOption(field) &&
        field?.multiple !== false &&
        ['choice', 'labeled_choice'].includes(field?.type)
      )
    },
    isSingleChoiceNode(node) {
      if (!node || node.level < 2) {
        return false
      }
      return this.isSingleChoiceField(this.getOptionByKey(this.getCascaderRootValue(node)))
    },
    isSingleChoiceField(field) {
      return (
        this.isBooleanOption(field) ||
        (field?.multiple === false && ['choice', 'labeled_choice'].includes(field?.type))
      )
    },
    getChoiceConditionValues(fieldKey) {
      const values = []
      for (const condition of Object.values(this.filterTags)) {
        if (condition?.key === fieldKey) {
          values.push(...this.normalizeConditionValues(condition.value))
        }
      }
      return [...new Set(values)]
    },
    isChoiceValueSelected(node, option) {
      const fieldKey = this.getCascaderRootValue(node)
      return this.getChoiceConditionValues(fieldKey).includes(String(option.value))
    },
    isSingleChoiceValueSelected(node, option) {
      const fieldKey = this.getCascaderRootValue(node)
      const selectedValues = this.getChoiceConditionValues(fieldKey).map((value) =>
        value.toLowerCase()
      )
      return selectedValues.includes(String(option.value).toLowerCase())
    },
    toggleChoiceValue(node, option) {
      const fieldKey = this.getCascaderRootValue(node)
      const field = this.getOptionByKey(fieldKey)
      if (!field) {
        return
      }
      const selectedValues = this.getChoiceConditionValues(fieldKey)
      const value = String(option.value)
      const nextValues = selectedValues.includes(value)
        ? selectedValues.filter((item) => item !== value)
        : [...selectedValues, value]

      for (const conditionKey of Object.keys(this.filterTags)) {
        if (this.filterTags[conditionKey]?.key === fieldKey) {
          delete this.filterTags[conditionKey]
        }
      }
      if (nextValues.length === 0) {
        return
      }

      const operator = nextValues.length === 1 ? 'exact' : 'in'
      const valueLabels = nextValues.map((item) => this.getValueLabel(fieldKey, item) || item)
      this.filterTags[this.getConditionStorageKey(fieldKey, operator)] = {
        key: fieldKey,
        label: field.label,
        value: nextValues.join(','),
        valueLabel: valueLabels.join(','),
        operator
      }
    },
    selectSingleChoiceValue(node, option) {
      const fieldKey = this.getCascaderRootValue(node)
      const field = this.getOptionByKey(fieldKey)
      if (!field) {
        return
      }
      for (const conditionKey of Object.keys(this.filterTags)) {
        if (this.filterTags[conditionKey]?.key === fieldKey) {
          delete this.filterTags[conditionKey]
        }
      }
      this.filterTags[this.getConditionStorageKey(fieldKey, 'exact')] = {
        key: fieldKey,
        label: field.label,
        value: String(option.value),
        valueLabel: option.label,
        operator: 'exact'
      }
    },
    handleFieldOptionClick(event, node, option) {
      const single = this.isSingleChoiceNode(node)
      if (single || this.isMultiChoiceNode(node)) {
        event.preventDefault()
        event.stopPropagation()
        // Keep the filtered submenu stable while choosing additional values.
        this.clearFieldQueryOnClose = !this.hasSelectedField && this.hasSearchValue
        if (single) {
          this.selectSingleChoiceValue(node, option)
          if (this.closeOnSingleChoice) this.handleSearchEscape()
        } else {
          this.toggleChoiceValue(node, option)
        }
        return
      }
      if (!this.isCurrentFieldOption(node, option)) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      this.clearSelectedField()
    },
    handleMenuItemChange(value) {
      if (value == null || (Array.isArray(value) && value.length === 0)) {
        return
      }
      const selectedPath = this.normalizeSelectedPath(value)
      let keepMenuOpen = false
      if (selectedPath.length === 1) {
        if (!this.hasSelectedField) this.filterValue = ''
        this.filterKey = selectedPath[0]
        this.filterOperator =
          this.getSupportedOperators(this.filterKey)[0] ||
          this.getDefaultOperator(this.filterKey, '')
      } else if (selectedPath.length >= 2) {
        this.filterKey = selectedPath[0]
        this.filterValue = selectedPath[selectedPath.length - 1]
        this.filterOperator = this.getDefaultOperator(this.filterKey, this.filterValue)
        this.valueLabel = this.getValueLabel(this.filterKey, this.filterValue)
        keepMenuOpen =
          !this.closeOnSingleChoice ||
          !this.isSingleChoiceField(this.getOptionByKey(this.filterKey))
        this.handleConfirm({ keepFieldMenuOpen: keepMenuOpen })
        this.filterKey = this.defaultFilterKey
      }
      this.$nextTick(() => {
        if (keepMenuOpen) {
          setTimeout(() => {
            this.$refs.Cascade?.togglePopperVisible?.(true)
          }, 0)
        } else if (selectedPath.length >= 2) {
          this.clearFieldMenuSelection()
          this.$refs.Cascade?.togglePopperVisible?.(false)
        } else if (selectedPath.length === 1) {
          this.clearFieldMenuSelection()
          this.pendingFieldFocusSearchInput = true
          this.$refs.Cascade?.togglePopperVisible?.(false)
        }
      })
    },
    handleCascaderVisibleChange(visible) {
      this.cascaderVisible = visible
      if (visible) return
      if (this.clearFieldQueryOnClose) {
        this.filterValue = ''
        this.clearFieldQueryOnClose = false
      }
      this.resetFieldResults()
      if (!this.pendingFieldFocusSearchInput) return
      this.pendingFieldFocusSearchInput = false
      this.$nextTick(() => this.focusSearchInput())
    },
    resetFieldResults() {
      this.clearFieldMenuSelection()
      const list = this.$refs.Cascade?.contentRef?.querySelector('.el-cascader-menu__wrap')
      if (list) list.scrollTop = 0
    },
    async positionFieldSubmenu() {
      await this.$nextTick()
      this.stopFieldSubmenu?.()
      this.stopFieldSubmenu = null
      const panel = this.$refs.Cascade?.contentRef
      const menu = panel?.querySelector('.el-cascader-menu + .el-cascader-menu')
      const row = panel?.querySelector('.el-cascader-node[aria-expanded="true"]')
      if (!this.cascaderVisible || !menu || !row) return

      // Keep the submenu in the cascader so outside-click, keyboard and touch still work.
      // Account for the list's different horizontal and vertical padding plus the panel border.
      const list = getComputedStyle(row.parentElement)
      const offsetX = parseFloat(list.paddingLeft) + 1 + FIELD_SUBMENU_GAP
      const offsetY = parseFloat(list.paddingTop) + 1
      const middleware = [
        offset({ mainAxis: offsetX, crossAxis: -offsetY }),
        flip({ crossAxis: false, padding: FIELD_MENU_EDGE }),
        shift({ padding: FIELD_MENU_EDGE }),
        hide()
      ]
      this.stopFieldSubmenu = autoUpdate(row, menu, async () => {
        const rect = row.getBoundingClientRect()
        const space = Math.max(rect.left, document.documentElement.clientWidth - rect.right)
        const availableWidth = Math.max(0, space - offsetX - FIELD_MENU_EDGE)
        menu.style.minWidth = `${Math.min(FIELD_SUBMENU_MIN_WIDTH, availableWidth)}px`
        menu.style.maxWidth = `${Math.min(350, availableWidth)}px`
        const { x, y, middlewareData } = await computePosition(row, menu, {
          placement: 'right-start',
          middleware
        })
        menu.style.left = `${x}px`
        menu.style.top = `${y}px`
        menu.style.visibility = middlewareData.hide?.referenceHidden ? 'hidden' : 'visible'
      })
    },
    focusFirstField() {
      const first = this.$refs.Cascade?.contentRef?.querySelector(
        '.el-cascader-node[tabindex="-1"]'
      )
      first?.focus()
      if (first?.getAttribute('aria-haspopup') === 'true') first.click()
    },
    openFilterMenu() {
      this.$refs.Cascade?.togglePopperVisible?.(true)
    },
    scheduleFilterMenuOpen() {
      if (this.cascaderVisible || this.hasSelectedField || this.waitForInputClickToOpenFieldMenu) {
        return
      }
      clearTimeout(this.fieldMenuOpenTimer)
      this.fieldMenuOpenTimer = setTimeout(() => {
        if (
          this.focus &&
          this.searchInViewport &&
          this.filteredFields.length &&
          !this.cascaderVisible
        ) {
          this.openFilterMenu()
        }
      }, 0)
    },
    handleFieldMenuKeydown(event) {
      if (this.isComposing || event.isComposing || event.keyCode === 229) return
      if (!this.filteredFields.length || (this.hasSelectedField && this.filterValue !== '')) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      this.waitForInputClickToOpenFieldMenu = false

      if (this.hasSelectedField && this.supportsOperatorSelection) {
        this.$refs.Cascade?.togglePopperVisible?.(false)
        this.$refs.OperatorDropdown?.handleOpen?.()
        return
      }

      this.openFilterMenu()
      this.$nextTick(this.focusFirstField)
    },
    handleFieldBackspace(event) {
      if (this.filterValue !== '' || this.filterKey === this.defaultFilterKey) {
        return
      }
      event.preventDefault()
      this.clearSelectedField()
    },
    clearSelectedField() {
      this.filterKey = this.defaultFilterKey
      this.filterOperator = 'icontains_any'
      this.valueLabel = ''
      this.clearFieldMenuSelection()
      this.$refs.Cascade?.togglePopperVisible?.(false)
      this.$nextTick(() => this.focusSearchInput())
    },
    handleClearSearchDraft() {
      this.handleSearchInput()
      this.filterValue = ''
      this.valueLabel = ''
      this.focusSearch()
    },
    clearFieldMenuSelection() {
      this.fieldMenuValue = null
      this.$refs.Cascade?.cascaderPanelRef?.clearCheckedNodes?.()
    },
    handleSearchEscape() {
      // Closing a teleported panel restores focus to the input. Don't reopen on that focus.
      clearTimeout(this.fieldMenuOpenTimer)
      this.waitForInputClickToOpenFieldMenu = true
      this.$refs.Cascade?.togglePopperVisible?.(false)
      this.$nextTick(() => {
        this.$refs.SearchInput?.blur?.()
        this.waitForInputClickToOpenFieldMenu = false
      })
    },
    focusSearchInput() {
      setTimeout(() => {
        const searchInput = this.$refs.SearchInput
        const nativeInput = searchInput?.input || searchInput?.$el?.querySelector?.('input')
        if (nativeInput) {
          nativeInput.focus()
        } else {
          searchInput?.focus?.()
        }
        this.handleFocus()
      }, 0)
    },
    focusSearchInputAfterSubmit() {
      clearTimeout(this.fieldMenuOpenTimer)
      this.waitForInputClickToOpenFieldMenu = true
      this.pendingFieldFocusSearchInput = false
      this.restoreFieldMenuOnVisible = false
      this.$refs.Cascade?.togglePopperVisible?.(false)
      this.$nextTick(() => this.focusSearchInput())
    },
    handleTagClose(evt) {
      const fieldKey = this.filterTags[evt]?.key || evt
      delete this.filterTags[evt]
      if (this.getUrlQuery) {
        this.checkUrlFields(fieldKey)
      }
      // this.$emit('tagSearch', this.filterMaps)
      return true
    },
    getConditionEditorConfig(conditionKey) {
      const condition = this.filterTags[conditionKey]
      if (!condition) {
        return null
      }

      const field = this.getOptionByKey(condition.key)
      const options = (field?.children || []).map((option) => ({
        label: option.label,
        value: String(option.value)
      }))
      const isSelect = options.length > 0
      const multiple = isSelect && condition.operator === 'in'
      const values = this.normalizeConditionValues(condition.value)

      return {
        type: isSelect ? 'select' : 'text',
        multiple,
        options,
        value: isSelect ? (multiple ? values : (values[0] ?? '')) : String(condition.value ?? '')
      }
    },
    updateConditionValue(conditionKey, value) {
      const condition = this.filterTags[conditionKey]
      if (!condition) {
        return false
      }

      const values = this.normalizeConditionValues(value)
      if (values.length === 0) {
        return false
      }

      const field = this.getOptionByKey(condition.key)
      const optionLabels = new Map(
        (field?.children || []).map((option) => [String(option.value), option.label])
      )
      const isSelect = optionLabels.size > 0
      this.filterTags[conditionKey] = {
        ...condition,
        value: values.join(','),
        valueLabel: isSelect ? values.map((item) => optionLabels.get(item) || item).join(',') : ''
      }
      return true
    },
    clearConditions() {
      const conditions = this.filterTags
      const conditionKeys = Object.keys(this.filterTags)
      this.filterTags = {}
      if (this.getUrlQuery && conditionKeys.length > 0) {
        const queryKeys = conditionKeys.flatMap((conditionKey) =>
          this.getConditionQueryKeys(conditions[conditionKey]?.key || conditionKey)
        )
        const query = _.omit(this.$route.query, [...queryKeys, 'search'])
        this.$router.replace({ query })
      }
    },
    applyConditions(conditions) {
      this.filterValue = ''
      this.valueLabel = ''
      this.filterTags = (conditions || []).reduce((result, condition) => {
        if (!condition?.key) {
          return result
        }
        const { title, ...tag } = condition
        const operator = this.getCompatibleOperator(
          tag.operator || this.getDefaultOperator(tag.key, tag.value),
          tag.value,
          tag.key
        )
        if (this.shouldOverwriteCondition(tag.key, operator)) {
          for (const conditionKey of Object.keys(result)) {
            const current = result[conditionKey]
            if (
              current?.key === tag.key &&
              this.shouldOverwriteCondition(tag.key, current.operator)
            ) {
              delete result[conditionKey]
            }
          }
        }
        const conditionKey = this.shouldOverwriteCondition(tag.key, operator)
          ? this.getConditionStorageKey(tag.key, operator)
          : this.getUniqueConditionStorageKey(tag.key, operator, result)
        result[conditionKey] = {
          ...tag,
          operator
        }
        return result
      }, {})
    },
    handleConfirm({ keepFieldMenuOpen = false } = {}) {
      const isBlankValue =
        typeof this.filterValue === 'string'
          ? this.filterValue.trim() === ''
          : this.filterValue == null
      if (isBlankValue) {
        this.filterValue = ''
        this.valueLabel = ''
        this.$nextTick(() => this.focusSearchInput())
        return
      }
      if (this.filterValue && !this.filterKey) {
        this.filterKey = 'search' + '_' + this.filterValue
      }
      const selectedOption = this.getOptionByKey(this.filterKey)
      const shouldMergeCondition = this.isFixedChoiceOption(selectedOption)
      if (this.isBooleanOption(selectedOption)) {
        for (const conditionKey of Object.keys(this.filterTags)) {
          if (this.filterTags[conditionKey]?.key === this.filterKey) {
            delete this.filterTags[conditionKey]
          }
        }
      }
      const incomingValue = this.mergeConditionValues(this.filterValue)
      const requestedOperator = this.getCompatibleOperator(this.filterOperator, incomingValue)
      if (this.shouldOverwriteCondition(this.filterKey, requestedOperator)) {
        for (const conditionKey of Object.keys(this.filterTags)) {
          const condition = this.filterTags[conditionKey]
          if (
            condition?.key === this.filterKey &&
            this.shouldOverwriteCondition(this.filterKey, condition.operator)
          ) {
            delete this.filterTags[conditionKey]
          }
        }
        this.filterTags[this.getConditionStorageKey(this.filterKey, requestedOperator)] = {
          key: this.filterKey,
          label: this.keyLabel,
          value: incomingValue,
          valueLabel: this.mergeConditionValues(this.valueLabel),
          operator: requestedOperator
        }
        this.resetFilterInputState()
        if (!keepFieldMenuOpen) {
          this.focusSearchInputAfterSubmit()
        }
        return
      }
      if (!shouldMergeCondition) {
        const conditionKey = this.getUniqueConditionStorageKey(this.filterKey, requestedOperator)
        this.filterTags[conditionKey] = {
          key: this.filterKey,
          label: this.keyLabel,
          value: incomingValue,
          valueLabel: this.mergeConditionValues(this.valueLabel),
          operator: requestedOperator
        }
        this.resetFilterInputState()
        if (!keepFieldMenuOpen) {
          this.focusSearchInputAfterSubmit()
        }
        return
      }
      const requestedConditionKey = shouldMergeCondition
        ? this.getConditionStorageKey(this.filterKey, requestedOperator)
        : this.getUniqueConditionStorageKey(this.filterKey, requestedOperator)
      let existingConditionKey = requestedConditionKey
      let existingTag = this.filterTags[existingConditionKey]
      if (
        !existingTag &&
        shouldMergeCondition &&
        this.isFixedChoiceOption(selectedOption) &&
        requestedOperator === 'exact'
      ) {
        const multipleConditionKey = this.getConditionStorageKey(this.filterKey, 'in')
        if (this.filterTags[multipleConditionKey]) {
          existingConditionKey = multipleConditionKey
          existingTag = this.filterTags[multipleConditionKey]
        }
      }
      const shouldMerge = !!existingTag
      const value = shouldMerge
        ? this.mergeConditionValues(existingTag.value, this.filterValue)
        : incomingValue
      const valueLabel = shouldMerge
        ? this.mergeConditionValues(existingTag.valueLabel, this.valueLabel)
        : this.mergeConditionValues(this.valueLabel)
      const operator = this.getCompatibleOperator(requestedOperator, value)
      const conditionKey = this.getConditionStorageKey(this.filterKey, operator)
      const compatibleTag =
        conditionKey === existingConditionKey ? null : this.filterTags[conditionKey]
      const finalValue = compatibleTag
        ? this.mergeConditionValues(compatibleTag.value, value)
        : value
      const finalValueLabel = compatibleTag
        ? this.mergeConditionValues(compatibleTag.valueLabel, valueLabel)
        : valueLabel
      const tag = {
        key: this.filterKey,
        label: this.keyLabel,
        value: finalValue,
        valueLabel: finalValueLabel,
        operator
      }
      if (conditionKey !== existingConditionKey) {
        delete this.filterTags[existingConditionKey]
      }
      if (
        requestedConditionKey !== existingConditionKey &&
        requestedConditionKey !== conditionKey
      ) {
        delete this.filterTags[requestedConditionKey]
      }
      this.filterTags[conditionKey] = tag
      // this.$emit('tagSearch', this.filterMaps)

      // 修改查询参数时改变url中保存的参数
      // if (this.getUrlQuery) {
      // let newQuery = _.cloneDeep(this.$route.query)
      // if (this.filterKey.startsWith('search')) {
      // newQuery = { ...newQuery, search: encodeURI(this.filterMaps.search) }
      // } else {
      // newQuery = { ...newQuery, [this.filterKey]: encodeURI(this.filterValue) }
      // }
      // this.$router.replace({ query: newQuery })
      // }

      if (keepFieldMenuOpen) {
        this.filterValue = ''
        this.valueLabel = ''
      } else {
        this.resetFilterInputState()
        this.focusSearchInputAfterSubmit()
      }
    },
    resetFilterInputState() {
      this.filterKey = this.defaultFilterKey
      this.filterOperator = 'icontains_any'
      this.filterValue = ''
      this.valueLabel = ''
      this.fieldMenuValue = null
    },
    handleKeyUp(event) {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229
      ) {
        return
      }
      if (
        event.target?.closest?.(
          'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"]'
        )
      ) {
        return
      }
      const search = this.$el?.closest('.auto-data-search') || this.$el
      if (!isVisible(search)) return

      // A background table and its detail drawer can both be mounted. Only the
      // foreground table may claim the shortcut, even if it is currently folded.
      const dialogs = [
        ...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')
      ].filter(isVisible)
      const scope = dialogs.at(-1) || document
      if (!scope.contains(search)) return
      const owner = event.target?.closest?.('.table-action') || scope
      const first = [...owner.querySelectorAll('.auto-data-search')].find(isVisible)
      if (first && first !== search) return
      this.$emit('request-focus')
      this.$refs.SearchInput.focus()
    },
    handleDocumentKeyDown(event) {
      if (!this.cascaderVisible || event.isComposing) return
      if (event.key === 'Enter') {
        // The cascader clicks the whole row on Enter, which closes the submenu.
        // Activate our checkbox option just as a pointer click would.
        const row = event.target.closest?.('.el-cascader-node:not(.is-disabled)')
        if (!row || !this.$refs.Cascade?.contentRef?.contains(row)) return
        const option = row.querySelector('.field-menu-option.has-checkbox')
        if (!option) return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) option.click()
        return
      }
      if (event.key === 'Tab') {
        this.$refs.Cascade?.togglePopperVisible?.(false)
        return
      }
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      this.handleSearchEscape()
    },
    handleDocumentPointerDown(event) {
      if (!this.cascaderVisible) {
        return
      }
      const target = event.target
      const cascaderContent = this.$refs.Cascade?.contentRef
      const fieldMenuPopper =
        cascaderContent?.closest?.('.tag-search-field-popper') || cascaderContent
      if (this.$el?.contains(target) || fieldMenuPopper?.contains?.(target)) {
        return
      }

      this.pendingFieldFocusSearchInput = false
      this.restoreFieldMenuOnVisible = false
      this.handleSearchEscape()
    },
    // 删除查询条件时改变url
    checkUrlFields(evt) {
      let newQuery = _.omit(this.$route.query, this.getConditionQueryKeys(evt))
      if (this.getUrlQuery && evt.startsWith('search')) {
        if (newQuery.search) delete newQuery.search
        const filterMapsSearch = this.filterMaps.search || ''
        const encodedSearch = Array.isArray(filterMapsSearch)
          ? filterMapsSearch.map((value) => encodeURI(value))
          : encodeURI(filterMapsSearch)
        newQuery = {
          ...newQuery,
          ...(filterMapsSearch && { search: encodedSearch })
        }
      }
      this.$router.replace({ query: newQuery })
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.filter-field {
  --search-leading-space: 36px;

  position: relative;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 28px;
  overflow: hidden;
  background-color: var(--panel-background-color, #fff);

  .filter-selector {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    min-width: 28px;
    height: 28px;
    max-width: 180px;
    padding: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    flex: 0 0 auto;

    &.is-empty {
      width: 0;
      min-width: 0;
      max-width: 0;
      padding: 0;
    }

    &__label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &.has-selected-field > .filter-selector:not(.operator-selector) {
    justify-content: flex-start;
    width: auto;
    min-width: 0;
    // Keep the operator and input usable even when a field name is very long.
    max-width: max(24px, 100% - 150px);
    padding-inline-start: var(--search-leading-space);
  }

  .operator-selector__symbol,
  .keydown-focus {
    @include mixin.search-shortcut;
    padding: 3px 5px;
    font-family: inherit;
  }

  .operator-selector {
    width: auto;
    min-width: max-content;
    max-width: 150px;
    padding-left: 10px;
    white-space: nowrap;
    border: 0;
    outline: none;
    box-shadow: none;

    &:hover,
    &:focus,
    &:focus-visible,
    &.is-open {
      border: 0;
      outline: none;
      box-shadow: none;
    }

    &__trigger {
      display: inline-flex;
      align-items: center;
      min-width: 0;
      height: 28px;
      border: 0;
      outline: none;
      box-shadow: none;

      &:hover,
      &:focus,
      &:focus-visible {
        border: 0;
        outline: none;
        box-shadow: none;
      }
    }

    &__symbol {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: max-content;
      min-width: 18px;
      height: 18px;
      padding-block: 0;
      font-weight: 600;

      // Center the ink of the raised caret and the lower-set glyphs within the keycap.
      &[data-symbol='^'] {
        padding-top: 3px;
      }

      &[data-symbol=':'] {
        padding-bottom: 2px;
      }

      &[data-symbol='any'] {
        padding-bottom: 4px;
      }
    }

    &__trigger:is(:hover, :focus-visible) .operator-selector__symbol,
    &.is-open .operator-selector__symbol {
      background-color: var(--table-tool-hover-bg, var(--el-fill-color-darker));
    }

    &__trigger:active .operator-selector__symbol {
      background-image: var(--button-pressed-overlay);
    }

    &--static {
      cursor: default;
    }
  }

  :deep(.filter-cascader) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 28px;
    opacity: 0;
    cursor: pointer;
  }

  :deep(.filter-cascader > .el-input),
  :deep(.filter-cascader > .el-input > .el-input__wrapper) {
    width: 100%;
    height: 28px;
    cursor: pointer;
  }

  :deep(.filter-cascader .el-input__wrapper),
  :deep(.filter-cascader:not(.is-disabled):hover .el-input__wrapper),
  :deep(.filter-cascader .el-input.is-focus .el-input__wrapper),
  :deep(.search-input .el-input__wrapper),
  :deep(.search-input .el-input__wrapper:hover),
  :deep(.search-input .el-input__wrapper.is-focus) {
    border: 0 !important;
    outline: none !important;
    box-shadow: none !important;
  }

  .search-input {
    --jms-input-padding-inline: 11px;
    --jms-input-padding-inline-start: var(--search-leading-space);

    flex: 1 1 auto;
    width: auto;
    margin-left: 0;
    min-width: 140px;
    max-width: 100%;
    height: 28px;

    :deep(.el-input__wrapper) {
      width: 100%;
      max-width: none;
      box-shadow: unset;

      .el-input__inner {
        height: 28px;
        font-size: 13px;
        box-shadow: unset;
        border: none;
      }

      .el-input__suffix {
        margin-left: 4px;
      }
    }
  }

  &.has-selected-field .search-input {
    --jms-input-padding-inline-start: 10px;

    min-width: 48px;
  }

  @container list-search (width < 190px) {
    --search-leading-space: 26px;

    &.has-selected-field > .filter-selector:not(.operator-selector) {
      max-width: max(44px, 100% - 105px);
    }

    .operator-selector {
      padding-left: 3px;

      &__symbol {
        padding-inline: 2px;
      }
    }

    .search-input {
      --jms-input-padding-inline: 3px;
    }

    &.has-selected-field .search-input {
      --jms-input-padding-inline-start: 4px;
    }
  }

  // Keep the cascader anchored to the left edge even when a field is selected.
  .search-leading-icon {
    position: absolute;
    z-index: 1;
    inset-block: 0;
    inset-inline-start: 0;
    display: grid;
    place-items: center;
    width: var(--search-leading-space);
    color: var(--el-text-color-placeholder);
    font-size: 15px;
    cursor: default;
    user-select: none;
  }

  .keydown-focus {
    font-weight: 400;
    pointer-events: none;
    user-select: none;

    @media (pointer: coarse) {
      display: none;
    }
  }

  .clear-draft-button {
    @include mixin.search-input-action;
  }
}

.el-icon--right {
  margin-left: 5px;
  margin-right: 5px;
}

a {
  color: #000;
}
</style>

<style lang="scss">
@use '@/styles/dropdown-menu' as menu;

.tag-search-field-popper.el-cascader__dropdown,
.tag-search-operator-popper.el-dropdown__popper {
  @include menu.panel;
  @include menu.colors;
  --field-row-height: #{menu.$row-height};
  --field-option-padding: #{menu.$padding-x};

  .el-cascader-menu__list,
  .el-dropdown-menu {
    padding: menu.$padding-y menu.$padding-x;
  }

  .el-cascader-node,
  .el-dropdown-menu__item {
    height: var(--field-row-height);
    padding: 0;
    border-radius: var(--list-corner-radius, 4px);
    font-family: menu.$font-family;
    font-size: menu.$font-size;
    font-weight: 400;
    line-height: 1.5;
    color: var(--dropdown-text-color);
  }
}

.tag-search-field-popper.el-cascader__dropdown {
  --field-menu-limit: calc(50vw - 10px);
  width: min(var(--field-menu-width, 192px), var(--field-menu-limit));

  .el-cascader-panel {
    position: relative;
    width: 100%;
  }

  .el-popper__arrow {
    display: none;
  }

  // Element Plus 使用透明 SVG 三角区保持鼠标从一级菜单平滑移动到二级菜单。
  // 全局 `path { fill: inherit !important; }` 会把透明区域染黑，因此在此恢复透明。
  .el-cascader-menu__hover-zone path {
    fill: transparent !important;
    stroke: transparent !important;
    filter: none;
  }

  .el-cascader-menu {
    width: 100%;
    min-width: 0;
    height: auto;
    border: none;
  }

  .el-cascader-menu + .el-cascader-menu {
    @include menu.panel;
    position: absolute;
    visibility: hidden;
    z-index: 1;
    width: max-content;
  }

  .field-menu-option:is(.has-radio, .has-checkbox) {
    gap: menu.$control-gap;

    .field-menu-option__label {
      margin-right: auto;
    }
  }

  .el-cascader-menu__wrap.el-scrollbar__wrap {
    height: auto;
    max-height: min(#{10 * menu.$row-height + 2 * menu.$padding-y}, 60dvh);
    overflow-x: hidden;
    overflow-y: auto;
  }

  // Keep both menu levels scrollable without showing the vertical track.
  .el-scrollbar__bar.is-vertical {
    display: none;
  }

  .el-cascader-menu__list {
    min-height: 0;
  }

  .el-cascader-menu:first-child .el-cascader-node__postfix.arrow-right svg {
    width: 11px;
    height: 11px;
  }

  .el-cascader-node__label {
    min-width: 0;
    padding: 0;
  }

  .el-cascader-node__prefix {
    display: none;
  }

  .el-cascader-node__postfix {
    right: var(--field-option-padding);
    width: 16px;
    height: 16px;
    pointer-events: none;
  }

  .el-cascader-node[aria-haspopup='true'] .field-menu-option {
    padding-right: calc(var(--field-option-padding) + 24px);
  }
}

.tag-search-field-popper .field-menu-option,
.tag-search-operator-popper .operator-option__content {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  height: var(--field-row-height, 36px);
  padding: 0 var(--field-option-padding, 10px);
  gap: 8px;
  white-space: nowrap;
}

.tag-search-field-popper .field-menu-option__label,
.tag-search-operator-popper .operator-option__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-search-field-popper {
  .choice-value-checkbox {
    position: relative;
    display: inline-flex;
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border: 1px solid var(--el-border-color);
    border-radius: var(--list-compact-radius);
    background-color: var(--el-bg-color);
    flex: 0 0 14px;

    &.is-checked {
      border-color: var(--el-color-primary);
      background-color: var(--el-color-primary);

      &::after {
        position: absolute;
        inset: 0;
        content: '';
        background-color: var(--el-color-white);
        mask: url('@/icons/svg/tree-check.svg') center / 16px 16px no-repeat;
      }
    }
  }

  .choice-value-radio {
    position: relative;
    display: inline-flex;
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border: 1px solid var(--el-border-color);
    border-radius: 50%;
    background-color: var(--el-bg-color);
    flex: 0 0 14px;

    &.is-checked {
      border-color: var(--el-color-primary);

      &::after {
        position: absolute;
        inset: 3px;
        border-radius: 50%;
        background-color: var(--el-color-primary);
        content: '';
      }
    }
  }

  .el-cascader-node.is-active,
  .el-cascader-node.in-active-path,
  .el-cascader-node.in-checked-path,
  .el-cascader-node[aria-checked='true'] {
    color: var(--dropdown-text-color) !important;
    font-weight: 400 !important;
    background-color: transparent !important;
  }
}

.tag-search-field-popper .field-menu-option.is-current-field,
.tag-search-operator-popper .el-dropdown-menu__item.is-active .operator-option__content {
  color: var(--el-color-primary) !important;
}

.tag-search-field-popper .el-cascader-node:not(.is-disabled):is(:hover, :focus-visible, :active),
.tag-search-field-popper .el-cascader-node[aria-haspopup='true'][aria-expanded='true'],
.tag-search-operator-popper .el-dropdown-menu__item:not(.is-disabled):is(:focus, :active) {
  color: var(--dropdown-text-color) !important;
  background-color: var(--dropdown-item-bg) !important;
  outline: none;
}

.tag-search-operator-popper.el-dropdown__popper {
  min-width: min(192px, calc(100vw - 16px));
  max-width: calc(100vw - 16px);

  .operator-menu__group-title {
    @include menu.heading(menu.$padding-x);
    color: var(--dropdown-muted-color);
  }

  .operator-menu__divider {
    @include menu.divider;
  }

  .el-dropdown-menu__item {
    // Pointer movement focuses the row too. A stationary pointer should not
    // leave a second hover background when the keyboard moves focus.
    --el-dropdown-menuItem-hover-fill: transparent;
    --el-dropdown-menuItem-hover-color: var(--dropdown-text-color);
  }

  .operator-option__content {
    gap: menu.$control-gap;
  }

  .operator-option__symbol {
    margin-left: auto;
  }

  .el-dropdown-menu__item:not(.is-active) .operator-option__symbol {
    color: var(--dropdown-muted-color);
  }
}
</style>
