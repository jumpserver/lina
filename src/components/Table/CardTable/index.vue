<template>
  <div class="el-card-table">
    <TableAction
      v-bind="headerActions"
      :key="pageSearch.key"
      ref="tableAction"
      :page-search="pageSearch"
      :local-data="!!tableConfig.totalData"
      :reload-table="reloadTable"
      :search-table="search"
      :get-table-metadata="tableConfig.totalData ? getLocalMetadata : null"
      :table-url="tableUrl"
      @fields-change="searchFields = new Set($event.map((field) => field.value))"
      @done="finishInitialSearch"
    />
    <div v-loading="loading" class="compact-loading" :aria-busy="loading">
      <el-row :class="{ 'is-empty': totalData.length === 0 }" class="the-row">
        <IBox v-if="totalData.length === 0" class="empty-box">
          <el-empty
            :description="$t('NoData')"
            :image-size="200"
            class="no-data"
            style="padding: 20px"
          />
        </IBox>
        <div class="card-container">
          <el-card
            v-for="(d, index) in totalData"
            :key="index"
            :class="{ 'is-disabled': isDisabled(d) }"
            class="the-card"
            shadow="hover"
          >
            <keep-alive>
              <slot :index="index" :item="d" :on-view="onView">
                <Panel :d="d" @click="onView(d)" />
              </slot>
            </keep-alive>
          </el-card>
        </div>
      </el-row>
    </div>
    <Pagination
      v-bind="$data"
      v-show="pagination && total > paginationSize"
      ref="pagination"
      class="pagination"
      @current-size-change="handleCurrentChange"
      @size-change="handleSizeChange"
    />
    <Drawer
      v-if="detailDrawer"
      v-model:visible="detailDrawerVisible"
      :component="detailDrawer"
      :component-key="detailContext?.id"
      :component-props="{ drawerContext: detailContext }"
      :title="detailTitle"
      @closed="handleDetailDrawerClosed"
    />
  </div>
</template>

<script>
import { filterStaticRows } from '../TagSearch/expression'
import { usePageSearch } from '../usePageSearch'
import { mapGetters } from 'vuex'
import Pagination from '@/components/Table/Pagination'
import TableAction from '@/components/Table/ListTable/TableAction'
import IBox from '@/components/Common/IBox/index.vue'
import Panel from './Panel'
import Drawer from '@/components/Drawer/index.vue'
import { eventBus } from '@/utils/vue/eventbus'

const defaultFirstPage = 1

export default {
  name: 'CardTable',
  components: {
    Drawer,
    IBox,
    Panel,
    TableAction,
    Pagination
  },
  props: {
    // 定义 table 的配置
    columns: {
      type: Number,
      default: 3
    },
    tableConfig: {
      type: Object,
      default: () => ({})
    },
    headerActions: {
      type: Object,
      default: () => ({})
    },
    pagination: {
      type: Boolean,
      default: true
    },
    subComponent: {
      type: Object,
      default: () => null
    },
    subComponentProps: {
      type: Object,
      default: () => ({})
    },
    detailDrawer: {
      type: [String, Function],
      default: ''
    }
  },
  setup(props) {
    return { pageSearch: usePageSearch(() => props.tableConfig.url, props.tableConfig.name) }
  },
  data() {
    return {
      waitingForSearch: !!this.pageSearch?.initial,
      requestId: 0,
      total: 0,
      totalData: [],
      searchFields: new Set(),
      page: defaultFirstPage,
      extraQuery: {},
      paginationSize: 12,
      paginationLayout: 'total, sizes, prev, pager, next',
      paginationSizes: [12, 24, 36],
      loading: true,
      axiosConfig: {
        raw: 1,
        params: {
          display: 1,
          draw: 1
        }
      },
      detailDrawerVisible: false,
      detailTitle: '',
      detailContext: null,
      tableActive: true,
      skipNextActivate: true
    }
  },
  computed: {
    ...mapGetters(['hasValidLicense']),
    tableUrl() {
      return this.tableConfig.url || ''
    }
  },
  watch: {
    'pageSearch.key'() {
      this.page = defaultFirstPage
      this.extraQuery = {}
      this.waitingForSearch = !!this.pageSearch.initial
      if (!this.waitingForSearch) this.loadInitialRows()
    },
    detailDrawerVisible(visible) {
      // Keep the detail key and context stable through the closing transition.
      if (!visible) this.$store.dispatch('common/leaveDrawer', this.drawerToken)
    }
  },
  created() {
    this.drawerToken = Symbol('card-drawer')
  },
  beforeUnmount() {
    this.clearDetailDrawer()
    eventBus.off('drawer-resource-change', this.onRouteDrawerResourceChange)
  },
  deactivated() {
    this.tableActive = false
    this.detailDrawerVisible = false
  },
  mounted() {
    this.ownerPath = this.$route.path
    eventBus.on('drawer-resource-change', this.onRouteDrawerResourceChange)
    if (!this.waitingForSearch) this.loadInitialRows()
  },
  activated() {
    this.tableActive = true
    // First keep-alive insert also fires activated after mounted; skip that one.
    if (this.skipNextActivate) {
      this.skipNextActivate = false
      return
    }
    if (!this.$refs.tableAction?.applyingSearchPreset) this.reloadTable()
  },
  methods: {
    finishInitialSearch() {
      if (!this.waitingForSearch) return
      this.waitingForSearch = false
      this.loadInitialRows()
    },
    async loadInitialRows() {
      try {
        await this.getList()
      } finally {
        this.loading = false
      }
    },
    handleDetailDrawerClosed() {
      if (!this.detailDrawerVisible) this.clearDetailDrawer()
    },
    clearDetailDrawer() {
      this.detailContext = null
      this.$store.dispatch('common/leaveDrawer', this.drawerToken)
    },
    onRouteDrawerResourceChange({ path }) {
      if (this.tableActive && path === this.ownerPath) this.reloadTable()
    },
    isDisabled(item) {
      return item.edition?.value === 'enterprise' && !this.hasValidLicense
    },
    getIcon(status) {
      let iconClass = 'fa-check-circle'
      if (status === false) {
        iconClass = 'fa-times-circle'
      }
      return `<i class="fa ${iconClass}" />`
    },
    getLocalMetadata() {
      const filters = {
        display_name: { label: this.$t('Name'), type: 'string' },
        comment: { label: this.$t('Description'), type: 'string' }
      }
      return { filters, search: { fields: Object.values(filters) } }
    },
    getPageQuery(currentPage, pageSize) {
      // TagSearch emits immediately during setup, before Pagination is mounted.
      if (this.$refs.pagination) {
        return this.$refs.pagination.getPageQuery(currentPage, pageSize)
      }
      return {
        limit: pageSize,
        offset: (currentPage - 1) * pageSize
      }
    },
    async getList() {
      const id = ++this.requestId
      if (this.tableConfig.totalData) {
        this.totalData = filterStaticRows(
          this.tableConfig.totalData,
          this.extraQuery,
          this.searchFields,
          ['display_name', 'comment']
        )
        this.total = this.totalData.length
        return
      }
      if (!this.tableUrl) {
        return
      }
      const pageQuery = this.getPageQuery(this.page, this.paginationSize)
      const query = { ...this.extraQuery, ...pageQuery, ...this.tableConfig.extraQuery }
      const queryString = new URLSearchParams()
      for (const [key, value] of Object.entries(query)) {
        const values =
          Array.isArray(value) && (this.searchFields.has(key) || key.includes('__'))
            ? value
            : [value]
        for (const item of values) {
          if (item != null && item !== '') queryString.append(key, item)
        }
      }
      const connector = this.tableUrl.indexOf('?') === -1 ? '?' : '&'
      const url = `${this.tableUrl}${connector}${queryString}`

      try {
        const { data } = await this.$axios.get(url, this.axiosConfig)
        if (this.requestId !== id) return
        this.total = data?.count || 0
        this.totalData = data?.results || []
        this.$refs.tableAction?.finishSearch()
      } catch (error) {
        if (this.requestId === id) this.$refs.tableAction?.finishSearch(error)
        throw error
      }
    },
    reloadTable() {
      this.getList()
    },
    search(attrs) {
      this.extraQuery = attrs
      this.page = defaultFirstPage
      if (!this.waitingForSearch) this.getList()
    },
    handleSizeChange(val) {
      this.page = defaultFirstPage
      this.paginationSize = val
      this.getList()
    },
    handleCurrentChange(val) {
      this.page = val
      this.getList()
    },
    defaultPerformView(obj) {
      const defaultRoute = this.$route.name.replace('List', 'Detail')
      const route = this.headerActions.detailRoute || defaultRoute
      // 不要用 replace 打开详情：那会把列表从历史记录里替换掉，返回键就到不了列表
      let detailRoute = {}
      if (typeof route === 'string') {
        detailRoute.name = route
        detailRoute.params = { id: obj.id }
      } else {
        detailRoute = route
      }
      this.$router.push(detailRoute)
    },
    defaultPerformDelete(obj) {
      return this.$axios.delete(`${this.tableConfig.url}${obj.id}/`)
    },
    async onView(obj) {
      if (this.isDisabled(obj)) {
        return
      }
      if (this.detailDrawer) {
        this.detailContext = { isDrawer: true, action: 'detail', row: obj, col: {}, id: obj.id }
        await this.$store.dispatch('common/setDrawerActionMeta', {
          ...this.detailContext,
          __drawerToken: this.drawerToken
        })
        this.detailTitle = `${this.$t('Detail')}: ${obj.name}`
        this.detailDrawerVisible = true
      } else {
        const viewFunc = this.tableConfig.onView || this.defaultPerformView
        await viewFunc(obj)
      }
    },
    onDelete(obj) {
      const msg = `${this.$t('DeleteWarningMsg')} "${obj.name}" ?`
      this.$confirm(msg, this.$tc('Info'), {
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
        beforeClose: async (action, instance, done) => {
          if (action !== 'confirm') return done()
          const deleteFunc = this.tableConfig.onDelete || this.defaultPerformDelete
          await deleteFunc(obj)
          done()
          this.reloadTable()
          this.$message.success(this.$tc('DeleteSuccessMsg'))
        }
      }).catch(() => {
        /* 取消*/
      })
    }
  }
}
</script>
<style lang="scss" scoped>
.the-row .empty-box {
  display: block;
  // max-width controls the row; the empty card still needs an explicit flex size to fill it.
  flex: 0 0 100%;
  width: 100%;
  box-sizing: border-box;

  :deep(.el-empty) {
    margin: 0 auto;
  }

  :deep(.el-card__body) {
    display: flex;
    align-items: center;
    justify-content: center;
  }
}

.the-row {
  margin-top: 15px;
  max-width: 1600px;
  text-align: center;

  // 空状态时不受卡片网格 1600px 上限约束,让 empty 卡片撑满整行宽度
  &.is-empty {
    max-width: none;
  }

  .card-container {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
    gap: 20px;

    .el-card .el-card__body div {
      height: inherit;
    }

    .the-card {
      position: relative;
      height: 180px;
      padding: 20px;

      :deep(.el-card__body) {
        height: 100%;
        width: 100%;
        padding: 0;
      }

      &.is-disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }

      &:hover {
        .closeIcon {
          visibility: visible;
        }
      }

      .closeIcon {
        float: right;
        display: block;
        visibility: hidden;

        i {
          font-size: 20px;
          cursor: pointer;
        }
      }
    }
  }
}

.pagination {
  padding-top: 10px;
  border-top: 1px solid #e7eaec;
}

// .el-col {
//   min-width: 330px; 设置完后，remote app 列表会有问题
// }

.no-data {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  height: 65vh;
  width: 100%;
}
</style>
