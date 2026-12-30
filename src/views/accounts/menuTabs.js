import { getConnectivityConfig } from './Connectivity/config'

export function accountTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('AssetAccount'),
      name: 'AccountList',
      icon: 'nav-key',
      component: () => import('@/views/accounts/Account/AccountList.vue')
    },
    {
      title: $t('VirtualAccounts'),
      name: 'VirtualAccountList',
      hidden: !$hasPerm('accounts.view_virtualaccount'),
      icon: 'nav-key-virtual',
      component: () => import('@/views/accounts/VirtualAccount/VirtualList.vue'),
      helpTip: $t('VirtualAccountHelpMsg')
    }
  ]
}

export function discoverTabs({ $t, $tc, $hasPerm }) {
  return [
    {
      title: $t('DiscoveredAccountList'),
      name: 'AccountDiscoverList',
      hidden: !$hasPerm('accounts.view_gatheredaccount'),
      component: () => import('@/views/accounts/AccountDiscover/AccountDiscoverList.vue')
    },
    {
      title: $tc('DiscoverAccountTask', 2),
      name: 'AccountDiscoverTaskList',
      hidden: !$hasPerm('accounts.view_gatheraccountsautomation'),
      component: () => import('@/views/accounts/AccountDiscover/AccountDiscoverTaskList.vue')
    },
    {
      title: $t('ExecutionHistory'),
      name: 'AccountDiscoverTaskExecutionList',
      hidden: !$hasPerm('accounts.view_gatheraccountsexecution'),
      component: () => import('@/views/accounts/AccountDiscover/AccountDiscoverExecutionList.vue')
    }
  ]
}

export function backupTabs({ $t, $tc, $hasPerm }) {
  return [
    {
      title: $tc('AccountBackupTask', 2),
      name: 'AccountBackupList',
      hidden: !$hasPerm('accounts.view_backupaccountautomation'),
      component: () => import('@/views/accounts/AccountBackup/AccountBackupList.vue')
    },
    {
      title: $t('ExecutionHistory'),
      name: 'AccountBackupExecutionList',
      hidden: !$hasPerm('accounts.view_backupaccountexecution'),
      component: () =>
        import('@/views/accounts/AccountBackup/Executions/AccountBackupExecutionList.vue')
    }
  ]
}

export function changeSecretTabs({ $t, $tc, $hasPerm, $store }) {
  return [
    {
      title: $t('PamTabs.TaskOverview'),
      name: 'AccountChangeDashboard',
      component: () => import('@/views/accounts/AccountChangeSecret/Overview/index.vue')
    },
    {
      title: $tc('ChangeSecretTask', 2),
      name: 'AccountChangeSecretList',
      hidden: () => !$hasPerm('accounts.view_changesecretautomation'),
      component: () => import('@/views/accounts/AccountChangeSecret/AccountChangeSecretList.vue')
    },
    {
      title: $t('ExecutionHistory'),
      name: 'AccountChangeSecretExecutionList',
      hidden: () => !$hasPerm('accounts.view_changesecretexecution'),
      component: () =>
        import('@/views/accounts/AccountChangeSecret/Executions/AccountChangeSecretExecutionList.vue')
    },
    {
      title: $t('ExecutionRecord'),
      name: 'ChangeSecretRecord',
      hidden: () => !$hasPerm('accounts.view_changesecretrecord'),
      component: () =>
        import('@/views/accounts/AccountChangeSecret/ExecutionDetail/AccountChangeSecretRecord.vue')
    },
    {
      title: $t('ChangeSecretStatus'),
      name: 'ChangeSecretStatus',
      hidden: () =>
        !$hasPerm('accounts.view_changesecretexecution') ||
        !$store.getters.publicSettings?.CHANGE_SECRET_AFTER_SESSION_END,
      component: () => import('@/views/accounts/AccountChangeSecret/AccountList.vue')
    }
  ]
}

export function pushTabs({ $t, $tc, $hasPerm }) {
  return [
    {
      title: $tc('AccountPushTask', 2),
      name: 'AccountPushList',
      hidden: !$hasPerm('accounts.view_pushaccountautomation'),
      component: () => import('@/views/accounts/AccountPush/AccountPushList.vue')
    },
    {
      title: $t('ExecutionHistory'),
      name: 'AccountPushExecutionList',
      hidden: !$hasPerm('accounts.view_pushaccountexecution'),
      component: () => import('@/views/accounts/AccountPush/AccountPushExecutionList.vue')
    },
    {
      title: $t('ExecutionRecord'),
      name: 'AccountPushRecord',
      hidden: () => !$hasPerm('accounts.view_pushsecretrecord'),
      component: () => import('@/views/accounts/AccountPush/ExecutionDetail/AccountPushRecord.vue')
    }
  ]
}

export function riskTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('DetectResults'),
      name: 'AccountRisks',
      hidden: !$hasPerm('accounts.view_accountrisk'),
      component: () => import('@/views/accounts/RiskDetect/AccountRiskList.vue')
    },
    {
      title: $t('DetectTasks'),
      name: 'AccountCheckTask',
      hidden: !$hasPerm('accounts.view_checkaccountautomation'),
      component: () => import('@/views/accounts/RiskDetect/AccountCheckTaskList.vue')
    },
    {
      title: $t('ExecutionHistory'),
      name: 'AccountCheckExecution',
      hidden: !$hasPerm('accounts.view_checkaccountexecution'),
      component: () => import('@/views/accounts/RiskDetect/AccountCheckExecutionList.vue')
    },
    {
      title: $t('DetectEngines'),
      name: 'AccountCheckEngine',
      hidden: !$hasPerm('accounts.view_checkaccountengine'),
      component: () => import('@/views/accounts/RiskDetect/AccountCheckEngine.vue')
    }
  ]
}

export function pamTabs({ $t, $hasPerm }) {
  return [
    {
      name: 'account',
      title: $t('PamTabs.Accounts'),
      icon: 'nav-key',
      hidden: !$hasPerm('accounts.view_account'),
      component: () => import('@/views/accounts/PAM/AccountList.vue')
    },
    {
      name: 'asset',
      title: $t('AssetManagement'),
      icon: 'nav-monitors',
      hidden: !$hasPerm('assets.view_asset'),
      component: () => import('@/views/accounts/PAM/AssetList.vue')
    },
    {
      name: 'AccountTemplateList',
      title: $t('AccountTemplate'),
      icon: 'nav-key-list',
      hidden: !$hasPerm('accounts.view_accounttemplate'),
      component: () => import('@/views/accounts/PAM/AccountTemplate.vue')
    }
  ]
}

export function connectivityTabs({ $t, $hasPerm }) {
  const configs = ['account', 'asset'].map(getConnectivityConfig)
  return [
    {
      name: 'ConnectivityTasks',
      title: $t('ConnectivityTasks'),
      component: 'TaskList',
      hidden: !configs.some((config) => $hasPerm(config.viewPermission))
    },
    {
      name: 'ConnectivityExecutions',
      title: $t('ExecutionHistory'),
      component: 'ExecutionList',
      hidden: !configs.some((config) => $hasPerm(config.viewExecutionPermission))
    },
    {
      name: 'ConnectivityRecords',
      title: $t('ExecutionRecord'),
      component: 'RecordList',
      hidden: !configs.some((config) => $hasPerm(config.viewExecutionPermission))
    }
  ]
}
