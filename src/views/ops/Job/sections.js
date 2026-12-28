import { workspacePageLocation } from '../../../utils/jms/opsWorkspace.js'

// Use the existing list routes so resource-only roles and shared links still work.
export function jobSections(vm) {
  const resourceRoute = vm.$router.hasRoute('ScriptList') ? 'ScriptList' : 'InventoryList'
  const { $t } = vm
  const sections = [
    ['jobs', $t('JobList'), 'ops.view_jobtemplate', 'jobs'],
    [
      'projects',
      $t('OpsRevision.Fields.project'),
      ['ops.view_project', 'ops.view_script'],
      'content'
    ],
    ['inventories', $t('OpsInventory.Title'), 'ops.view_inventory', 'environment'],
    [
      'variables',
      $t('OpsVariableSet.Variables'),
      ['ops.view_variableset', 'ops.view_credential'],
      'environment'
    ]
  ].filter(
    ([value, , permission]) =>
      [permission].flat().some((perm) => vm.$hasPerm(perm)) &&
      vm.$router.hasRoute(value === 'jobs' ? 'JobManagement' : resourceRoute)
  )
  return sections.map(([value, label, , group], index) => {
    const to = workspacePageLocation(vm, value === 'jobs' ? 'JobManagement' : resourceRoute)
    if (value !== 'jobs') to.query.tab = value
    return { value, label, to, divided: index > 0 && sections[index - 1][3] !== group }
  })
}

export function resourceSection(route, sections) {
  const resources = sections.filter((item) => item.value !== 'jobs')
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

export function jobQuickFilters(t, types, joined, scheduled) {
  const filters = [
    {
      label: t('Type'),
      options: types.map(({ value, label }) => ({ label, filter: { execution_source: value } }))
    }
  ]
  if (!joined) {
    filters.push({
      label: t('Plan'),
      options: [
        {
          label: t('OpsWorkspace.ScheduledJobs'),
          filter: { is_periodic: 'true' },
          active: scheduled
        }
      ]
    })
  }
  return filters
}
