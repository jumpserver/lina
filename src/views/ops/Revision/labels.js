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
    files: t('OpsRevision.Fields.files')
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
