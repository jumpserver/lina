import { translator } from '@/layout/components/GenericDetailPage/heading'
import { INVENTORIES_URL, mergeRefs } from '@/utils/jms/targets'
import { revisionScheduleText } from '../Job/schedule'

// Display names of the fields stored in revisions (see the backend's ops.revisions).
export function revisionFieldLabels(vm) {
  const t = translator(vm)
  return {
    name: t('Name'),
    type: t('OpsRevision.Fields.type'),
    module: t('OpsRevision.Fields.module'),
    args: t('OpsRevision.Fields.args'),
    comment: t('OpsRevision.Fields.comment'),
    parameters: t('OpsRevision.Fields.parameters'),
    input_bindings: t('OpsJobParameters.Configuration'),
    chdir: t('OpsRevision.Fields.chdir'),
    timeout: t('OpsRevision.Fields.timeout'),
    kind: t('Type'),
    default_entry: t('OpsJobConsole.DefaultEntry'),
    playbook_entry: t('OpsRevision.Fields.playbook_entry'),
    default_account: t('OpsInventory.DefaultAccount'),
    runas: t('OpsRevision.Fields.runas'),
    runas_policy: t('OpsRevision.Fields.runas_policy'),
    run_options: t('OpsRevision.Fields.run_options'),
    schedule: t('Plan'),
    script: t('OpsRevision.Fields.script'),
    script_revision: t('OpsRevision.Fields.script_revision'),
    project: t('OpsRevision.Fields.project'),
    project_revision: t('OpsRevision.Fields.project_revision'),
    assets: t('OpsRevision.Fields.assets'),
    nodes: t('OpsRevision.Fields.nodes'),
    files: t('OpsRevision.Fields.files'),
    variable_sets: t('OpsVariableSet.Variables'),
    credentials: t('OpsCredential.Title'),
    inventory_credentials: t('OpsInventory.Title') + ' · ' + t('OpsCredential.Title'),
    inventory: t('OpsInventory.Title'),
    inventory_revision: t('OpsInventory.InventoryRevision'),
    ranges: t('OpsInventory.Targets'),
    'targets.ranges': t('OpsInventory.Targets'),
    account_mode: t('OpsInventory.AccountMode'),
    account_overrides: t('OpsInventory.Custom'),
    target_group: t('OpsInventory.TargetGroup'),
    groups: t('OpsInventory.Groups'),
    vars: t('OpsInventory.GlobalVars'),
    targets: t('OpsInventory.InlineTargets'),
    'targets.vars': t('OpsInventory.TargetVars'),
    group: (name) => t('OpsInventory.GroupField', { name: `@${name}` })
  }
}

// How target definitions name their parts in revision views and diffs.
export function targetLabels(vm) {
  const t = translator(vm)
  return {
    inventory: t('OpsInventory.Title'),
    inherit: t('OpsInventory.Inherit'),
    uniform: t('OpsInventory.Uniform'),
    custom: t('OpsInventory.Custom'),
    assets: t('Assets'),
    nodes: t('Nodes'),
    selector: t('OpsInventory.Selector'),
    required: t('OpsInventory.RequiredAsset'),
    labels: t('Tags'),
    platforms: t('Platform'),
    vars: t('OpsInventory.Var'),
    none: t('OpsInventory.EmptyGroup'),
    ungrouped: t('OpsInventory.Ungrouped'),
    globalVars: t('OpsInventory.GlobalVars')
  }
}

export function fileStatusLabels(vm) {
  const t = translator(vm)
  return {
    added: t('OpsRevision.FileAdded'),
    removed: t('OpsRevision.FileRemoved'),
    modified: t('OpsRevision.FileModified')
  }
}

export const FILE_STATUS_TYPES = { added: 'success', removed: 'danger', modified: 'warning' }

/**
 * Names of what a resource's revisions may reference: the variable sets, credentials and
 * inventory a job template binds now and those of the workspace the user may list, and
 * the assets, nodes, tags and platforms of the targets (`refs` of an inventory,
 * `target_refs` of a template). Others show as ids.
 */
export async function bindingNamesOf(vm, kind, resource) {
  const inventory = resource?.inventory
  const names = {
    script: resource?.script,
    project: resource?.project || resource?.playbook,
    variable_sets: [...(resource?.variable_sets || [])],
    credentials: [...(resource?.credentials || []), ...(resource?.environment?.credentials || [])],
    inventories: inventory && typeof inventory === 'object' ? [inventory] : [],
    refs: mergeRefs(resource?.refs, resource?.target_refs),
    schedule: (value) => revisionScheduleText(value, translator(vm), resource?.owner),
    targetLabels: targetLabels(vm),
    latestLabel: translator(vm)('OpsRevision.LatestPublished')
  }
  if (!['jobTemplate', 'inventory'].includes(kind)) return names
  const lists = [
    ['variable_sets', '/api/v1/ops/variable-sets/', 'ops.view_variableset'],
    ['credentials', '/api/v1/ops/credentials/', 'ops.view_credential'],
    ['inventories', INVENTORIES_URL, 'ops.view_inventory']
  ]
  await Promise.all(
    lists.map(async ([field, url, perm]) => {
      if ((kind === 'inventory' && field === 'inventories') || !vm.$hasPerm(perm)) return
      try {
        const data = await vm.$axios.get(url, {
          params: { limit: 500 },
          disableFlashErrorMsg: true
        })
        names[field].push(...(Array.isArray(data) ? data : data?.results || []))
      } catch {
        // Ids are shown instead.
      }
    })
  )
  return names
}
