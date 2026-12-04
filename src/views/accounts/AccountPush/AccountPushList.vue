<template>
  <GenericListTable
    ref="listTable"
    :create-drawer="createDrawer"
    :detail-drawer="detailDrawer"
    :header-actions="headerActions"
    :table-config="tableConfig"
  />
</template>

<script lang="jsx">
import { ActionsFormatter, DetailFormatter } from '@/components/Table/TableFormatters'
import AmountFormatter from '@/components/Table/TableFormatters/AmountFormatter.vue'
import { openTaskPage } from '@/utils/jms/index'
import { GenericListTable } from '@/layout/components'
import { accountMatchLabel } from '@/views/accounts/AccountChangeSecret/accountMatch'

export default {
  name: 'AccountPushList',
  components: {
    GenericListTable
  },
  data() {
    const vm = this
    return {
      createDrawer: () => import('@/views/accounts/AccountPush/AccountPushCreateUpdate.vue'),
      detailDrawer: () => import('@/views/accounts/AccountPush/Detail/index.vue'),
      tableConfig: {
        url: '/api/v1/accounts/push-account-automations/',
        columns: [
          'name',
          'accounts',
          'assets_amount',
          'nodes_amount',
          'secret_strategy',
          'is_periodic',
          'periodic_display',
          'executed_amount',
          'is_active',
          'actions'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'accounts',
            'assets_amount',
            'nodes_amount',
            'periodic_display',
            'executed_amount',
            'is_active',
            'actions'
          ]
        },
        columnsMeta: {
          name: {
            formatter: DetailFormatter,
            formatterArgs: {
              route: 'AccountPushDetail'
            }
          },
          accounts: {
            formatter: function (row) {
              const names = row.accounts.join(', ')
              const mode = row.account_match_mode?.value || row.account_match_mode || 'exact'
              return mode === 'exact' ? names : `${accountMatchLabel(mode)} · ${names}`
            }
          },
          secret_strategy: {
            formatter: function (row) {
              return <span> {row.secret_strategy.label} </span>
            }
          },
          assets_amount: {
            label: vm.$t('AssetsOfNumber'),
            formatter: AmountFormatter,
            formatterArgs: {
              async: true,
              drawer: false,
              preventClick: true
            }
          },
          nodes_amount: {
            label: vm.$t('NodeOfNumber'),
            formatter: AmountFormatter,
            formatterArgs: {
              async: true,
              drawer: false,
              preventClick: true
            }
          },
          password_strategy_display: {
            label: vm.$t('PasswordStrategy'),
            showOverflowTooltip: true
          },
          executed_amount: {
            formatter: (row) => {
              const can = vm.$hasPerm('accounts.view_pushaccountexecution')
              return (
                <el-link onClick={() => this.handleExecAmount(row)} disabled={!can}>
                  {row.executed_amount}
                </el-link>
              )
            }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              updateRoute: 'AccountPushUpdate',
              cloneRoute: 'AccountPushCreate',
              extraActions: [
                {
                  title: vm.$t('Execute'),
                  name: 'execute',
                  order: 1,
                  type: 'primary',
                  can: ({ row }) => {
                    return row.is_active && vm.$hasPerm('accounts.add_pushaccountexecution')
                  },
                  callback: function ({ row }) {
                    this.$axios
                      .post(`/api/v1/accounts/push-account-executions/`, {
                        automation: row.id,
                        type: row.type.value
                      })
                      .then((res) => {
                        openTaskPage(res['task'])
                      })
                  }.bind(this)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        createRoute: 'AccountPushCreate',
        extraMoreActions: [
          {
            name: 'BatchDisable',
            title: this.$t('DisableSelected'),
            icon: 'fa-solid fa-ban',
            can: ({ selectedRows }) =>
              selectedRows.length > 0 && this.$hasPerm('accounts.change_pushaccountautomation'),
            callback: ({ selectedRows, reloadTable }) =>
              this.bulkDisableCallback(selectedRows, reloadTable)
          },
          {
            name: 'BatchActivate',
            title: this.$t('ActivateSelected'),
            icon: 'fa-circle-check',
            can: ({ selectedRows }) =>
              selectedRows.length > 0 && this.$hasPerm('accounts.change_pushaccountautomation'),
            callback: ({ selectedRows, reloadTable }) =>
              this.bulkActivateCallback(selectedRows, reloadTable)
          }
        ]
      }
    }
  },
  methods: {
    handleExecAmount(row) {
      this.$router.push({
        name: 'AccountPushList',
        query: {
          tab: 'AccountPushExecutionList',
          automation_id: row.id
        }
      })
    },
    bulkDisableCallback(selectedRows, reloadTable) {
      const url = '/api/v1/accounts/push-account-automations/'
      const data = selectedRows.map((row) => {
        return {
          id: row.id,
          is_active: false
        }
      })
      if (data.length === 0) return
      this.$axios
        .patch(url, data)
        .then(() => {
          reloadTable()
          this.$message.success(this.$t('DisableSuccessMsg'))
        })
        .catch((error) => {
          this.$message.error(this.$t('UpdateErrorMsg') + ' ' + error)
        })
    },
    bulkActivateCallback(selectedRows, reloadTable) {
      const url = '/api/v1/accounts/push-account-automations/'
      const data = selectedRows.map((row) => {
        return {
          id: row.id,
          is_active: true
        }
      })
      if (data.length === 0) return
      this.$axios
        .patch(url, data)
        .then(() => {
          reloadTable()
          this.$message.success(this.$t('DisableSuccessMsg'))
        })
        .catch((error) => {
          this.$message.error(this.$t('UpdateErrorMsg') + ' ' + error)
        })
    }
  }
}
</script>
