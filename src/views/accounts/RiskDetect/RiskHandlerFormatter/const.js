import i18n from '@/i18n/i18n'

export const riskStatus = {
  showText: true,
  faChoices: { 0: 'nav-clock', 1: 'action-activate', 2: 'action-skip', 3: 'status-loading' },
  classChoices: { 0: 'is-muted', 1: 'text-primary', 2: 'is-muted', 3: 'is-muted' },
  choiceLabels: {
    0: i18n.t('Pending'),
    1: i18n.t('Confirmed'),
    2: i18n.t('Ignored'),
    3: i18n.t('Processing')
  }
}

export const riskActions = [
  // {
  //   name: 'disable_remote',
  //   label: i18n.t('Disable remote'),
  //   has: ['long_time_no_login', 'new_found']
  // },
  {
    name: 'delete_remote',
    icon: 'action-remove',
    label: i18n.t('SyncDeleteSelected'),
    has: ['long_time_no_login', 'new_found'],
    disabled: function () {
      return (
        !this.$hasPerm('accounts.remove_account') || !this.$hasPerm('accounts.change_accountrisk')
      )
    }
  },
  {
    name: 'delete_both',
    icon: 'action-delete',
    label: i18n.t('DeleteBoth'),
    has: ['long_time_no_login'],
    disabled: function () {
      return (
        !this.$hasPerm('accounts.remove_account') ||
        !this.$hasPerm('accounts.delete_account') ||
        !this.$hasPerm('accounts.delete_gatheredaccount') ||
        !this.$hasPerm('accounts.change_accountrisk')
      )
    }
  },
  {
    name: 'add_account',
    icon: 'nav-key-plus',
    label: i18n.t('AddAccount'),
    has: ['new_found'],
    disabled: function () {
      return !this.$hasPerm('accounts.add_account') || !this.$hasPerm('accounts.change_accountrisk')
    }
  },
  {
    name: 'change_password_add',
    icon: 'nav-key-reset',
    label: i18n.t('AddAccountAfterChangingPassword'),
    has: ['new_found', 'long_time_password', 'password_expired'],
    requiresAccount: false,
    disabled: function () {
      return (
        !this.$hasPerm('accounts.add_account') ||
        !this.$hasPerm('accounts.push_account') ||
        !this.$hasPerm('accounts.change_accountrisk')
      )
    }
  },
  {
    name: 'change_password',
    icon: 'nav-key-reset',
    label: i18n.t('ChangePassword'),
    has: [
      'long_time_password',
      'weak_password',
      'password_expired',
      'leaked_password',
      'repeated_password'
    ],
    requiresAccount: true,
    disabled: function () {
      return (
        !this.$hasPerm('accounts.add_changesecretexecution') ||
        !this.$hasPerm('accounts.change_accountrisk')
      )
    }
  },
  {
    name: 'delete_account',
    icon: 'action-delete',
    label: i18n.t('DeleteAccount'),
    has: ['account_deleted'],
    requiresAccount: true,
    disabled: function () {
      return (
        !this.$hasPerm('accounts.delete_account') ||
        !this.$hasPerm('accounts.delete_gatheredaccount') ||
        !this.$hasPerm('accounts.change_accountrisk')
      )
    }
  },
  // {
  //   name: 'addPrivilegedAccount',
  //   label: i18n.t('Add Privileged Account'),
  //   has: ['no_admin_account']
  // },
  // {
  //   name: 'modifyPassword',
  //   label: i18n.t('Modify Password'),
  //   has: ['password_error']
  // },
  {
    name: 'review',
    icon: 'action-view',
    label: i18n.t('Review'),
    has: true,
    disabled: function () {
      return !this.$hasPerm('accounts.change_accountrisk')
    }
  },
  {
    name: 'ignore',
    label: i18n.t('IgnoreAlert'),
    has: false,
    disabled: function () {
      return !this.$hasPerm('accounts.change_accountrisk')
    }
  },
  {
    name: 'reopen',
    label: i18n.t('Reopen'),
    has: false,
    disabled: function () {
      return !this.$hasPerm('accounts.change_accountrisk')
    }
  },
  {
    name: 'close',
    label: i18n.t('ConfirmRisk'),
    has: false,
    disabled: function () {
      return !this.$hasPerm('accounts.change_accountrisk')
    }
  }
]
