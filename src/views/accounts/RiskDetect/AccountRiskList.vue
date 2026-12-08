<template>
  <div>
    <AssetTreeTable
      ref="AssetTreeTable"
      :header-actions="headerActions"
      :quick-summary="quickSummary"
      :table-config="tableConfig"
      :tree-setting="treeSetting"
    />
    <RepeatedAccountsDrawer
      v-if="repeatedRisk"
      :key="repeatedRisk.id"
      :risk="repeatedRisk"
      @close="repeatedRisk = null"
    />
    <BatchResolveDialog
      v-bind="batchResolveDialog"
      v-if="batchResolveDialog.visible"
      v-model:visible="batchResolveDialog.visible"
    />
    <RiskScanDialog
      v-if="detectDialog.visible"
      v-model:visible="detectDialog.visible"
      :asset="detectDialog.asset"
    />
  </div>
</template>

<script lang="jsx">
import { ArrowRight } from '@element-plus/icons-vue'
import AssetTreeTable from '@/components/Apps/AssetTreeTable/index.vue'
import RiskHandleFormatter from './RiskHandlerFormatter/index.vue'
import BatchResolveDialog from '@/views/accounts/RiskDetect/RiskHandlerFormatter/BatchResolveDialog.vue'
import RiskScanDialog from './RiskScanDialog.vue'
import RepeatedAccountsDrawer from './RepeatedAccountsDrawer.vue'
import { DetailFormatter } from '@/components/Table/TableFormatters'
import { createNodeAssetTreeDataSource } from '@/components/Tree/NodeAssetTree/dataSource'
export default {
  components: {
    RepeatedAccountsDrawer,
    RiskScanDialog,
    BatchResolveDialog,
    AssetTreeTable
  },
  data() {
    const vm = this
    return {
      gatherAccounts: [],
      scanVisible: false,
      repeatedRisk: null,
      detectDialog: {
        visible: false,
        asset: ''
      },
      treeSetting: {
        treeComponent: 'NodeAssetTree',
        treeTitle: this.$t('AssetTree'),
        assetIconMode: 'platform',
        countResource: 'none',
        showMetrics: false,
        showPermissionScope: false,
        showDefaultMenu: false,
        childrenPagination: true,
        dataSource: createNodeAssetTreeDataSource(this.$axios),
        settingsCacheKey: 'account-risk',
        readOnly: false,
        edit: { drag: { isMove: false } },
        showMenu: (node) => {
          return node?.meta?.type === 'asset'
        },
        showRefresh: true,
        showSearch: true,
        showAssets: true,
        notShowBuiltinTree: true,
        selectSyncToRoute: false,
        url: '/api/v1/accounts/account-risks/',
        nodeUrl: '/api/v1/assets/nodes/',
        menu: [
          {
            id: 'check',
            name: this.$t('RiskDetection'),
            icon: 'scan',
            callback: (node) => {
              vm.detectDialog.asset = node.meta.data.resource_id
              setTimeout(() => {
                vm.detectDialog.visible = true
              }, 100)
            }
          }
        ]
      },
      quickSummary: [
        {
          title: this.$t('DateLastWeek'),
          filter: {
            days: '7'
          }
        },
        {
          title: this.$t('DateLastMonth'),
          filter: {
            days: '30'
          }
        },
        {
          title: this.$t('Pending'),
          filter: {
            status: '0'
          }
        }
      ],
      batchResolveDialog: {
        visible: false,
        risks: []
      },
      tableConfig: {
        url: '/api/v1/accounts/account-risks/',
        extraQuery: {},
        columns: ['asset', 'username', 'risk', 'status', 'date_created'],
        columnsMeta: {
          asset: {
            formatter: DetailFormatter,
            formatterArgs: {
              can: vm.$hasPerm('assets.view_asset'),
              getTitle: ({ row }) => row.asset.name,
              getDrawerTitle: ({ row }) => row.asset.name,
              getRoute({ row }) {
                return {
                  name: 'AssetDetail',
                  params: {
                    id: row.asset.id
                  }
                }
              },
              drawer: true
            }
          },
          username: {
            label: this.$t('Account'),
            width: '120px'
          },
          risk: {
            formatter: (row) => {
              if (row.risk.value === 'repeated_password') {
                return (
                  <el-button
                    class="repeated-risk-link"
                    type="danger"
                    size="small"
                    plain
                    aria-haspopup="dialog"
                    onClick={() => {
                      vm.repeatedRisk = row
                    }}
                  >
                    {row.risk.label}
                    <el-icon aria-hidden="true">
                      <ArrowRight />
                    </el-icon>
                  </el-button>
                )
              }
              return (
                <el-tag size="small" type="danger" effect="plain">
                  {row.risk.label}
                </el-tag>
              )
            }
          },
          status: {
            label: vm.$t('Pending'),
            width: '120px',
            formatter: RiskHandleFormatter,
            el: {
              'show-overflow-tooltip': false
            }
          },
          actions: {
            has: false
          }
        }
      },
      headerActions: {
        hasCreate: false,
        hasImport: false,
        extraMoreActions: [
          {
            name: 'resolveSelected',
            title: this.$t('ResolveSelected'),
            icon: 'el-icon-check',
            callback: function ({ selectedRows }) {
              vm.batchResolveDialog.risks = selectedRows
              vm.batchResolveDialog.visible = true
            },
            can: function ({ selectedRows }) {
              return selectedRows.length > 0 && vm.$hasPerm('accounts.change_accountrisk')
            }
          }
        ]
      }
    }
  },
  computed: {
    routeRiskFilters() {
      const { path, query } = this.$route
      if (path.replace(/\/+$/, '') !== '/pam/security/check') return {}
      if (query.tab && query.tab !== 'AccountRisks') return {}
      const filters = {}
      if (
        typeof query.id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.id)
      ) {
        filters.id = query.id
      }
      const riskTypes = [
        'long_time_no_login',
        'new_found',
        'account_deleted',
        'groups_changed',
        'sudoers_changed',
        'authorized_keys_changed',
        'password_expired',
        'long_time_password',
        'weak_password',
        'leaked_password',
        'repeated_password'
      ]
      if (riskTypes.includes(query.risk)) filters.risk = query.risk
      if (['0', '1', '2'].includes(query.status)) filters.status = query.status
      return filters
    }
  },
  watch: {
    routeRiskFilters: {
      immediate: true,
      handler(filters) {
        for (const key of ['id', 'risk', 'status']) {
          if (filters[key]) this.tableConfig.extraQuery[key] = filters[key]
          else delete this.tableConfig.extraQuery[key]
        }
      }
    }
  },
  mounted() {
    this.checkPayload()
  },
  methods: {
    checkPayload() {
      const payload = this.$route.query.payload
      if (!payload) return
      const queryParams = `&risk=${payload}`
      if (queryParams) {
        this.tableConfig.url += queryParams
      }
    }
  }
}
</script>

<style scoped>
:deep(.repeated-risk-link) {
  height: 24px;
  padding-inline: 8px;
}
:deep(.repeated-risk-link .el-icon) {
  margin-inline-start: 4px;
}
</style>
