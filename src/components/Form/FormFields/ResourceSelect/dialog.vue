<template>
  <Dialog
    :before-close="handleBeforeDialogClose"
    :close-on-click-modal="Boolean(unsavedChangesMessage) && !disabledStatus"
    :disabled-status="disabledStatus"
    :title="dialogTitle"
    :show-confirm="!previewTable"
    :cancel-title="previewTable ? 'Close' : 'Cancel'"
    :visible="visible"
    class="resource-select-dialog"
    max-width="880px"
    top="6vh"
    width="880px"
    @cancel="handleCancel"
    @confirm="handleConfirm"
    @update:visible="handleVisibleChange"
  >
    <template #header="{ titleId, titleClass }">
      <div :id="titleId" :class="[titleClass, 'resource-select-dialog__title']">
        {{ dialogTitle }}
      </div>
      <slot name="header-extra" />
    </template>

    <div v-if="previewTable" class="resource-select-dialog__panel resource-select-dialog__preview">
      <ListTable
        ref="availableTable"
        fill-height
        :header-actions="{ ...baseHeaderActions, hasLeftActions: false, hasLabelSearch: false }"
        :table-config="previewTableConfig"
        :table-metadata-provider="previewTable.metadata"
      />
    </div>
    <div v-else class="resource-select-dialog__content">
      <div :aria-label="dialogTitle" class="resource-select-dialog__tabs" role="tablist">
        <button
          :aria-selected="activeTab === 'selected'"
          :class="{ 'is-active': activeTab === 'selected' }"
          :tabindex="activeTab === 'selected' ? 0 : -1"
          class="resource-select-dialog__tab"
          role="tab"
          type="button"
          @click="selectDialogTab('selected')"
          @keydown.right.prevent="selectDialogTab('available')"
        >
          <span class="resource-select-dialog__tab-label">
            <span>{{
              $t('ResourceSelectSelectedResources', {
                resource: displayResourceName
              })
            }}</span>
            <span class="resource-select-dialog__tab-count">({{ selectedCount }})</span>
          </span>
        </button>
        <button
          :aria-selected="activeTab === 'available'"
          :class="{ 'is-active': activeTab === 'available' }"
          :tabindex="activeTab === 'available' ? 0 : -1"
          class="resource-select-dialog__tab"
          role="tab"
          type="button"
          @click="selectDialogTab('available')"
          @keydown.left.prevent="selectDialogTab('selected')"
        >
          <span class="resource-select-dialog__tab-label">
            <span>{{
              $t('ResourceSelectUnselectedResources', {
                resource: displayResourceName
              })
            }}</span>
            <span v-if="availableCount !== null" class="resource-select-dialog__tab-count">
              ({{ availableCount }})
            </span>
          </span>
        </button>
      </div>

      <div v-show="activeTab === 'available'" class="resource-select-dialog__panel">
        <ListTable
          ref="availableTable"
          fill-height
          :header-actions="availableHeaderActions"
          :table-config="availableTableConfig"
          :table-metadata-provider="getSharedTableMetadata"
          @selection-change="handleAvailableSelectionChange"
        />
      </div>

      <div v-show="activeTab === 'selected'" class="resource-select-dialog__panel">
        <ListTable
          ref="selectedTable"
          fill-height
          :header-actions="selectedHeaderActions"
          :table-config="selectedTableConfig"
          :table-metadata-provider="getSharedTableMetadata"
          @selection-change="handleSelectedSelectionChange"
        />
      </div>
    </div>
    <SettingsDialog
      v-if="closePromptVisible"
      :visible="true"
      :title="$t('SettingsForm.Save')"
      width="440px"
      align-center
      confirm-title="SettingsForm.Save"
      @update:visible="closePromptVisible = $event"
      @cancel="discardDraft"
      @confirm="confirmDraft"
    >
      <template #cancel-label>{{ $t('SettingsForm.DiscardChanges') }}</template>
      {{ unsavedChangesMessage }}
    </SettingsDialog>
  </Dialog>
</template>

<script>
import { createSourceIdCache } from '@/api/common'
import Dialog from '@/components/Dialog/index.vue'
import SettingsDialog from '@/components/Settings/SettingsDialog.vue'
import ListTable from '@/components/Table/ListTable/index.vue'

const defaultColumnsByResource = {
  '/api/v1/accounts/accounts/': ['name', 'username', 'asset', 'secret_type', 'actions'],
  '/api/v1/assets/assets/': ['name', 'address', 'platform', 'category', 'type', 'zone', 'actions'],
  '/api/v1/labels/labels/': ['name', 'value', 'color', 'actions'],
  '/api/v1/users/groups/': ['name', 'users_amount', 'comment', 'actions'],
  '/api/v1/users/users/': ['name', 'username', 'email', 'source', 'is_active', 'actions']
}

const genericDefaultColumns = ['name', 'value', 'address', 'username', 'actions']

export default {
  name: 'ResourceSelectDialog',
  components: { Dialog, SettingsDialog, ListTable },
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    value: {
      type: Array,
      default: () => []
    },
    previewTable: Object,
    selectedResources: {
      type: Array,
      default: () => []
    },
    initialTab: {
      type: String,
      default: 'available'
    },
    url: {
      type: String,
      required: true
    },
    resourceName: {
      type: String,
      default: ''
    },
    title: {
      type: String,
      default: ''
    },
    closeOnConfirm: {
      type: Boolean,
      default: true
    },
    unsavedChangesMessage: {
      type: String,
      default: ''
    },
    disabledStatus: Boolean,
    valueKey: {
      type: String,
      default: 'id'
    },
    queryParams: {
      type: [Object, Function],
      default: () => ({})
    },
    nodeFilter: {
      type: [Boolean, Object],
      default: false
    },
    canSelect: {
      type: Function,
      default: () => true
    },
    columnsMeta: {
      type: Object,
      default: () => ({})
    },
    columns: {
      type: Array,
      default: () => []
    },
    columnsShow: {
      type: Object,
      default: () => ({})
    },
    pageSize: {
      type: Number,
      default: 10
    },
    pagerCount: {
      type: Number,
      default: 7
    },
    pageSizeSelect: { type: Object, default: undefined }
  },
  emits: ['cancel', 'confirm', 'update:visible', 'add-resource'],
  data() {
    const resourceCache = new Map()
    this.selectedResources.forEach((item) => {
      const id = item?.[this.valueKey] ?? item?.value ?? item?.id
      const name = String(item?.name || '').trim()
      if (id !== undefined && id !== null && id !== '' && name) {
        resourceCache.set(String(id), { value: id, name })
      }
    })
    return {
      activeTab: this.initialTab,
      draftValue: [...this.value],
      closePromptVisible: false,
      availableCount: null,
      availableChecked: [],
      selectedChecked: [],
      sharedPageSize: Math.min(Math.max(this.pageSize, 1), 100),
      availableDirty: false,
      selectedDirty: false,
      nodePopoversPreparedForClose: false,
      selectionVersion: 0,
      selectionSpm: null,
      selectionSpmVersion: -1,
      selectionSpmPromise: null,
      selectionSpmPromiseVersion: -1,
      resourceCache,
      tableMetadataRequestUrl: '',
      tableMetadataRequest: null,
      sharedNodeTreeState: {
        asset: {
          data: [],
          defaultExpandedKeys: [],
          loaded: false,
          loading: false,
          response: null
        },
        type: {
          data: [],
          defaultExpandedKeys: [],
          loaded: false,
          loading: false,
          response: null
        }
      }
    }
  },
  computed: {
    baseHeaderActions() {
      return {
        hasLeftActions: true,
        hasCreate: false,
        hasBulkDelete: false,
        hasBulkUpdate: false,
        hasMoreActions: false,
        hasRightActions: true,
        hasColumnSetting: true,
        hasImport: false,
        hasExport: false,
        hasRefresh: false,
        hasLabelSearch: true,
        labelSearchConfig: {
          alignToBoundaryEnd: true,
          boundaryEndGap: 5,
          boundarySelector: '.resource-select-dialog.el-dialog',
          maxWidth: 640,
          placement: 'bottom-end'
        },
        hasNodeSearch: Boolean(this.nodeFilter),
        nodeSearchConfig: {
          ...(typeof this.nodeFilter === 'object' ? this.nodeFilter : {}),
          sharedTreeState: this.sharedNodeTreeState
        },
        searchConfig: {
          getUrlQuery: false
        }
      }
    },
    availableHeaderActions() {
      return {
        ...this.baseHeaderActions,
        extraActions: [
          {
            name: 'addSelectedResources',
            title: this.$t('ResourceSelectAddSelected', {
              count: this.availableChecked.length
            }),
            type: 'primary',
            can: () => this.availableChecked.length > 0,
            callback: () => this.addResources(this.availableChecked)
          }
        ]
      }
    },
    selectedHeaderActions() {
      return {
        ...this.baseHeaderActions,
        extraActions: [
          {
            name: 'removeSelectedResources',
            title: this.$t('ResourceSelectRemoveSelected', {
              count: this.selectedChecked.length
            }),
            type: 'danger',
            can: () => this.selectedChecked.length > 0,
            callback: () => this.removeResources(this.selectedChecked)
          },
          {
            name: 'resourceSelectMoreActions',
            title: this.$t('MoreActions'),
            dropdown: [
              {
                name: 'clearSelectedResources',
                title: this.$t('ResourceSelectRemoveAll'),
                icon: 'fa-square-minus',
                can: () => this.selectedCount > 0,
                callback: () => this.clearSelected()
              }
            ]
          }
        ]
      }
    },
    displayResourceName() {
      return this.resourceName || ''
    },
    dialogTitle() {
      return (
        this.title || this.$t('ResourceSelectDialogTitle', { resource: this.displayResourceName })
      )
    },
    selectedCount() {
      return this.draftValue.length
    },
    selectedIdSet() {
      return new Set(this.draftValue)
    },
    effectivePageSize() {
      return Math.min(Math.max(this.pageSize, 1), 100)
    },
    tableUrl() {
      const url = new URL(this.url, location.origin)
      url.searchParams.delete('fields_size')
      return `${url.pathname}${url.search}${url.hash}`
    },
    defaultColumns() {
      let columns
      if (Array.isArray(this.columnsShow.default)) {
        columns = this.columnsShow.default
      } else {
        const urlPathname = new URL(this.url, location.origin).pathname
        const pathname = urlPathname.endsWith('/') ? urlPathname : `${urlPathname}/`
        columns = defaultColumnsByResource[pathname] || genericDefaultColumns
      }
      const filteredColumns = columns.filter((column) => {
        const name = typeof column === 'object' ? column?.prop : column
        return name !== 'id' && name !== 'actions'
      })
      return [...(filteredColumns.length > 0 ? filteredColumns : ['name']), 'actions']
    },
    minimumColumns() {
      const configured = Array.isArray(this.columnsShow.min) ? this.columnsShow.min : []
      return [...new Set(['name', 'actions', ...configured])].filter((column) => column !== 'id')
    },
    tableName() {
      const pathname = new URL(this.url, location.origin).pathname.replaceAll('/', '_')
      const tableColumns = this.columns.length > 0 ? this.columns : this.defaultColumns
      const columnsKey = tableColumns.length > 0 ? `_${tableColumns.join('_')}` : ''
      return `ResourceSelect${pathname}${columnsKey}`
    },
    commonTableConfig() {
      return {
        url: this.tableUrl,
        id: this.valueKey,
        savePageSize: false,
        paginationSize: this.effectivePageSize,
        extraPaginationAttrs: { pagerCount: this.pagerCount },
        pageSizeSelect: this.pageSizeSelect,
        paginationSizes: [...new Set([10, 15, this.effectivePageSize, 30, 50, 100])]
          .filter((size) => size <= 100)
          .sort((a, b) => a - b),
        persistSelection: false,
        saveQuery: false,
        tableAttrs: {
          rowKey: this.valueKey,
          size: 'small'
        },
        actionsColumnPosition: 'start',
        selectionFixed: 'left',
        selectionWidth: 40,
        columnsShow: {
          ...this.columnsShow,
          min: this.minimumColumns,
          default: this.defaultColumns
        },
        columnsMeta: {
          name: {
            formatterArgs: {
              can: false
            }
          },
          ...this.columnsMeta
        }
      }
    },
    previewTableConfig() {
      if (!this.previewTable) return null
      return {
        ...this.commonTableConfig,
        name: this.tableName + 'Preview',
        columns: this.columns,
        columnsShow: this.columnsShow,
        hasSelection: Boolean(this.previewTable.hasSelection),
        persistSelection: Boolean(this.previewTable.hasSelection),
        columnsMeta: { ...this.columnsMeta, actions: { has: false } },
        request: this.previewTable.request
      }
    },
    availableTableConfig() {
      return {
        ...this.commonTableConfig,
        name: `${this.tableName}Resources`,
        canSelect: this.canSelect,
        columnsMeta: {
          ...this.commonTableConfig.columnsMeta,
          actions: {
            className: 'resource-select-action-column',
            fitWidth: false,
            fixed: 'left',
            hideHeaderLabel: true,
            width: '60px',
            formatterArgs: {
              compact: true,
              squareButtons: true,
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'add',
                  title: this.$t('Add'),
                  icon: 'fa-solid fa-plus',
                  showTip: false,
                  can: ({ row }) => this.canSelect(row),
                  callback: ({ row }) => this.addResources([row])
                }
              ]
            }
          }
        },
        request: this.requestAvailablePage
      }
    },
    selectedTableConfig() {
      return {
        ...this.commonTableConfig,
        name: `${this.tableName}Resources`,
        columnsMeta: {
          ...this.commonTableConfig.columnsMeta,
          actions: {
            className: 'resource-select-action-column',
            fitWidth: false,
            fixed: 'left',
            hideHeaderLabel: true,
            width: '60px',
            formatterArgs: {
              compact: true,
              squareButtons: true,
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'remove',
                  title: this.$t('Remove'),
                  icon: 'fa-solid fa-minus',
                  iconStyle: { transform: 'scaleX(0.78) scaleY(1.25)' },
                  showTip: false,
                  hoverType: 'danger',
                  callback: ({ row }) => this.removeResources([row])
                }
              ]
            }
          }
        },
        request: this.requestSelectedPage
      }
    }
  },
  watch: {
    activeTab(value, previousValue) {
      const previousRef = previousValue === 'selected' ? 'selectedTable' : 'availableTable'
      const previousTable = this.$refs[previousRef]?.dataTable?.dataTable
      if (previousTable?.size) {
        this.sharedPageSize = previousTable.size
      }
      this.$nextTick(() => {
        const tableRef = value === 'selected' ? 'selectedTable' : 'availableTable'
        const pageSizeSynced = this.syncTablePageSize(tableRef)
        const columnsSynced = this.syncTableColumns(tableRef)
        const dataDirty = value === 'selected' ? this.selectedDirty : this.availableDirty
        if (dataDirty || (pageSizeSynced && !columnsSynced)) {
          this.$refs[tableRef]?.dataTable?.dataTable?.getList()
        }
        if (value === 'selected') {
          this.selectedDirty = false
        } else {
          this.availableDirty = false
        }
      })
    }
  },
  mounted() {
    document.addEventListener('keydown', this.handleDialogShortcut)
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.handleDialogShortcut)
  },
  methods: {
    cacheResources(resources) {
      resources.forEach((item) => {
        const id = item?.[this.valueKey] ?? item?.value ?? item?.id
        const name = String(item?.name || '').trim()
        if (id !== undefined && id !== null && id !== '' && name) {
          this.resourceCache.set(String(id), { value: id, name })
        }
      })
    },
    getSelectedResources() {
      return this.draftValue.map((id) => this.resourceCache.get(String(id))).filter(Boolean)
    },
    getSharedTableMetadata(url) {
      // ListTable strips data filters from OPTIONS. Keep an explicitly selected organization.
      const oid = this.getQueryParams().oid
      const metadataUrl = new URL(url, location.origin)
      if (oid) metadataUrl.searchParams.set('oid', oid)
      const requestUrl = metadataUrl.pathname + metadataUrl.search
      if (this.tableMetadataRequest && this.tableMetadataRequestUrl === requestUrl) {
        return this.tableMetadataRequest
      }

      this.tableMetadataRequestUrl = requestUrl
      const request = this.$store.dispatch('common/getUrlMeta', { url: requestUrl })
      const sharedRequest = request.catch((error) => {
        if (this.tableMetadataRequest === sharedRequest) {
          this.tableMetadataRequest = null
          this.tableMetadataRequestUrl = ''
        }
        throw error
      })
      this.tableMetadataRequest = sharedRequest
      return sharedRequest
    },
    handleAvailableSelectionChange(rows) {
      this.availableChecked = rows
    },
    handleSelectedSelectionChange(rows) {
      this.selectedChecked = rows
    },
    handleDialogShortcut(event) {
      if (
        this.closePromptVisible ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return
      }
      const target = event.target
      if (
        event.key !== '/' ||
        target?.closest?.('input, textarea, select, [contenteditable="true"]')
      ) {
        return
      }

      const tableRef = this.activeTab === 'selected' ? 'selectedTable' : 'availableTable'
      const table = this.$refs[tableRef]
      if (!table) {
        return
      }
      event.preventDefault()
      table.focusSearch()
    },
    async closeNodeSearchPopovers() {
      await Promise.all([
        this.$refs.availableTable?.closeNodeSearch(),
        this.$refs.selectedTable?.closeNodeSearch()
      ])
    },
    async handleBeforeDialogClose(done) {
      if (!this.canDismiss()) return
      await this.closeNodeSearchPopovers()
      this.nodePopoversPreparedForClose = true
      done()
    },
    async handleBeforeTabLeave(nextTab, currentTab) {
      if (nextTab === currentTab) {
        return true
      }
      const currentTable = currentTab === 'selected' ? 'selectedTable' : 'availableTable'
      await this.$refs[currentTable]?.closeNodeSearch()
      return true
    },
    async selectDialogTab(nextTab) {
      const currentTab = this.activeTab
      if (nextTab === currentTab) {
        return
      }
      const canLeave = await this.handleBeforeTabLeave(nextTab, currentTab)
      if (canLeave !== false) {
        this.activeTab = nextTab
      }
    },
    syncTablePageSize(refName) {
      const table = this.$refs[refName]?.dataTable?.dataTable
      if (!table || table.size === this.sharedPageSize) {
        return false
      }
      table.size = this.sharedPageSize
      table.page = table.firstPage
      return true
    },
    syncTableColumns(refName) {
      const autoTable = this.$refs[refName]?.$refs?.dataTable
      if (!autoTable?.tableColumnsStorage) {
        return false
      }
      const storedColumns = autoTable.tableColumnsStorage.get()
      const currentColumns = autoTable.popoverColumns?.currentCols || []
      if (
        !Array.isArray(storedColumns) ||
        JSON.stringify(storedColumns) === JSON.stringify(currentColumns)
      ) {
        return false
      }
      autoTable.cleanColumnsShow()
      autoTable.filterShowColumns()
      autoTable.generatePopoverColumns()
      return true
    },
    getQueryParams() {
      const params = typeof this.queryParams === 'function' ? this.queryParams() : this.queryParams
      const normalizedParams = { ...(params || {}) }
      delete normalizedParams.fields_size
      return normalizedParams
    },
    normalizeResponse(response) {
      if (Array.isArray(response)) {
        return { results: response, count: response.length, next: null }
      }
      return {
        results: response?.results || [],
        count: Number(response?.count || 0),
        next: response?.next || null
      }
    },
    parseTableRequest(requestUrl, axiosConfig = {}) {
      const queryIndex = requestUrl.indexOf('?')
      const baseUrl = queryIndex === -1 ? requestUrl : requestUrl.slice(0, queryIndex)
      const queryString = queryIndex === -1 ? '' : requestUrl.slice(queryIndex + 1)
      return {
        baseUrl,
        signal: axiosConfig.signal,
        params: {
          ...(axiosConfig?.params || {}),
          ...Object.fromEntries(new URLSearchParams(queryString))
        }
      }
    },
    async requestResourcePage(request, selectionParams = {}) {
      const response = await this.$axios.get(request.baseUrl, {
        signal: request.signal,
        params: {
          ...this.getQueryParams(),
          ...request.params,
          ...selectionParams
        }
      })
      const data = this.normalizeResponse(response)
      this.cacheResources(data.results)
      return data
    },
    async requestAvailablePage(requestUrl, axiosConfig) {
      const version = this.selectionVersion
      const request = this.parseTableRequest(requestUrl, axiosConfig)
      const shouldUpdateCount = !this.hasAvailableFilters()
      const excludeSpm = await this.getSelectionSpm()
      const data = await this.requestResourcePage(request, { exclude_spm: excludeSpm || undefined })
      if (shouldUpdateCount && version === this.selectionVersion && !request.signal?.aborted) {
        this.availableCount = data.count
      }
      return { data }
    },
    hasAvailableFilters() {
      const query = this.$refs.availableTable?.getMergedQuery?.() || {}
      return Object.values(query).some((value) => {
        if (Array.isArray(value)) {
          return value.length > 0
        }
        if (value && typeof value === 'object') {
          return Object.keys(value).length > 0
        }
        return value !== '' && value !== undefined && value !== null
      })
    },
    async getSelectionSpm() {
      const version = this.selectionVersion
      if (this.selectionSpmVersion === version) {
        return this.selectionSpm
      }

      if (this.draftValue.length === 0) {
        this.selectionSpm = null
        this.selectionSpmVersion = version
        return null
      }

      if (this.selectionSpmPromise && this.selectionSpmPromiseVersion === version) {
        return this.selectionSpmPromise
      }

      const task = createSourceIdCache([...this.draftValue]).then(({ spm }) => {
        if (version !== this.selectionVersion) {
          return this.getSelectionSpm()
        }
        this.selectionSpm = spm
        this.selectionSpmVersion = version
        return this.selectionSpm
      })
      this.selectionSpmPromise = task
      this.selectionSpmPromiseVersion = version

      try {
        return await task
      } finally {
        if (this.selectionSpmPromise === task) {
          this.selectionSpmPromise = null
          this.selectionSpmPromiseVersion = -1
        }
      }
    },
    async requestSelectedPage(requestUrl, axiosConfig) {
      if (this.draftValue.length === 0) {
        return { data: { results: [], count: 0 } }
      }
      const request = this.parseTableRequest(requestUrl, axiosConfig)
      const spm = await this.getSelectionSpm()
      return { data: await this.requestResourcePage(request, { spm }) }
    },
    invalidateSelectionCache() {
      this.selectionVersion += 1
      this.selectionSpm = null
      this.selectionSpmVersion = -1
      this.selectionSpmPromise = null
      this.selectionSpmPromiseVersion = -1
      this.$refs.availableTable?.dataTable?.dataTable?.clearSelection()
      this.$refs.selectedTable?.dataTable?.dataTable?.clearSelection()
      this.availableChecked = []
      this.selectedChecked = []
    },
    removeRowsFromTable(refName, ids) {
      const table = this.$refs[refName]?.dataTable?.dataTable
      if (!table) {
        return
      }
      const idSet = new Set(ids)
      const beforeCount = table.data.length
      table.data = table.data.filter((row) => !idSet.has(row[this.valueKey]))
      const removedCount = beforeCount - table.data.length
      table.total = Math.max((table.total || 0) - removedCount, 0)
      table.page = Math.min(table.page, Math.max(table.firstPage, table.lastPageNum))
      // Use the same request lifecycle as pagination so an older response cannot restore moved rows.
      table.getList({ loading: false })
    },
    addResources(rows) {
      this.cacheResources(rows)
      const addedIds = []
      rows
        .filter((row) => this.canSelect(row))
        .forEach((row) => {
          const id = row[this.valueKey]
          if (!this.selectedIdSet.has(id)) {
            this.draftValue.push(id)
            addedIds.push(id)
            this.$emit('add-resource', row)
          }
        })
      if (addedIds.length === 0) {
        return
      }
      this.invalidateSelectionCache()
      if (this.availableCount !== null) {
        this.availableCount = Math.max(this.availableCount - addedIds.length, 0)
      }
      this.removeRowsFromTable('availableTable', addedIds)
      this.selectedDirty = true
    },
    removeResources(rows) {
      const selectedIds = this.selectedIdSet
      const removedIds = new Set(
        rows.map((row) => row[this.valueKey]).filter((id) => selectedIds.has(id))
      )
      if (removedIds.size === 0) {
        return
      }
      this.draftValue = this.draftValue.filter((id) => !removedIds.has(id))
      this.invalidateSelectionCache()
      if (this.availableCount !== null) {
        this.availableCount += removedIds.size
      }
      this.removeRowsFromTable('selectedTable', [...removedIds])
      this.availableDirty = true
    },
    clearSelected() {
      const removedCount = this.selectedCount
      this.draftValue = []
      this.invalidateSelectionCache()
      if (this.availableCount !== null) {
        this.availableCount += removedCount
      }
      const table = this.$refs.selectedTable?.dataTable?.dataTable
      if (table) {
        table.data = []
        table.total = 0
        table.page = table.firstPage
        table.getList({ loading: false })
      }
      this.availableDirty = true
    },
    async handleVisibleChange(value) {
      if (!value) {
        if (!this.nodePopoversPreparedForClose) {
          await this.closeNodeSearchPopovers()
        }
        this.nodePopoversPreparedForClose = false
      }
      this.$emit('update:visible', value)
    },
    async handleConfirm() {
      await this.closeNodeSearchPopovers()
      const pendingAdditions = this.availableChecked.filter(
        (row) => this.canSelect(row) && !this.selectedIdSet.has(row[this.valueKey])
      )
      const pendingRemovals = this.selectedChecked.filter((row) =>
        this.selectedIdSet.has(row[this.valueKey])
      )

      if (pendingAdditions.length > 0 || pendingRemovals.length > 0) {
        let message
        if (pendingAdditions.length > 0 && pendingRemovals.length > 0) {
          message = this.$t('ResourceSelectPendingChangesConfirm', {
            addCount: pendingAdditions.length,
            removeCount: pendingRemovals.length
          })
        } else if (pendingAdditions.length > 0) {
          message = this.$t('ResourceSelectPendingAddConfirm', {
            count: pendingAdditions.length
          })
        } else {
          message = this.$t('ResourceSelectPendingRemoveConfirm', {
            count: pendingRemovals.length
          })
        }

        try {
          await this.$confirm(message, this.$t('Confirm'), {
            type: 'warning',
            confirmButtonText: this.$t('Confirm'),
            cancelButtonText: this.$t('Cancel')
          })
        } catch (_) {
          return
        }

        this.addResources(pendingAdditions)
        this.removeResources(pendingRemovals)
      }

      this.confirmDraft()
    },
    confirmDraft() {
      this.closePromptVisible = false
      this.$emit('confirm', [...this.draftValue], this.getSelectedResources())
      if (this.closeOnConfirm) this.$emit('update:visible', false)
    },
    canDismiss() {
      if (this.disabledStatus || this.closePromptVisible) return false
      if (
        this.unsavedChangesMessage &&
        (this.value.length !== this.selectedCount ||
          this.value.some((id) => !this.selectedIdSet.has(id)))
      ) {
        this.closePromptVisible = true
        return false
      }
      return true
    },
    handleCancel() {
      if (this.canDismiss()) return this.discardDraft()
    },
    async discardDraft() {
      this.closePromptVisible = false
      await this.closeNodeSearchPopovers()
      this.$emit('cancel')
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style lang="scss">
.resource-select-dialog.el-dialog {
  --resource-select-dialog-max-height: min(620px, 88vh);
  --resource-select-dialog-body-background: var(--el-fill-color-lighter, #fafafa);
  --tab-page-header-height: 40px;
  --tab-page-navigation-background-color: var(--page-background-color, #fff);

  height: var(--resource-select-dialog-max-height);
  max-height: var(--resource-select-dialog-max-height);
  display: flex;
  flex-direction: column;

  .el-dialog__header {
    flex: 0 0 auto;
    padding: 12px 24px !important;
    border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
  }

  .el-dialog__headerbtn {
    top: 50%;
    right: 20px;
    transform: translateY(-50%);
  }

  .el-dialog__body {
    flex: 1 1 auto;
    min-height: 0;
    padding: 0 0 10px !important;
    overflow: hidden;
    background: var(--resource-select-dialog-body-background);
  }

  .el-dialog__footer {
    flex: 0 0 auto;
    padding: 10px 24px !important;
    border-top: 1px solid var(--panel-border-color, var(--el-border-color));
  }

  .el-dialog__body > div {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .resource-select-dialog__title {
    display: flex;
    align-items: center;
    min-height: 28px;
    padding-right: 32px;
    font-weight: 600;
  }

  .resource-select-dialog__tabs {
    position: relative;
    display: flex;
    flex: 0 0 auto;
    align-items: stretch;
    width: 100%;
    height: var(--tab-page-header-height);
    box-sizing: border-box;
    padding-inline: 7px;
    gap: 0;
    background-color: var(--tab-page-navigation-background-color);
  }

  .resource-select-dialog__tab {
    position: relative;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    height: var(--tab-page-header-height);
    padding: 0 24px;
    box-sizing: border-box;
    border: 0;
    border-radius: 0;
    outline: none;
    background-color: transparent;
    color: var(--el-text-color-primary, #303133);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    line-height: 1;
    user-select: none;
    white-space: nowrap;
    transition:
      color 120ms ease,
      background-color 120ms ease;

    &.is-active {
      .resource-select-dialog__tab-label::after {
        content: '';
        position: absolute;
        right: -6px;
        bottom: 0;
        left: -6px;
        height: 2px;
        border-radius: 3px;
        background-color: var(--el-color-primary);
      }
    }

    &:not(.is-active):hover {
      color: var(--el-text-color-primary, #303133);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -4px;
    }
  }

  .resource-select-dialog__tab-label {
    position: relative;
    display: inline-flex;
    align-items: center;
    height: 100%;
    gap: 4px;
  }

  .resource-select-dialog__tab-count {
    color: inherit;
    font-size: inherit;
    opacity: 0.62;
  }

  .resource-select-dialog__content,
  .resource-select-dialog__panel {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
    background: var(--resource-select-dialog-body-background);
  }

  .resource-select-dialog__content {
    gap: 8px;
  }

  .resource-select-dialog__panel {
    box-sizing: border-box;
    padding-inline: 24px;
  }

  .resource-select-dialog__preview {
    padding-top: 8px;

    .table-action__toolbar .search.left {
      margin-inline: auto 0;
    }
  }

  .list-table {
    flex: 1 1 auto;
    height: 100%;
    min-height: 0;
    gap: 8px;
    background: var(--resource-select-dialog-body-background);
  }

  .table-content {
    flex: 1 1 auto;
    min-height: 0;
  }

  .table-content > .el-card,
  .table-content > .el-card > .el-card__body,
  .auto-data-table,
  .auto-data-table > .auto-data-table__content,
  .auto-data-table .el-data-table {
    height: 100%;
    min-height: 0;
    background: var(--resource-select-dialog-body-background);
  }

  .table-content > .el-card {
    border: 0;
  }

  .auto-data-table .el-data-table > .el-data-table__surface {
    // Header, tabs, toolbar, dialog padding and footer use 180px in total.
    // Keep the table inside the dialog's fixed-height content area.
    max-height: calc(var(--resource-select-dialog-max-height) - 180px);
  }

  .el-dialog__body .table-action .table-action__toolbar .search {
    gap: 8px;

    &.has-label-filter .search-primary {
      margin-left: 0;
    }
  }

  .resource-select-action-column {
    border-right-color: transparent !important;
  }

  .el-data-table__body > .el-table--border {
    --el-table-border-color: var(--panel-border-color, var(--el-border-color));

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
}
</style>
