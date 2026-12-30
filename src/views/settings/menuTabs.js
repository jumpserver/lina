export function appletTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('Applets'),
      name: 'Applets',
      helpTip: $t('AppletHelpText'),
      hidden: () => !$hasPerm('terminal.view_applet')
    },
    {
      title: $t('AppletHosts'),
      name: 'AppletHosts',
      helpTip: $t('AppletHostSelectHelpMessage'),
      hidden: () => !$hasPerm('terminal.view_applethost')
    }
  ]
}

export function virtualAppTabs({ $t, $hasPerm, $store }) {
  if (!$store.getters.hasValidLicense) return []
  const enabled = $store.getters.publicSettings.VIRTUAL_APP_ENABLED
  return [
    {
      title: $t('BasicSettings'),
      name: 'Basic',
      hidden: !$hasPerm('settings.change_virtualapp')
    },
    {
      title: $t('VirtualApp'),
      name: 'VirtualApp',
      hidden: !enabled || !$hasPerm('terminal.view_virtualapp')
    },
    {
      title: $t('AppProvider'),
      name: 'AppProvider',
      helpTip: $t('AppProviderHelpMessage'),
      hidden: !enabled || !$hasPerm('terminal.view_appprovider')
    }
  ].filter((item) => !item.hidden)
}

export function chatTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('ChatAIConfiguration'),
      name: 'Chat',
      hidden: !$hasPerm('settings.change_chatai')
    },
    {
      title: $t('AgentMCP'),
      name: 'MCP',
      hidden: !$hasPerm('settings.change_auth')
    }
  ]
}

export function featureTabs({ $t, $hasPerm, $store }) {
  return [
    {
      title: $t('TicketSettings.Title'),
      name: 'Ticket',
      contentCentered: false,
      hidden: !$store.getters.hasValidLicense || !$hasPerm('settings.change_ticket')
    },
    {
      title: $t('JobCenter'),
      name: 'Ops',
      contentCentered: false,
      hidden: !$hasPerm('settings.change_ops')
    },
    {
      title: $t('AccountStorage'),
      name: 'Vault',
      helpTip: $t('AccountStorageSettings.Notice'),
      hidden: !$store.getters.hasValidLicense || !$hasPerm('settings.change_vault')
    },
    {
      title: $t('OpenBaoSSHCA'),
      name: 'SSHCA',
      helpTip: $t('SSHCAForm.Notice'),
      hidden: !$hasPerm('settings.change_vault')
    }
  ]
}

export function securityTabs({ $t }) {
  return [
    {
      title: $t('SecurityLoginSessionLayout.Title'),
      name: 'LoginSession',
      helpTip: $t('SecurityLoginSessionLayout.PolicyHelp')
    },
    {
      title: $t('AuthSecurity'),
      name: 'Auth'
    },
    {
      title: $t('AuthLimit'),
      name: 'AuthLimit'
    },
    {
      title: $t('PasswordSecurity'),
      name: 'Password'
    },
    {
      title: $t('SessionSecurity'),
      name: 'Session'
    }
  ]
}

export function storageTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('ObjectStorage'),
      name: 'ReplayStorage',
      hidden: () => !$hasPerm('terminal.view_replaystorage')
    },
    {
      title: $t('CommandStorage'),
      name: 'CommandStorage',
      hidden: () => !$hasPerm('terminal.view_commandstorage')
    }
  ]
}

export function taskTabs({ $t, $hasPerm }) {
  return [
    {
      title: $t('TaskList'),
      name: 'TaskList',
      contentCentered: false
    },
    {
      title: $t('Cleaning'),
      name: 'Clean',
      helpTip: $t('CleanHelpText'),
      hidden: !$hasPerm('settings.change_clean')
    }
  ]
}

export function terminalTabs({ $t, $hasPerm, $store }) {
  return [
    {
      title: $t('Basic'),
      name: 'Basic'
    },
    {
      title: $t('WebTerminal'),
      name: 'LunaSetting'
    },
    {
      title: $t('ReplaySigning.Title'),
      name: 'ReplaySignature',
      hidden: () => !$hasPerm('settings.change_terminal')
    },
    {
      title: $t('Components'),
      name: 'TerminalList',
      contentCentered: false,
      hidden: () => !$hasPerm('terminal.view_terminal')
    },
    {
      title: $t('ComponentMonitor'),
      name: 'Monitor',
      hidden: () => {
        return !($hasPerm('terminal.view_status') && $store.getters.hasValidLicense)
      }
    },
    {
      title: $t('Endpoints'),
      name: 'EndpointList',
      helpTip: $t('EndpointListHelpMessage'),
      contentCentered: false,
      hidden: () => {
        return !$hasPerm('terminal.view_endpoint')
      }
    },
    {
      title: $t('EndpointRules'),
      name: 'EndpointRuleList',
      helpTip: $t('EndpointRuleListHelpMessage'),
      contentCentered: false,
      hidden: () => {
        return !$hasPerm('terminal.view_endpointrule')
      }
    },
    {
      title: $t('ComponentLogs.Title'),
      name: 'ComponentLog',
      helpTip: $t('ComponentLogs.Help'),
      contentCentered: false,
      hidden: () => {
        const { publicSettings, currentUserIsSuperAdmin } = $store.getters
        return !publicSettings.LOKI_LOG_ENABLED || !currentUserIsSuperAdmin
      }
    }
  ]
}

export function authTabs(t, methods, active) {
  return [
    { title: t('BasicSettings'), name: 'Basic' },
    {
      title: t('AuthIntegrations.Tab'),
      name: 'Integration'
    },
    // Keep an inactive method visible only while its configuration is open.
    ...methods.filter((item) => item.enabled || item.name === active)
  ]
}
