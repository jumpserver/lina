import i18n from '@/i18n/i18n'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'
import DiscoverConfirmFormatter, {
  statusMap
} from '@/components/Table/TableFormatters/DiscoverConfirmFormatter.vue'

export const needsDiscoveryConfirmation = (action) =>
  ['delete', 'delete_remote', 'change_password_add'].includes(action)

// A string disables the action and supplies its tooltip. Keep the positions stable across rows.
function canDiscover(vm, row, action) {
  if (vm.pendingActions.has(row.id)) return i18n.t('Processing')
  // Password and MFA prompts are shared by the page. Only one may run at a time.
  if (vm.confirmingAction && needsDiscoveryConfirmation(action)) {
    return i18n.t('Processing')
  }
  if (action === 'delete') {
    return vm.$hasPerm('accounts.delete_gatheredaccount') || i18n.t('NoPermission')
  }
  if (!row.asset?.id) return i18n.t('ObjectNotFoundOrDeletedMsg')
  if (!vm.$store.getters.hasValidLicense) return i18n.t('DiscoveryActions.LicenseRequired')
  if (!vm.$hasPerm('accounts.change_accountrisk')) return i18n.t('NoPermission')
  const status = String(row.status?.value ?? row.status)
  if (status !== statusMap.pending) return i18n.t('DiscoveryActions.PendingOnly')
  if (action === 'ignore') return true
  if (vm.$store.getters.currentOrgIsRoot) return i18n.t('NoPermissionInGlobal')
  if (!row.remote_present) return i18n.t('DiscoveryActions.RemoteMissing')
  if (action === 'delete_remote') {
    return vm.$hasPerm('accounts.remove_account') || i18n.t('NoPermission')
  }
  if (row.present) return i18n.t('DiscoveryActions.AlreadyManaged')
  if (!vm.$hasPerm('accounts.add_account')) return i18n.t('NoPermission')
  if (action === 'change_password_add' && !vm.$hasPerm('accounts.push_account')) {
    return i18n.t('NoPermission')
  }
  return true
}

function discoveryActions(vm) {
  return [
    {
      name: 'add_account',
      title: i18n.t('AddAccount'),
      icon: 'nav-key-plus',
      fixedPrimary: true
    },
    {
      name: 'change_password_add',
      title: i18n.t('AddAccountAfterChangingPassword'),
      icon: 'nav-key-reset'
    },
    {
      name: 'ignore',
      title: i18n.t('Ignore'),
      neutral: true
    },
    {
      name: 'delete_remote',
      title: i18n.t('DeleteRemoteAccount'),
      icon: 'action-remove'
    }
  ].map((action, index) => ({
    ...action,
    order: index + 1,
    can: ({ row }) => canDiscover(vm, row, action.name),
    callback: ({ row }) => vm.handleDiscovery(row, action.name)
  }))
}

export const gatherAccountTableConfig = (vm, url) => {
  if (!url) {
    url = '/api/v1/accounts/gathered-accounts/'
  }
  return {
    url: url,
    hasTree: true,
    columns: [
      'asset',
      'username',
      'date_last_login',
      'address_last_login',
      'present',
      'remote_present',
      'status',
      'date_updated'
    ],
    columnsShow: {
      default: ['username', 'asset', 'address_last_login', 'date_last_login', 'status']
    },
    columnsMeta: {
      asset: {
        formatter: DetailFormatter,
        formatterArgs: {
          drawer: true,
          can: vm.$hasPerm('assets.view_asset'),
          getTitle: ({ row }) => row.asset.name,
          getDrawerTitle: ({ row }) => row.asset.name,
          getRoute({ row }) {
            return {
              name: 'AssetDetail',
              params: { id: row.asset.id }
            }
          }
        }
      },
      username: {
        label: vm.$t('Account'),
        formatter: DetailFormatter,
        formatterArgs: {
          can: true,
          getRoute({ row }) {
            return {
              name: 'DiscoverAccountDetail',
              params: { id: row.id }
            }
          },
          drawer: true
        }
      },
      present: {
        width: '110px'
      },
      remote_present: {
        width: '120px'
      },
      date_updated: {
        formatter: function (row, col, cell) {
          return toSafeLocalDateStr(row.date_updated)
        }
      },
      date_last_login: {
        formatter: DateFormatter,
        formatterArgs: { relative: true },
        width: '140px'
      },
      address_last_login: {
        width: '150px'
      },
      status: {
        formatter: DiscoverConfirmFormatter,
        align: 'left',
        minWidth: '120px'
      },
      actions: {
        formatter: ActionsFormatter,
        formatterArgs: {
          hasClone: false,
          hasUpdate: false,
          getPendingAction: (row) => vm.pendingActions.get(row.id),
          extraActions: discoveryActions(vm),
          canDelete: ({ row }) => canDiscover(vm, row, 'delete'),
          deleteTitle: vm.$t('DeleteGatherAccountTitle'),
          moreActionsTitle: vm.$t('More'),
          onDelete: ({ row }) => vm.handleDiscovery(row, 'delete')
        }
      }
    }
  }
}

export const gatherAccountHeaderActions = (vm) => {
  return {
    hasCreate: false,
    hasImport: false,
    hasExport: true,
    searchConfig: { excludeFields: ['status'] },
    extraMoreActions: [
      {
        name: 'SyncSelected',
        title: vm.$t('SyncSelected'),
        type: 'primary',
        icon: 'fa-solid fa-check',
        can: ({ selectedRows }) => {
          return (
            selectedRows.length > 0 &&
            vm.$hasPerm('accounts.add_account') &&
            !vm.$store.getters.currentOrgIsRoot
          )
        },
        callback: function ({ selectedRows }) {
          const ids = selectedRows.map((v) => {
            return v.id
          })
          vm.$axios
            .put(`/api/v1/accounts/gathered-accounts/status/`, {
              ids: ids,
              status: statusMap.confirmed
            })
            .then(() => {
              vm.$message.success(vm.$tc('SyncSuccessMsg'))
            })
            .catch((err) => {
              vm.$message.error(vm.$tc('SyncErrorMsg' + ' ' + err))
            })
        }
      },
      {
        name: 'SyncDeleteSelected',
        title: vm.$t('SyncDeleteSelected'),
        type: 'primary',
        icon: 'fa-solid fa-right-left',
        can: ({ selectedRows }) => {
          return (
            selectedRows.length > 0 &&
            vm.$hasPerm('accounts.remove_account') &&
            !vm.$store.getters.currentOrgIsRoot
          )
        },
        callback: function ({ selectedRows }) {
          vm.gatherAccounts = selectedRows
          vm.showDeleteAccountDialog = false
          setTimeout(() => {
            vm.showDeleteAccountDialog = true
          })
        }
      }
    ]
  }
}
