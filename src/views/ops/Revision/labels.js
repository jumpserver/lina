import { translator } from '@/layout/components/GenericDetailPage/heading'

// Display names of the fields stored in revisions (see the backend's ops.revisions).
export function revisionFieldLabels(vm) {
  const t = translator(vm)
  return {
    type: t('OpsRevision.Fields.type'),
    module: t('OpsRevision.Fields.module'),
    args: t('OpsRevision.Fields.args'),
    comment: t('OpsRevision.Fields.comment'),
    parameters: t('OpsRevision.Fields.parameters'),
    chdir: t('OpsRevision.Fields.chdir'),
    timeout: t('OpsRevision.Fields.timeout'),
    playbook_entry: t('OpsRevision.Fields.playbook_entry'),
    runas: t('OpsRevision.Fields.runas'),
    runas_policy: t('OpsRevision.Fields.runas_policy'),
    run_options: t('OpsRevision.Fields.run_options'),
    script: t('OpsRevision.Fields.script'),
    script_revision: t('OpsRevision.Fields.script_revision'),
    project: t('OpsRevision.Fields.project'),
    project_revision: t('OpsRevision.Fields.project_revision'),
    assets: t('OpsRevision.Fields.assets'),
    nodes: t('OpsRevision.Fields.nodes'),
    files: t('OpsRevision.Fields.files'),
    variable_sets: t('OpsVariableSet.Title'),
    credentials: t('OpsCredential.Title')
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
 * Names of the variable sets and credentials a job template's revisions may reference:
 * those bound now, and those of the workspace the user may list. Others show as ids.
 */
export async function bindingNamesOf(vm, kind, resource) {
  const names = {
    variable_sets: [...(resource?.variable_sets || [])],
    credentials: [...(resource?.credentials || [])]
  }
  if (kind !== 'jobTemplate') return names
  const lists = [
    ['variable_sets', '/api/v1/ops/variable-sets/', 'ops.view_variableset'],
    ['credentials', '/api/v1/ops/credentials/', 'ops.view_credential']
  ]
  await Promise.all(
    lists.map(async ([field, url, perm]) => {
      if (!vm.$hasPerm(perm)) return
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
