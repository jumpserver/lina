import {
  ActionsFormatter,
  ArrayFormatter,
  ChoicesFormatter,
  DateFormatter,
  DetailFormatter,
  PlatformFormatter,
  ProtocolsFormatter
} from '@/components/Table/TableFormatters'
import HostInfoFormatter from '@/components/Table/TableFormatters/HostInfoFormatter.vue'
import AmountFormatter from '@/components/Table/TableFormatters/AmountFormatter.vue'
import { connectivityMeta } from '@/components/Apps/AccountListTable/const'
import { formatSecondaryAddresses } from '@/views/assets/secondaryAddresses'
import { runAssetTask } from '@/views/assets/Asset/runAssetTask'

export const assetQuickFilters = ({ $t: t }) => [
  {
    label: t('QuickFilter'),
    options: [
      {
        label: t('Enabled'),
        help: t('QuickFilterHelp.AssetEnabled'),
        filter: {
          is_active: 'true'
        }
      },
      {
        label: t('Disabled'),
        help: t('QuickFilterHelp.AssetDisabled'),
        filter: {
          is_active: 'false'
        }
      },
      {
        label: t('NotAccessedForThreeMonths'),
        help: t('QuickFilterHelp.AssetNotAccessed'),
        filter: {
          not_accessed_in_three_months: 'true'
        }
      },
      {
        label: t('NoValidPermission'),
        help: t('QuickFilterHelp.AssetNoPermission'),
        filter: {
          no_valid_permission: 'true'
        }
      }
    ]
  }
]

export function getDefaultConfig(vm) {
  const onAction = async (row, action) => {
    await vm.updateOrCloneAsset(row, action.toLowerCase())
  }
  const extraQuery = vm.$context.get('extraQuery') ?? {}
  const defaultHeaderActions = {
    onCreate: () => {
      vm.showPlatform = false
      setTimeout(() => {
        vm.showPlatform = true
      }, 100)
    },
    hasLabelSearch: true,
    searchConfig: {
      getUrlQuery: false
    },
    hasCreate: false,
    extraMoreActions: [
      {
        name: 'TestSelected',
        title: vm.$t('TestSelected'),
        type: 'primary',
        icon: 'action-test',
        can: ({ selectedRows }) =>
          vm.$hasPerm('assets.test_assetconnectivity') &&
          !vm.$store.getters.currentOrgIsRoot &&
          selectedRows.length > 0 &&
          selectedRows[0].auto_config?.ansible_enabled &&
          selectedRows[0].auto_config?.ping_enabled,
        callback: function ({ selectedRows }) {
          const ids = selectedRows.map((v) => {
            return v.id
          })
          return runAssetTask('/api/v1/assets/assets/tasks/', {
            action: 'test',
            assets: ids
          }).catch((err) => {
            vm.$message.error(vm.$tc('common.bulkVerifyErrorMsg' + ' ' + err))
          })
        }
      },
      {
        name: 'DeactiveSelected',
        title: vm.$t('DisableSelected'),
        type: 'primary',
        icon: 'action-disable',
        can: ({ selectedRows }) => {
          return selectedRows.length > 0 && vm.$hasPerm('assets.change_asset')
        },
        callback: function ({ selectedRows }) {
          const ids = selectedRows.map((v) => {
            return { pk: v.id, is_active: false }
          })
          vm.$axios
            .patch(`/api/v1/assets/assets/`, ids)
            .then((res) => {
              vm.$message.success(vm.$tc('UpdateSuccessMsg'))
              vm.$refs.ListTable.reloadTable()
            })
            .catch((err) => {
              vm.$message.error(vm.$tc('UpdateErrorMsg' + ' ' + err))
            })
        }
      },
      {
        name: 'ActiveSelected',
        title: vm.$t('ActivateSelected'),
        type: 'primary',
        icon: 'action-activate',
        can: ({ selectedRows }) => {
          return selectedRows.length > 0 && vm.$hasPerm('assets.change_asset')
        },
        callback: function ({ selectedRows }) {
          const ids = selectedRows.map((v) => {
            return { pk: v.id, is_active: true }
          })
          vm.$axios
            .patch(`/api/v1/assets/assets/`, ids)
            .then((res) => {
              vm.$message.success(vm.$tc('UpdateSuccessMsg'))
              vm.$refs.ListTable.reloadTable()
            })
            .catch((err) => {
              vm.$message.error(vm.$tc('UpdateErrorMsg' + ' ' + err))
            })
        }
      },
      {
        name: 'actionUpdateSelected',
        title: vm.$t('UpdateSelected'),
        icon: 'action-edit',
        can: ({ selectedRows }) => {
          return (
            selectedRows.length > 0 &&
            !vm.$store.getters.currentOrgIsRoot &&
            vm.$hasPerm('assets.change_asset')
          )
        },
        callback: ({ selectedRows }) => {
          vm.updateSelectedDialogSetting.selectedRows = selectedRows
          vm.updateSelectedDialogSetting.visible = true
        }
      }
    ]
  }

  const tableConfig = {
    url: '/api/v1/assets/hosts/',
    permissions: {
      app: 'assets',
      resource: 'asset'
    },
    extraQuery: {
      ...extraQuery,
      ...vm.extraQuery
    },
    columnsExclude: ['spec_info', 'auto_config', 'icon_url'],
    columnsShow: {
      min: ['name', 'address', 'actions'],
      // Connectivity sits next to the name so it stays visible on narrow screens.
      default: vm.defaultColumns || [
        'name',
        'connectivity',
        'address',
        'platform',
        'accounts_amount',
        'date_last_login',
        'actions'
      ]
    },
    columnsMeta: {
      type: { formatter: ChoicesFormatter, sortable: false },
      category: { formatter: ChoicesFormatter, sortable: false },
      name: {
        formatter: DetailFormatter,
        formatterArgs: {
          route: 'AssetDetail'
        },
        minWidth: '160px',
        sortable: true
      },
      platform: {
        width: '150px',
        sortable: true,
        formatter: PlatformFormatter
      },
      // Relative time ("2 months ago", exact time on hover) keeps the default columns within
      // a 1280px screen without horizontal scrolling.
      date_last_login: {
        label: vm.$t('LastLoginTime'),
        formatter: DateFormatter,
        formatterArgs: { relative: true },
        width: '140px'
      },
      protocols: {
        showFullContent: true,
        formatter: ProtocolsFormatter
      },
      nodes_display: {
        formatter: ArrayFormatter
      },
      address: {
        label: vm.$t('AssetPrimaryAddress'),
        minWidth: '200px',
        shrinkToFit: true,
        showOverflowTooltip: true
      },
      secondary_addresses: {
        minWidth: '200px',
        showOverflowTooltip: true,
        formatter: (row) => formatSecondaryAddresses(row.secondary_addresses, vm.$t)
      },
      gathered_info: {
        label: vm.$t('HardwareInfo'),
        formatter: HostInfoFormatter,
        formatterArgs: {
          info: vm?.optionInfo,
          can: vm.$hasPerm('assets.refresh_assethardwareinfo'),
          getRoute({ row }) {
            return {
              name: 'AssetMoreInformationEdit',
              params: { id: row.id }
            }
          }
        }
      },
      accounts_amount: {
        label: vm.$t('Accounts'),
        formatter: AmountFormatter,
        width: '80px',
        formatterArgs: {
          async: true,
          getItem(item) {
            return `${item.name}(${item.username})`
          },
          getRoute({ row }) {
            return {
              name: 'AssetDetail',
              params: {
                id: row.id
              },
              query: {
                tab: 'Account'
              }
            }
          }
        }
      },
      connectivity: { ...connectivityMeta, width: '110px' },
      actions: {
        formatter: ActionsFormatter,
        formatterArgs: {
          onUpdate: ({ row }) => onAction(row, 'Update'),
          onClone: ({ row }) => onAction(row, 'Clone'),
          performDelete: ({ row }) => {
            const id = row.id
            const url = `/api/v1/assets/assets/${id}/`
            return vm.$axios.delete(url)
          },
          extraActions: [
            {
              name: 'Test',
              title: vm.$t('Test'),
              can: ({ row }) =>
                vm.$hasPerm('assets.test_assetconnectivity') &&
                !vm.$store.getters.currentOrgIsRoot &&
                row?.auto_config?.ansible_enabled &&
                row?.auto_config?.ping_enabled,
              callback: ({ row }) => {
                if (row.platform.name === 'Gateway') {
                  vm.gatewayVisible = true
                  const port = row.protocols.find((item) => item.name === 'ssh').port
                  if (!port) {
                    return vm.$message.error(vm.$tc('BadRequestErrorMsg'))
                  } else {
                    vm.gatewayPort = port
                    vm.gatewayCell = row.id
                  }
                } else {
                  return runAssetTask(`/api/v1/assets/assets/${row.id}/tasks/`, { action: 'test' })
                }
              }
            },
            {
              name: 'AddAccount',
              title: vm.$t('AddAccount'),
              icon: 'nav-key-plus',
              has: ({ row }) =>
                !vm.$store.getters.currentOrgIsRoot && vm.$hasPerm('accounts.add_account'),
              callback: ({ row }) => {
                vm.asset = row
                vm.showAddDialog = true
              }
            },
            {
              name: 'DiscoverAccounts',
              title: vm.$t('AccountDiscover'),
              icon: 'nav-key-search',
              has: ({ row }) =>
                !vm.$store.getters.currentOrgIsRoot &&
                vm.$hasPerm('accounts.add_gatheraccountsexecution'),
              callback: ({ row }) => {
                vm.discoveryDialog.asset = row.id
                setTimeout(() => {
                  vm.discoveryDialog.visible = true
                }, 200)
              }
            },
            ...vm.addExtraMoreColActions
          ]
        }
      }
    }
  }
  return {
    tableConfig,
    defaultHeaderActions
  }
}
