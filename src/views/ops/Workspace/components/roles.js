// Workspace roles, highest first, with what each one may do.
export function getRoleOptions(t) {
  return [
    {
      value: 'owner',
      label: t('OpsWorkspace.RoleOwner'),
      tip: t('OpsWorkspace.RoleOwnerHelp')
    },
    {
      value: 'maintainer',
      label: t('OpsWorkspace.RoleMaintainer'),
      tip: t('OpsWorkspace.RoleMaintainerHelp')
    },
    {
      value: 'operator',
      label: t('OpsWorkspace.RoleOperator'),
      tip: t('OpsWorkspace.RoleOperatorHelp')
    },
    {
      value: 'viewer',
      label: t('OpsWorkspace.RoleViewer'),
      tip: t('OpsWorkspace.RoleViewerHelp')
    }
  ]
}
