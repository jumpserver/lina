<template>
  <div>
    <AssetTreeTable
      ref="AssetTreeTable"
      :header-actions="headerActions"
      :quick-summary="quickSummary"
      :table-config="tableConfig"
      :tree-setting="treeSetting"
      @active-tree-ready="$refs.AssetTreeTable.restoreTreeSelection($event)"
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
import SvgIcon from '@/components/Widgets/SvgIcon/index.vue'
import AssetTreeTable from '@/components/Apps/AssetTreeTable/index.vue'
import RiskHandleFormatter from './RiskHandlerFormatter/index.vue'
import BatchResolveDialog from '@/views/accounts/RiskDetect/RiskHandlerFormatter/BatchResolveDialog.vue'
import RiskScanDialog from './RiskScanDialog.vue'
import RepeatedAccountsDrawer from './RepeatedAccountsDrawer.vue'
import { DetailFormatter } from '@/components/Table/TableFormatters'
import { createAccountTreeSetting } from '@/views/accounts/Account/assetTreeDataSource'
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
      treeSetting: createAccountTreeSetting(this, {
        url: '/api/v1/accounts/account-risks/',
        settingsCacheKey: 'account-risk',
        notShowBuiltinTree: false,
        typeTreeShowAssets: false,
        countResource: 'account_risk',
        countIcon: 'nav-shield-alert',
        countTitle: this.$t('TreeMenu.AccountRiskCount'),
        countHelp: {
          direct: this.$t('TreeAccountRisksDirectHelp'),
          all: this.$t('TreeAccountRisksAllHelp'),
          asset: this.$t('TreeAmountTipAccountRisks')
        },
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
      }),
      quickSummary: [
        {
          title: this.$t('DateLastWeek'),
          help: this.$t('QuickFilterHelp.CreatedWithinDays', { days: 7 }),
          filter: {
            days: '7'
          }
        },
        {
          title: this.$t('DateLastMonth'),
          help: this.$t('QuickFilterHelp.CreatedWithinDays', { days: 30 }),
          filter: {
            days: '30'
          }
        },
        {
          title: this.$t('Pending'),
          help: this.$t('QuickFilterHelp.RiskPending'),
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
              const repeated = row.risk.value === 'repeated_password'
              const tag = (
                <el-tag size="small" type="danger" effect="plain">
                  {row.risk.label}
                  {repeated && <SvgIcon iconClass="tree-chevron" class="risk-chevron" />}
                </el-tag>
              )
              if (!repeated) return tag
              return (
                <button
                  v-button-tooltip={this.$t('PasswordPeers.ViewAccounts')}
                  class="repeated-risk-link"
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => {
                    vm.repeatedRisk = row
                  }}
                >
                  {tag}
                </button>
              )
            }
          },
          status: {
            label: vm.$t('Pending'),
            width: '120px',
            formatter: RiskHandleFormatter,
            align: 'right',
            headerAlign: 'left',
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
      const risk = query.risk || query.payload
      if (riskTypes.includes(risk)) filters.risk = risk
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
  }
}
</script>

<style scoped>
:deep(.repeated-risk-link) {
  padding: 2px 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  vertical-align: middle;
  background: transparent;
  cursor: pointer;
}
:deep(.repeated-risk-link .el-tag__content) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
:deep(.repeated-risk-link .risk-chevron) {
  font-size: 8px;
}
:deep(.repeated-risk-link:hover .el-tag) {
  background-color: var(--el-color-danger-light-9);
}
:deep(.repeated-risk-link:active .el-tag) {
  background-color: var(--el-color-danger-light-8);
}
:deep(.repeated-risk-link:focus-visible) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}
</style>
