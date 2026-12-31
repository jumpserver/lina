export function mcpTabs({ $t }) {
  return [
    {
      name: 'MyMCPClients',
      title: $t('MyMCPClients'),
      helpTip: $t('MCPUserClientHelp')
    },
    { name: 'MCPDocumentation', title: $t('MCPAccessDocumentation') }
  ]
}
