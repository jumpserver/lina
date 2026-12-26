import { ChoicesFormatter } from '@/components/Table/TableFormatters'
import { openTaskPage } from '@/utils/jms/index'

export const connectivityMeta = {
  formatter: ChoicesFormatter,
  formatterArgs: {
    faChoices: {
      '-': '',
      ok: 'fa-check-circle',
      err: 'fa-times-circle',
      auth_err: 'fa-times-circle',
      rdp_err: 'fa-times-circle',
      password_err: 'fa-times-circle',
      openssh_key_err: 'fa-times-circle',
      ntlm_err: 'fa-times-circle',
      create_temp_err: 'fa-times-circle'
    },
    classChoices: {
      ok: 'text-primary',
      err: 'text-danger',
      auth_err: 'text-danger',
      rdp_err: 'text-danger',
      password_err: 'text-danger',
      openssh_key_err: 'text-danger',
      ntlm_err: 'text-danger',
      create_temp_err: 'text-danger'
    },
    getText({ cellValue }) {
      if (cellValue?.value === '-' || cellValue?.value === 'unknown') {
        return '-'
      } else {
        return cellValue?.label
      }
    }
  },
  width: '130px'
}

export function isDirectoryServiceAccount(account, vm) {
  return vm.asset && vm.asset.id !== account.asset.id
}

export const accountOtherActions = (vm) => {
  return [
    {
      name: 'View',
      title: vm.$t('View'),
      can: ({ row }) =>
        vm.$hasPerm('accounts.view_accountsecret') && row.secret_type.value !== 'ssh_certificate',
      type: 'primary',
      order: 1,
      callback: ({ row }) => {
        // debugger
        vm.secretUrl = `/api/v1/accounts/account-secrets/${row.id}/`
        vm.account = row
        vm.showViewSecretDialog = false
        setTimeout(() => {
          vm.showViewSecretDialog = true
        })
      }
    },
    {
      name: 'Update',
      title: vm.$t('Edit'),
      can: ({ row }) => {
        return (
          vm.$hasPerm('accounts.change_account') &&
          !vm.$store.getters.currentOrgIsRoot &&
          !isDirectoryServiceAccount(row, vm)
        )
      },
      callback: ({ row }) => {
        vm.isUpdateAccount = true
        const data = {
          ...vm.asset,
          ...row.asset
        }
        vm.iAsset = data
        vm.account = row
        vm.addTemplate = false
        vm.showAddDialog = false
        setTimeout(() => {
          vm.showAddDialog = true
        })
      }
    },
    {
      name: 'UpdateSecret',
      title: vm.$t('EditSecret'),
      icon: 'nav-key',
      can: ({ row }) => {
        return (
          vm.$hasPerm('accounts.change_account') &&
          row.secret_type.value !== 'ssh_certificate' &&
          !vm.$store.getters.currentOrgIsRoot &&
          !isDirectoryServiceAccount(row, vm)
        )
      },
      callback: ({ row }) => {
        const data = {
          ...vm.asset,
          ...row.asset
        }
        vm.account = row
        vm.iAsset = data
        vm.showUpdateSecretDialog = false
        vm.accountCreateUpdateTitle = vm.$t('UpdateAccount')
        setTimeout(() => {
          vm.showUpdateSecretDialog = true
        })
      }
    },
    {
      name: 'Clone',
      title: vm.$t('Duplicate'),
      has: () => {
        return !vm.asset
      },
      can: ({ row }) => {
        return (
          vm.$hasPerm('accounts.add_account') &&
          !vm.$store.getters.currentOrgIsRoot &&
          !isDirectoryServiceAccount(row, vm)
        )
      },
      callback: ({ row }) => {
        vm.account = {
          name: `${row.name} - ${vm.$t('Duplicate').toLowerCase()}`,
          username: `${row.username} - ${vm.$t('Duplicate').toLowerCase()}`,
          payload: 'pam_account_clone'
        }
        vm.iAsset = vm.asset

        vm.showAddDialog = false
        setTimeout(() => {
          vm.showAddDialog = true
        })
      }
    },
    {
      name: 'Test',
      title: vm.$t('VerifySecret'),
      divided: true,
      can: ({ row }) =>
        !vm.$store.getters.currentOrgIsRoot &&
        vm.$hasPerm('accounts.verify_account') &&
        row.secret_type.value !== 'ssh_certificate' &&
        row.asset['auto_config'].ansible_enabled &&
        row.asset['auto_config'].ping_enabled,
      callback: ({ row }) => {
        vm.$axios
          .post(`/api/v1/accounts/accounts/tasks/`, { action: 'verify', accounts: [row.id] })
          .then((res) => {
            openTaskPage(res['task'])
          })
      }
    },
    {
      name: 'ClearSecret',
      title: vm.$t('ClearSecret'),
      can: ({ row }) => {
        return (
          vm.$hasPerm('accounts.change_account') &&
          row.secret_type.value !== 'ssh_certificate' &&
          !isDirectoryServiceAccount(row, vm)
        )
      },
      type: 'primary',
      callback: ({ row }) => {
        vm.$axios
          .patch(`/api/v1/accounts/accounts/clear-secret/`, { account_ids: [row.id] })
          .then(() => {
            vm.$message.success(vm.$tc('ClearSuccessMsg'))
            vm.$refs.ListTable.reloadTable()
          })
      }
    },
    {
      name: 'SecretHistory',
      title: vm.$t('HistoryPassword'),
      icon: 'nav-history',
      can: ({ row }) =>
        vm.$hasPerm('accounts.view_accountsecret') && row.secret_type.value !== 'ssh_certificate',
      type: 'primary',
      callback: ({ row }) => {
        vm.account = row
        vm.currentAccountColumn = row
        vm.showViewSecretDialog = false
        vm.secretUrl = `/api/v1/accounts/account-secrets/${row.id}/`
        setTimeout(() => {
          vm.showViewSecretDialog = true
        })
      }
    },
    {
      name: 'CopyToOther',
      title: vm.$t('CopyToAsset'),
      type: 'primary',
      divided: true,
      can: ({ row }) => {
        return (
          vm.$hasPerm('accounts.add_account') &&
          !vm.$store.getters.currentOrgIsRoot &&
          !isDirectoryServiceAccount(row, vm)
        )
      },
      has: () => {
        return !vm.asset
      },
      callback: ({ row }) => {
        vm.accountCreateUpdateTitle = vm.$t('CopyToOther')
        vm.accountOperationFlag = 'copy'
        vm.iAsset = vm.asset
        vm.account = row
        vm.showAddDialog = true
      }
    },
    {
      name: 'MoveToOther',
      title: vm.$t('MoveToAsset'),
      icon: 'nav-transfer',
      type: 'primary',
      can: ({ row }) => {
        return (
          vm.$hasPerm('accounts.delete_account') &&
          !vm.$store.getters.currentOrgIsRoot &&
          !isDirectoryServiceAccount(row, vm)
        )
      },
      has: () => {
        return !vm.asset
      },
      callback: ({ row }) => {
        vm.accountCreateUpdateTitle = vm.$t('MoveToOther')
        vm.accountOperationFlag = 'move'
        vm.iAsset = vm.asset
        vm.account = row
        vm.showAddDialog = true
      }
    }
  ]
}

export const accountQuickFilters = ({ $t: t }) => [
  {
    label: t('Recent (7 days)'),
    options: [
      {
        label: t('RecentlyDiscovered'),
        help: t('QuickFilterHelp.AccountDiscovered'),
        filter: {
          latest_discovery: '1'
        }
      },
      {
        label: t('RecentlyLoggedIn'),
        help: t('QuickFilterHelp.AccountLoggedIn'),
        filter: {
          latest_accessed: '1'
        }
      },
      {
        label: t('RecentlyModified'),
        help: t('QuickFilterHelp.AccountModified'),
        filter: {
          latest_updated: '1'
        }
      },
      {
        label: t('RecentlyChangedPassword'),
        help: t('QuickFilterHelp.AccountSecretChanged'),
        filter: {
          latest_secret_changed: '1'
        }
      },
      {
        label: t('RecentPasswordChangeFailed'),
        help: t('QuickFilterHelp.AccountSecretFailed'),
        filter: {
          latest_secret_change_failed: '1'
        }
      }
    ]
  },
  {
    label: t('RiskyAccount'),
    options: [
      {
        label: t('NoLoginLongTime'),
        help: t('QuickFilterHelp.AccountInactive'),
        filter: {
          long_time_no_login: 'true'
        }
      },
      {
        label: t('AddAccount'),
        help: t('QuickFilterHelp.AccountNewRisk'),
        filter: {
          risk: 'new_found'
        }
      },
      {
        label: t('WeakPassword'),
        help: t('QuickFilterHelp.AccountWeakPassword'),
        filter: {
          risk: 'weak_password'
        }
      },
      {
        label: t('EmptyPassword'),
        help: t('QuickFilterHelp.AccountEmptySecret'),
        filter: {
          has_secret: 'false'
        }
      },
      {
        label: t('LongTimePassword'),
        help: t('QuickFilterHelp.AccountOldSecret'),
        filter: {
          long_time_no_change_secret: 'true'
        }
      }
    ]
  },
  {
    label: t('AssetType'),
    options: [
      { label: t('All'), filter: { category: '' } },
      { label: t('Host'), filter: { category: 'host' } },
      { label: t('Device'), filter: { category: 'device' } },
      { label: t('Database'), filter: { category: 'database' } },
      { label: t('Cloud'), filter: { category: 'cloud' } },
      { label: 'Web', filter: { category: 'web' } },
      { label: t('Directories'), filter: { category: 'ds' } },
      { label: t('CustomType'), filter: { category: 'custom' } }
    ].map((option) => ({
      ...option,
      help: option.filter.category
        ? t('QuickFilterHelp.AssetCategory', { category: option.label })
        : t('QuickFilterHelp.AllAssetCategories')
    }))
  }
]
