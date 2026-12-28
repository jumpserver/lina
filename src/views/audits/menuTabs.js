export function sessionTabs({ $t, $hasPerm }) {
  return [
    {
      name: 'OnlineList',
      title: $t('SessionOnline'),
      hidden: !$hasPerm('terminal.view_session')
    },
    {
      name: 'OfflineList',
      title: $t('SessionOffline'),
      hidden: !$hasPerm('terminal.view_session')
    },
    {
      name: 'AgentSessions',
      title: $t('AgentSessions'),
      hidden: !$hasPerm('terminal.view_agentsession')
    }
  ]
}

export function commandTabs({ $t, $hasPerm }) {
  return [
    {
      name: 'TerminalCommands',
      title: $t('TerminalCommands'),
      hidden: !$hasPerm('terminal.view_command')
    },
    {
      name: 'AgentActions',
      title: $t('AgentActions'),
      hidden: !$hasPerm('terminal.view_agentaction')
    }
  ]
}

export function fileTransferTabs(t) {
  return [
    { name: 'AllTransfers', title: t('All') },
    { name: 'AgentTransfers', title: t('AgentFileTransfers') }
  ]
}
