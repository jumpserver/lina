<template>
  <div>
    <ListTable
      v-bind="$attrs"
      ref="ListTable"
      :header-actions="iHeaderActions"
      :table-config="iTableConfig"
    >
      <template v-if="$slots['search-after']" #search-after>
        <slot name="search-after" />
      </template>
    </ListTable>
    <Drawer
      v-if="drawerComponent"
      ref="pageDrawer"
      :key="drawerGeneration"
      v-bind="formHostProps"
      v-model:visible="drawerVisible"
      :action="action"
      :class="[action]"
      :component="drawerComponent"
      :component-key="drawerGeneration"
      :component-listeners="drawerListeners"
      :component-props="mergedDrawerProps"
      :title="drawerTitle"
      class="page-drawer"
      @form-finished="handleFormFinished"
    />
  </div>
</template>

<script>
import ListTable from '../ListTable'
import Drawer from '@/components/Drawer/PageDrawer.vue'
import drawerPageMixin from '@/components/Drawer/pageMixin'
import { setUrlParam } from '@/utils/common/index'
import { eventBus } from '@/utils/vue/eventbus'
import * as _ from 'lodash-es'

export default {
  name: 'GenericListPage',
  components: { ListTable, Drawer },
  mixins: [drawerPageMixin],
  props: {
    tableConfig: { type: Object, required: true },
    headerActions: { type: Object, required: true },
    reloadOrderQuery: { type: String, default: '-date_updated' }
  },
  data() {
    return { tableActive: true }
  },
  computed: {
    iHeaderActions() {
      const actions = { ...this.headerActions }
      actions.onCreate = actions.onCreate || this.onCreate
      return actions
    },
    iTableConfig() {
      const config = _.cloneDeep(this.tableConfig)
      const actionMap = {
        'columnsMeta.actions.formatterArgs.onUpdate': this.onUpdate,
        'columnsMeta.actions.formatterArgs.onClone': this.onClone,
        'columnsMeta.name.formatterArgs.onClick': this.onDetail
      }
      for (const [key, value] of Object.entries(actionMap)) {
        if (_.get(config, key)) {
          continue
        }
        _.set(config, key, value)
      }
      const columnsMeta = config.columnsMeta
      for (const value of Object.values(columnsMeta)) {
        const formatter = value?.formatter
        const formatterArgs = value?.formatterArgs
        // console.log('>>> name: ', key)
        // console.log('>>> formatter: ', formatter)
        const detailFormatters = ['AmountFormatter', 'DetailFormatter']
        if (
          formatter &&
          detailFormatters.includes(formatter.name) &&
          formatterArgs?.drawer !== false
        ) {
          value.formatterArgs = { ...formatterArgs, onClick: this.onDetail }
        }
      }
      return config
    }
  },
  mounted() {
    this.ownerPath = this.$route.path
    eventBus.on('drawer-resource-change', this.onRouteDrawerResourceChange)
  },
  beforeUnmount() {
    eventBus.off('drawer-resource-change', this.onRouteDrawerResourceChange)
  },
  activated() {
    this.tableActive = true
  },
  deactivated() {
    this.tableActive = false
  },
  methods: {
    onDetail(payload) {
      this.openLocalDetail(payload)
      const { row, id } = this.drawerContext || {}
      // A link to a related object must never inherit the source row's actions.
      if (id && row?.id === id) {
        this.drawerContext.getRowActions = this.getRowActions
        this.drawerContext.getListColumn = this.getListColumn
      }
    },
    getListColumn(prop) {
      const table = this.$refs.ListTable?.$refs.dataTable
      return table?.totalColumns.find((item) => item.prop === prop)
    },
    getRowActions(object) {
      const list = this.$refs.ListTable
      const col = this.getListColumn('actions')
      if (!col?.formatter?.getDetailActions) return null
      const source = this.drawerContext?.row
      if (!source || source.id !== object.id) return null
      // Preserve list-only fields and row identity for callbacks that update the table.
      // A task may have changed state since this page of the list was fetched.
      const getDetailRow = col.formatterArgs?.getDetailRow
      let row = source
      if (getDetailRow) {
        row = getDetailRow(source, object)
        if (!row) return []
      } else if (typeof object.is_active === 'boolean' && object.is_active !== source.is_active) {
        row = { ...source, is_active: object.is_active }
      }
      return col.formatter.getDetailActions(this, {
        row,
        col,
        inDetail: true,
        cellValue: row[col.prop],
        tableData: list.dataTable?.dataTable?.data || [],
        reload: this.reloadTable
      })
    },
    onRouteDrawerResourceChange({ path }) {
      if (this.tableActive && path === this.ownerPath) this.reloadTable()
    },
    reloadTable() {
      if (this.reloadOrderQuery) {
        this.iTableConfig.url = setUrlParam(this.iTableConfig.url, 'order', this.reloadOrderQuery)
      }
      this.$refs.ListTable?.reloadTable()
    },
    toggleRowSelection(row, isSelected) {
      return this.$refs.ListTable?.toggleRowSelection(row, isSelected)
    },
    handleDetailDeleteSuccess(payload) {
      this.$emit('detail-delete-success', payload)
    },
    handleDrawerSubmitSuccess(payload) {
      this.reloadTable()
      this.$emit('resource-change', payload)
    }
  }
}
</script>
