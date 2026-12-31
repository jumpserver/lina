import { workspacePageLocation, workspaceResourceRoute } from '../../../utils/jms/opsWorkspace.js'

// Use the existing list routes so resource-only roles and shared links still work.
export function resourceSections(vm) {
  const route = workspaceResourceRoute(vm.$router)
  if (!route) return []
  const { $t } = vm
  const sections = [
    ['projects', $t('OpsRevision.Fields.project'), ['ops.view_project', 'ops.view_script']],
    ['inventories', $t('OpsInventory.Title'), ['ops.view_inventory']],
    [
      'variables',
      $t('OpsJobConsole.VariablesAndCredentials'),
      ['ops.view_variableset', 'ops.view_credential']
    ]
  ]
  return sections
    .filter(([, , permissions]) => permissions.some((permission) => vm.$hasPerm(permission)))
    .map(([value, label]) => {
      const to = workspacePageLocation(vm, route)
      to.query.tab = value
      return { value, label, to }
    })
}

export function resourceSection(route, resources) {
  const tab = ['variable-sets', 'credentials'].includes(route.query.tab)
    ? 'variables'
    : route.query.tab === 'scripts'
      ? 'projects'
      : route.query.tab
  const selected = resources.find((item) => item.value === tab)
  if (selected) return selected.value
  if (route.name === 'InventoryList') {
    const first = resources.find((item) => item.value !== 'projects')
    if (first) return first.value
  }
  return resources[0]?.value || ''
}

export function jobSections(vm) {
  return [
    ['JobManagement', vm.$t('OpsJobConsole.AllJobs')],
    ['WorkspaceSchedules', vm.$t('OpsJobConsole.Schedules')]
  ].map(([value, label]) => ({ value, label, to: workspacePageLocation(vm, value) }))
}

export function jobQuickFilters(t, types) {
  return [
    {
      label: t('Type'),
      options: types.map(({ value, label }) => ({ label, filter: { execution_source: value } }))
    }
  ]
}
