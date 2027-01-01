<template>
  <div ref="listRoot" class="list-table" :class="{ 'list-table--fill-height': resolvedFillHeight }">
    <TableAction
      v-bind="iHeaderActions"
      v-if="hasActions && !metadataFailed"
      :key="pageSearch.key"
      ref="tableAction"
      :local-data="!!tableConfig.totalData"
      :page-search="pageSearch"
      :active-quick-filters="activeQuickFilters"
      :column-conditions="columnConditions"
      :tree-condition="treeCondition"
      :node-field="nodeField"
      @select-tree-filter="treeFilters?.select($event)"
      :restore-list-filters="restoreListFilters"
      @remove-column-filter="removeColumnFilter"
      @remove-tree-filter="clearTreeFilter"
      @edit-tree-filter="editTreeFilter"
      @edit-column-filter="editColumnFilter"
      :date-pick="handleDateChange"
      :has-quick-filter="iHasQuickFilter"
      :reload-table="reloadTable"
      :search-table="search"
      :selected-rows="selectedRows"
      :get-table-metadata="getTableMetadata"
      :table-url="tableUrl"
      @done="handleActionInitialDone"
      @fields-change="searchFields = $event"
      @remove-quick-filter="handleRemoveQuickFilter"
      @change-quick-scope="changeQuickScope"
    >
      <template v-if="$slots['search-before']" #search-before>
        <slot name="search-before" />
      </template>
      <template v-if="$slots['search-after']" #search-after>
        <slot name="search-after" />
      </template>
      <template v-if="iHasQuickFilter" #quick-filter>
        <QuickFilter
          ref="quickFilter"
          :filters="iQuickFilters"
          :summary="quickSummary"
          :table-url="tableUrl"
          @active-change="activeQuickFilters = $event"
          @filter="filter"
        />
      </template>
    </TableAction>
    <div class="table-content">
      <IBox>
        <TableSkeleton
          v-if="!actionInit && !metadataFailed"
          :preview="iTableConfig.tableAttrs?.showHeader !== false"
          :selection-width="selectionColumnWidth"
        />
        <el-empty v-if="metadataFailed" :description="$t('LoadFailed')" role="alert">
          <el-button @click="retryMetadata">{{ $t('Retry') }}</el-button>
        </el-empty>
        <AutoDataTable
          v-bind="$attrs"
          v-else-if="actionInit || !waitForRouteFilters || pageSearch.initial"
          :defer-rows="!!pageSearch.initial && !actionInit"
          v-show="actionInit"
          ref="dataTable"
          :config="iTableConfig"
          :fill-height="resolvedFillHeight"
          :max-visible-rows="viewportFillHeight ? 50 : undefined"
          :filter-table="filterColumn"
          :column-filter-query="columnQuery"
          :excluded-filters="headerActions.searchConfig?.excludeFields"
          :single-choice-fields="headerActions.searchConfig?.singleChoiceFields"
          :search-fields="staticSearchFields"
          :get-table-metadata="getTableMetadata"
          @list-request="$refs.tableAction?.startSearch()"
          @loaded="handleTableLoaded"
          @error="$refs.tableAction?.finishSearch($event)"
          @selection-change="handleSelectionChange"
        />
      </IBox>
    </div>
  </div>
</template>

<script>
import { getResourceFromApiUrl } from '@/utils/jms/index'
import deepmerge from 'deepmerge'
import { mapGetters } from 'vuex'
import { computed, inject, provide, useTemplateRef } from 'vue'
import IBox from '@/components/Common/IBox/index.vue'
import TableAction from './TableAction/index.vue'
import AutoDataTable from '../AutoDataTable/index.vue'
import { getSelectionColumnWidth } from '../AutoDataTable/column-width'
import TableSkeleton from '../TableSkeleton.vue'
import { matchingModes } from '../TagSearch/expression'
import { conflictsWith, filterTerms } from '../TagSearch/conflicts'
import { choiceIcon } from '../TagSearch/fieldIcon'
import QuickFilter from './TableAction/QuickFilter.vue'
import { useListTableViewport } from './useListTableViewport'
import { usePageSearch } from '../usePageSearch'
import { useTableMetadata } from '../useTableMetadata'
import {
  columnFilterCondition,
  columnFilterParams,
  countColumnAlternatives,
  validColumnValues
} from '../columnFilters.js'
import { orGroups } from '../TagSearch/fields.js'
import { compileAlternatives, maxOrTerms } from '../TagSearch/logic.js'
import { getRecentDateRange } from '@/utils/common/time'
import { normalizeQuery } from '../DataTable/compenents/el-data-table/utils/query'
import isFalsey from '@/components/Table/DataTable/compenents/el-data-table/utils/is-falsey'
import i18n from '@/i18n/i18n'
import * as _ from 'lodash-es'

const LIST_TABLE_KEY = Symbol('listTable')
const ACTIVATION_REFRESH_POLICIES = ['always', 'route-change', 'never']

export { LIST_TABLE_KEY }

function defaultQuickQuery(filters) {
  return (filters || [])
    .flatMap((category) => category.options)
    .filter((option) => option.active)
    .reduce((query, option) => ({ ...query, ...option.filter }), {})
}

export default {
  name: 'ListTable',
  components: {
    QuickFilter,
    AutoDataTable,
    TableAction,
    TableSkeleton,
    IBox
  },
  emits: [
    'loaded',
    'query-change',
    'selection-change',
    'tag-date-change',
    'tag-filter',
    'tag-search'
  ],
  provide() {
    return {
      // The search menu also offers fields whose columns are currently hidden.
      getFilterColumn: (key) =>
        this.tableConfig.columnsMeta?.[key] ||
        this.$refs.dataTable?.totalColumns?.find((column) => column.prop === key),
      filterConflictRules: () => this.conflictRules,
      columnOrTermCount: (conflicts) =>
        countColumnAlternatives(
          this.columnParams.groups,
          new Set(this.conflictingColumns(conflicts))
        )
    }
  },
  setup(props) {
    // Provide list table instance to child components
    // This replaces $parent chain access
    const listTableContext = {
      dataTable: null,
      tableConfig: null
    }
    provide(LIST_TABLE_KEY, listTableContext)
    // Share the toolbar's selection across the two pickers, including
    // wildcard labels, saved searches and changes from the tree.
    const toolbar = useTemplateRef('tableAction')
    provide('isConditionBarEmpty', () => toolbar.value?.filterCount === 0)
    provide('columnLabelFilter', {
      get enabled() {
        return toolbar.value?.hasLabelSearch
      },
      get selected() {
        return toolbar.value?.labelSelection || []
      },
      apply(selection) {
        toolbar.value?.handleLabelSearch(selection)
      }
    })
    const treeFilters = inject('treeFilters', null)
    provide('treeFilters', null)
    const reportTreeQuery = inject('treeListSearch', null)?.report
    const refreshTreeList = inject('refreshTreeList', null)
    // Detail drawers and nested lists must not change their owner's tree.
    provide('treeListSearch', null)
    provide('refreshTreeList', null)
    const { listRoot, fillHeight: viewportFillHeight } = useListTableViewport()
    const resolvedFillHeight = computed(() => props.fillHeight || viewportFillHeight.value)
    return {
      ...useTableMetadata(props),
      pageSearch: usePageSearch(() => props.tableConfig.url, props.tableConfig.name, treeFilters),
      treeFilters,
      reportTreeQuery,
      refreshTreeList,
      listTableContext,
      listRoot,
      resolvedFillHeight,
      viewportFillHeight
    }
  },
  props: {
    // Embedded lists can opt into the same fixed-header/body-scroll layout as pages.
    fillHeight: {
      type: Boolean,
      default: false
    },
    // 定义 table 的配置
    tableConfig: {
      type: Object,
      default: () => ({})
    },
    // 是否显示table左侧的action
    headerActions: {
      type: Object,
      default: () => ({})
    },
    quickFilters: {
      type: Array,
      default: () => null
    },
    quickSummary: {
      type: Array,
      default: () => null
    },
    tableMetadataProvider: {
      type: Function,
      default: null
    },
    activationRefresh: {
      type: String,
      default: 'route-change',
      validator: (value) => ACTIVATION_REFRESH_POLICIES.includes(value)
    }
  },
  data() {
    const order = this.$route?.params?.order
    const filterQuery = defaultQuickQuery(this.quickFilters)
    let extraQuery = {
      ...filterQuery,
      ...(order && { order })
    }
    if (this.headerActions.hasDatePicker) {
      const datePicker = this.headerActions.datePicker || {}
      const dateRange = getRecentDateRange(7)
      extraQuery = {
        ...extraQuery,
        date_from: datePicker.dateStart || dateRange.dateStart,
        date_to: datePicker.dateEnd || dateRange.dateEnd
      }
      this.headerActions.datePicker = Object.assign(
        {
          dateStart: extraQuery.date_from,
          dateEnd: extraQuery.date_to
        },
        this.headerActions.datePicker
      )
    }
    if (this.$route.query.order) {
      extraQuery['order'] = this.$route.query.order
    }
    return {
      selectedRows: [],
      init: false,
      activationRoutes: {},
      activationPending: false,
      extraQuery: extraQuery,
      actionInit: this.headerActions.has === false,
      // On a filtered deep link the first GET must include route parameters
      // validated against OPTIONS. Keep other lists loading in parallel.
      waitForRouteFilters:
        this.headerActions.searchConfig?.getUrlQuery &&
        Object.keys(this.$route.query).some((key) => !['order', 'tab'].includes(key)),
      initQuery: { ...filterQuery },
      activeQuickFilters: [],
      reloadTable: _.debounce(this._reloadTable, 300),
      searchQuery: {},
      searchFields: [],
      columnQuery: {},
      filterQuery,
      lastEmittedQuery: null
    }
  },
  computed: {
    selectionColumnWidth() {
      return getSelectionColumnWidth(this.iTableConfig, this.$attrs)
    },
    ...mapGetters(['currentOrgIsRoot']),
    conflictRules() {
      return (this.iQuickFilters || []).flatMap(({ options }) =>
        options.filter((item) => item.conflicts)
      )
    },
    staticSearchFields() {
      const fields = new Set()
      for (const field of this.searchFields) {
        if (matchingModes(field).length) fields.add(field.value)
      }
      if (this.nodeField) {
        fields.add('node')
        fields.add('nodes')
      }
      return fields
    },
    columnParams() {
      return columnFilterParams(this.columnQuery, this.$refs.dataTable?.totalColumns || [])
    },
    columnConditions() {
      return Object.entries(this.columnQuery).map(([key, value]) => {
        const column = this.$refs.dataTable?.totalColumns.find((col) => col.prop === key)
        const field = this.searchFields.find((item) => item.value === key)
        // A relation header shows the selected resource label. Its legacy
        // combined name/ID label is only for clients without display options.
        const name =
          (!column?.remoteFilter && !field?.displayOptions?.length && field?.label) ||
          column?.label ||
          key
        return columnFilterCondition(column, key, name, value, this.$store, this.$t)
      })
    },
    nodeField() {
      return this.treeFilters?.nodeField()
    },
    treeCondition() {
      return this.treeFilters?.current(this.tableUrl) || null
    },
    iQuickFilters() {
      // Only offer choices advertised for this list, without fetching counts or suggestions.
      const columns = this.tableConfig.columnsMeta
      const groups = this.searchFields
        .filter(
          (field) =>
            columns?.[field.value]?.quickFilter &&
            field.children?.length &&
            field.operators?.includes('exact')
        )
        .map((field) => ({
          key: field.value,
          label: field.label,
          options: field.children.map(({ label, value }) => ({
            label,
            icon: choiceIcon(field, value),
            filter: { [field.value]: value }
          }))
        }))
      return groups.length ? [...(this.quickFilters || []), ...groups] : this.quickFilters
    },
    iHasQuickFilter() {
      return !!(this.iQuickFilters?.length || this.quickSummary?.length)
    },
    dataTable() {
      return this.$refs.dataTable?.$refs.dataTable
    },
    iHeaderActions() {
      // 如果路由中锁定了 root 组织，就不在检查 root 组织下是否可以创建等
      const checkRoot = !(this.$route.meta?.disableOrgsChange === true)
      const actions = {
        canCreate: { action: 'add', checkRoot: checkRoot },
        canBulkDelete: { action: 'delete', checkRoot: false },
        canBulkUpdate: { action: 'change', checkRoot: checkRoot },
        hasImport: { action: 'add|change', checkRoot: checkRoot },
        hasExport: { action: 'view', checkRoot: false }
      }
      const defaults = {
        hasLabelSearch:
          this.hasLabelColumn &&
          !this.tableConfig.totalData &&
          this.headerActions.hasSearch !== false &&
          !this.headerActions.searchConfig?.excludeFields?.includes('labels')
      }
      for (const [k, v] of Object.entries(actions)) {
        const hasPerm = v.action.split('|').some((i) => this.hasActionPerm(i.trim()))
        if (!hasPerm) {
          defaults[k] = i18n.global.t('NoPermission')
          continue
        }
        if (v.checkRoot && this.currentOrgIsRoot) {
          defaults[k] = i18n.global.t('NoPermissionInGlobal')
          continue
        }
        defaults[k] = true
      }
      defaults.handleTableSettingClick = this.handleTableSettingClick
      if (this.refreshTreeList) defaults.handleRefreshClick = this.refreshTreeList
      return Object.assign(defaults, this.headerActions)
    },
    hasActions() {
      return this.iHeaderActions.has === undefined ? true : this.iHeaderActions.has
    },
    iTableConfig() {
      // Keep formatter component identities stable when only the URL changes.
      // Clone only the metadata we write below, not the Vue component definitions.
      const config = {
        loadErrorMessage: this.$t('LoadFailed'),
        ...this.tableConfig,
        extraQuery: deepmerge(this.tableConfig.extraQuery || {}, this.extraQuery),
        columnsMeta: { ...this.tableConfig.columnsMeta }
      }
      for (const name of ['name', 'actions', 'labels']) {
        const meta = config.columnsMeta[name]
        config.columnsMeta[name] = {
          ...meta,
          formatterArgs: { ...meta?.formatterArgs }
        }
      }
      const checkRoot = !(this.$route.meta?.disableOrgsChange === true)
      const checkPermAndRoot = (action) => {
        if (!this.hasActionPerm(action)) {
          return i18n.global.t('NoPermission')
        }
        if (checkRoot && this.currentOrgIsRoot) {
          return i18n.global.t('NoPermissionInGlobal')
        }
        return true
      }
      const formatterArgs = {
        'columnsMeta.actions.formatterArgs.canUpdate': () => {
          return checkPermAndRoot('change')
        },
        'columnsMeta.actions.formatterArgs.canDelete': 'delete',
        'columnsMeta.actions.formatterArgs.canClone': () => {
          return checkPermAndRoot('add')
        },
        'columnsMeta.labels.formatterArgs.showEditBtn': 'change',
        'columnsMeta.name.formatterArgs.can': 'view'
      }

      for (const [arg, action] of Object.entries(formatterArgs)) {
        const notSet = _.get(config, arg) === undefined
        const isFunction = typeof action === 'function'
        if (notSet) {
          const hasActionPerm = isFunction ? action() : this.hasActionPerm(action)
          _.set(config, arg, hasActionPerm)
        }
      }
      this.$log.debug('Header actions', this.headerActions)
      this.$log.debug('ListTable: iTableConfig change', config)
      return config
    },
    tableUrl() {
      return this.tableConfig.url || ''
    },
    permissions() {
      // 获取 permissions，获取不到通过 url 解析
      const permissions = this.tableConfig.permissions || {}
      const { app: apiApp, resource: apiResource } = getResourceFromApiUrl(this.tableUrl)
      const app = permissions.app || apiApp
      const resource = permissions.resource || apiResource
      const actions = ['add', 'change', 'delete', 'view']
      const defaultPermissions = actions.reduce((result, action) => {
        result[action] = `${app}.${action}_${resource}`
        return result
      }, {})
      const perms = Object.assign(defaultPermissions, permissions)
      // this.$log.debug('Permissions: ', perms)
      return perms
    }
  },
  watch: {
    // Some pages assign their resource in mounted(). Restart the toolbar
    // only for a different resource, never for a new tree/query string.
    'pageSearch.key'() {
      if (!this.hasActions) return
      this.actionInit = false
      this.searchFields = []
      this.searchQuery = {}
      this.columnQuery = {}
      this.filterQuery = defaultQuickQuery(this.quickFilters)
      this.updateInitQuery()
    },
    treeCondition(condition, previous) {
      if (!condition || _.isEqual(condition.snapshot, previous?.snapshot)) return
      const before = this.getMergedQuery()
      if (this.reconcileFilters('tree', filterTerms(condition.query))) return
      if (!_.isEqual(before, this.getMergedQuery())) this.applyFilter({})
    },
    extraQuery: {
      handler() {
        this.$log.debug('ListTable: found extraQuery change')
        this.emitQueryChange()
      },
      deep: true
    },
    'tableConfig.extraQuery': {
      handler() {
        this.emitQueryChange()
      },
      deep: true
    },
    tableColConfig: {
      handler() {
        this.$log.debug('ListTable: found colConfig change')
      },
      deep: true
    }
  },
  mounted() {
    this.activationRoutes[this.getTableResourceKey()] = this.getActivationRouteKey()
    // Populate the provided context with component references.
    // Keep this a live getter across child replacement and resource changes.
    Object.defineProperty(this.listTableContext, 'dataTable', {
      get: () => this.$refs.dataTable?.$refs.dataTable,
      enumerable: true,
      configurable: true
    })
    Object.defineProperty(this.listTableContext, 'tableConfig', {
      get: () => this.tableConfig,
      enumerable: true
    })
    this.emitQueryChange()
  },
  beforeUnmount() {
    this.reloadTable.cancel()
  },
  deactivated() {
    this.activationPending = true
  },
  activated() {
    if (!this.activationPending) {
      return
    }
    this.activationPending = false
    this.$nextTick(this.handleActivationRefresh)
  },
  methods: {
    handleActivationRefresh() {
      const tableResourceKey = this.getTableResourceKey()
      const previousRouteKey = this.activationRoutes[tableResourceKey]
      const currentRouteKey = this.getActivationRouteKey()
      this.activationRoutes[tableResourceKey] = currentRouteKey

      if (this.activationRefresh === 'never' || this.$refs.tableAction?.applyingSearchPreset) {
        return
      }
      if (
        this.activationRefresh === 'route-change' &&
        (!previousRouteKey || previousRouteKey === currentRouteKey)
      ) {
        return
      }
      this.$log.debug('Reload the table on activation', {
        policy: this.activationRefresh,
        previousRouteKey,
        currentRouteKey
      })
      this._reloadTable()
    },
    getTableResourceKey() {
      return this.tableUrl.split(/[?#]/, 1)[0]
    },
    getActivationRouteKey() {
      const query = { ...this.$route.query }
      delete query.tab
      return this.$router.resolve({
        path: this.$route.path,
        query,
        hash: this.$route.hash
      }).fullPath
    },
    retryMetadata() {
      this.actionInit = !this.hasActions
      this.metadataFailed = false
    },
    focusSearch() {
      return this.$refs.tableAction?.focusSearch()
    },
    setSearchValues(values) {
      return this.$refs.tableAction?.setSearchValues(values)
    },
    closeNodeSearch() {
      return this.$refs.tableAction?.closeNodeSearch()
    },
    handleTableSettingClick({ trigger }) {
      this.$refs.dataTable?.openColumnSetting(trigger)
    },
    changeQuickScope(option, key, value) {
      this.$refs.quickFilter?.changeScope(option, key, value)
    },
    handleRemoveQuickFilter(option) {
      this.$refs.quickFilter?.handleFilterClick(option)
    },
    handleQuickFilter(option) {
      if (option.route) {
        this.$router.push(option.route)
        return
      }
      if (option.filter) {
        const filter = { ...option.filter }
        if (option.active) {
          for (const key in filter) {
            filter[key] = ''
          }
        }
        this.filter(option.filter)
        return
      }
      if (option.callback) {
        option.callback(option.active)
      }
    },
    handleActionInitialDone() {
      this.actionInit = true
      this.emitQueryChange()
    },
    handleSelectionChange(val) {
      this.selectedRows = Array.isArray(val) ? [...val] : []
      this.$emit('selection-change', this.selectedRows)
    },
    _reloadTable() {
      this.dataTable?.getList()
    },
    updateInitQuery() {
      const tableReady = Boolean(this.$refs.dataTable?.$refs.dataTable)
      if (!this.actionInit || !tableReady) {
        const query = this.getMergedQuery()
        for (const key of Object.keys(this.initQuery)) {
          if (isFalsey(query[key])) {
            delete this.extraQuery[key]
          }
        }
        this.initQuery = { ...query }
        for (const key in query) {
          this.extraQuery[key] = query[key]
        }
        return true
      }
      for (const key of Object.keys(this.initQuery)) {
        delete this.extraQuery[key]
      }
      this.initQuery = {}
      return false
    },
    getMergedQuery() {
      const query = { ...this.searchQuery }
      const { params, groups } = this.columnParams
      if (groups.length) {
        query.filter_or = JSON.stringify([...orGroups(query), ...groups.map(({ terms }) => terms)])
      }
      // Each source contributes a separate AND term. An array of repeated
      // parameters must not be confused with a single comma-separated IN.
      for (const source of [this.filterQuery, params]) {
        for (const [key, value] of Object.entries(source)) {
          if (isFalsey(value)) continue
          if (query[key] == null) {
            query[key] = value
            continue
          }
          const values = [query[key]].flat()
          if (!values.some((item) => String(item) === String(value))) {
            query[key] = [...values, value]
          }
        }
      }
      return query
    },
    getEffectiveQuery() {
      const extraQuery = deepmerge(this.tableConfig.extraQuery || {}, this.extraQuery)
      return normalizeQuery({ ...extraQuery, ...this.getMergedQuery() }, this.staticSearchFields)
    },
    emitQueryChange() {
      if (this.hasActions && !this.actionInit) {
        return
      }
      const query = this.getEffectiveQuery()
      if (_.isEqual(query, this.lastEmittedQuery)) {
        return
      }
      this.lastEmittedQuery = _.cloneDeep(query)
      this.reportTreeQuery?.(this.tableUrl, query)
      this.$emit('query-change', query)
    },
    editTreeFilter(scope) {
      if (scope == null) return this.treeFilters?.edit()
      const current = this.treeCondition
      if (current?.scopeValue === scope || !current?.scopes?.some((item) => item.value === scope)) {
        return
      }
      return this.treeFilters.changeScope(scope)
    },
    editColumnFilter({ key, value }) {
      // Prefer the real header menu. The column may be hidden by preferences.
      const header = this.$refs.dataTable?.$el.querySelector(
        'th [data-column-prop="' + CSS.escape(key) + '"]'
      )
      const trigger = header?.closest('th')?.querySelector('.el-table__column-filter-trigger')
      if (trigger) {
        trigger.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        trigger.click()
      } else {
        this.$refs.tableAction?.editColumn(key, value)
      }
    },
    clearTreeFilter() {
      return this.treeFilters?.clear()
    },
    removeColumnFilter(key, value) {
      const current = this.columnQuery[key]
      if (Array.isArray(current)) {
        const remaining = current.filter((item) => item !== value)
        return this.filterColumn({ [key]: remaining.length > 1 ? remaining : remaining[0] })
      }
      this.filterColumn({ [key]: undefined })
    },
    async restoreListFilters(preset) {
      const available = this.$refs.dataTable?.totalColumns || []
      const columns = {}
      for (const { key, value } of preset?.columnFilters || []) {
        const column = available.find((col) => col.prop === key)
        const values = Array.isArray(value) ? value : [value]
        if (
          Array.isArray(value) &&
          (!column?.multiLookup || new Set(value).size !== value.length || value.length < 2)
        ) {
          return false
        }
        if (!validColumnValues(column, values)) return false
        columns[key] = value
      }
      if (!this.validColumnSelection(columns, preset?.tagConditions || [])) return false
      const filters = preset?.quickFilters || []
      const quick = this.$refs.quickFilter
      if (filters.length && !quick?.supportsFilters(filters)) return false
      if (preset?.treeSelection && !this.treeFilters) return false
      if (this.treeFilters && (this.treeCondition || preset?.treeSelection)) {
        const restored = await this.treeFilters.restore(preset?.treeSelection)
        if (restored === false) return false
      }
      this.columnQuery = columns
      this.filterQuery = quick?.restoreFilters(filters) || {}
      return true
    },
    // A deep link or an initial column selection overrides the page default
    // before the first request. Once mounted, each control owns its selection.
    overrideDefaults(attrs) {
      const keys = Object.keys(attrs).filter((key) => Object.hasOwn(this.initQuery, key))
      if (!keys.length) return
      const remaining = this.$refs.quickFilter?.removeMatching((item) =>
        keys.some((key) => Object.hasOwn(item.filter, key))
      )
      if (remaining) this.filterQuery = remaining
    },
    conflictingColumns(conflicts) {
      return filterTerms(this.columnQuery)
        .filter((term) => conflicts(term))
        .map((term) => term.key)
    },
    // Only the changed selection may displace contradictory standalone
    // conditions. Removing an option or replaying a snapshot has no winner.
    reconcileFilters(source, terms) {
      if (!terms.length) return false
      const fields = new Map(this.searchFields.map((field) => [field.value, field]))
      const conflicts = conflictsWith(terms, fields, this.conflictRules)
      if (source !== 'quick') {
        const remaining = this.$refs.quickFilter?.removeMatching((item) =>
          filterTerms(item.filter).some(conflicts)
        )
        if (remaining) this.filterQuery = remaining
      }
      if (source !== 'column') {
        const keys = this.conflictingColumns(conflicts)
        for (const key of keys) delete this.columnQuery[key]
        if (keys.length) this.dataTable?.clearColumnFilters(keys)
      }
      if (source !== 'tree' && filterTerms(this.treeCondition?.query).some(conflicts)) {
        this.clearTreeFilter()
      }
      if (source === 'tag') return false
      return this.$refs.tableAction?.removeConflictingSearchConditions(
        terms.map((term) => term.key),
        undefined,
        conflicts
      )
    },
    search(query, controls, submitted, editingColumn) {
      const attrs = query || {}
      this.searchQuery = attrs
      if (submitted) {
        if (editingColumn) delete this.columnQuery[editingColumn]
        this.reconcileFilters(
          'tag',
          submitted.filter((tag) => !tag.node)
        )
      } else if (!this.actionInit && this.waitForRouteFilters) {
        this.overrideDefaults(controls || this.searchQuery)
      }
      const init = this.updateInitQuery()
      this.$log.debug('ListTable: search table', attrs)
      this.$emit('tag-search', attrs)
      this.emitQueryChange()
      if (init) {
        return
      }
      const merged = this.getMergedQuery()
      this.$refs.dataTable?.$refs.dataTable?.search(merged, true)
    },
    validColumnSelection(selection, tags) {
      if (Array.isArray(selection.protocols) && selection.protocols.length > maxOrTerms) {
        return false
      }
      const { groups } = columnFilterParams(selection, this.$refs.dataTable?.totalColumns || [])
      return !groups.length || !compileAlternatives(tags, countColumnAlternatives(groups)).error
    },
    filterColumn(attrs) {
      if (
        !this.validColumnSelection(
          { ...this.columnQuery, ...attrs },
          this.$refs.tableAction?.tagConditions || []
        )
      ) {
        this.$message.warning(this.$t('SearchTooManyAlternatives'))
        return
      }
      for (const [key, value] of Object.entries(attrs)) {
        if (isFalsey(value)) delete this.columnQuery[key]
        else this.columnQuery[key] = value
      }
      if (!this.actionInit) this.overrideDefaults(attrs)
      this.applyFilter(attrs, 'column', attrs)
    },
    filter(attrs, changed) {
      this.filterQuery = attrs || {}
      this.applyFilter(this.filterQuery, 'quick', changed)
    },
    applyFilter(attrs, source, changed) {
      this.$emit('tag-filter', attrs)
      // Removing a tag emits the updated search. Submit the combined query once.
      if (changed && this.actionInit && this.reconcileFilters(source, filterTerms(changed))) return
      const init = this.updateInitQuery()
      const merged = this.getMergedQuery()
      this.emitQueryChange()
      this.$log.debug('ListTable: found filter change', attrs)
      if (init) {
        return
      }
      this.$refs.dataTable?.$refs.dataTable?.search(merged, true)
    },
    hasActionPerm(action) {
      const permRequired = this.permissions[action]
      return this.$hasPerm(permRequired)
    },
    handleDateChange(attrs, batch = false) {
      let dateFrom = ''
      let dateTo = ''
      try {
        dateFrom = attrs[0].toISOString()
        dateTo = attrs[1].toISOString()
      } catch (e) {
        this.$log.error('Handle date change error: ', attrs)
        const dateRange = getRecentDateRange(7)
        dateFrom = dateRange.dateStart
        dateTo = dateRange.dateEnd
      }
      this.extraQuery['date_from'] = dateFrom
      this.extraQuery['date_to'] = dateTo
      const query = {
        date_from: dateFrom,
        date_to: dateTo
      }
      this.$emit('tag-date-change', attrs)
      if (batch) return
      this.emitQueryChange()
      return this.dataTable?.searchDate(query)
    },
    handleTableLoaded(payload = {}) {
      this.$refs.tableAction?.finishSearch()
      const event = {
        ...payload,
        query: this.getEffectiveQuery(),
        requestQuery: payload.query || {},
        url: this.tableUrl
      }
      this.$emit('loaded', event)
    },
    toggleRowSelection(row, isSelected) {
      return this.dataTable.toggleRowSelection(row, isSelected)
    }
  }
}
</script>

<style lang="scss" scoped>
.list-table {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.list-table .table-content {
  min-width: 0;

  > :deep(.ibox) {
    --el-card-border-radius: var(--list-corner-radius);

    // Element Plus transitions all card properties by default, including the
    // flex sizing applied when a list fills its page. Never animate that layout.
    transition: none;
    // The outer card owns the list border and rounded corners. Clip the inner
    // table so its square layers cannot interrupt the four corner arcs.
    overflow: hidden;
  }

  :deep(.el-card__body) {
    padding: 0;
  }

  :deep(.el-data-table__body > .el-table),
  :deep(.el-table__inner-wrapper) {
    border-radius: 0;
  }

  :deep(.el-data-table__body > .el-table--border) {
    &::before,
    &::after {
      display: none;
    }

    > .el-table__inner-wrapper > .el-table__border-left-patch,
    > .el-table__inner-wrapper > .el-table__border-right-patch,
    > .el-table__inner-wrapper > .el-table__border-bottom-patch {
      display: none;
    }

    tr > .el-table__cell:last-child {
      border-right: 0 !important;
    }
  }

  :deep(.el-table__row .cell) {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  :deep(:is(td.show-full-content .cell, .cell:has(.col-full-content))) {
    overflow: visible;
    height: auto;
    white-space: normal !important;
    word-break: break-all !important;
    line-height: 1.4;
    text-overflow: clip;
  }

  :deep(.el-table__expanded-cell pre) {
    max-height: 500px;
    overflow-y: scroll;
  }

  // .el-button-ungroup .el-dropdown > .more-action {
  //   height: 24.6px;
  // }
}

//修改颜色
.el-button--text {
  color: var(--color-primary);
}
</style>
