import {
  dateMeta,
  recordHeading,
  recordIdMeta,
  scheduleMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'
import { isDryRun } from '@/utils/jms/runOptions'
import { revisionLabel, revisionState } from '@/utils/jms/resourceRevisions'

// The published version of a script, project or job template, and whether its draft
// has unpublished changes.
export function revisionMeta(vm, resource) {
  const t = translator(vm)
  const version = revisionLabel(resource.latest_revision)
  return version ? { key: 'revision', text: t('OpsRevision.PublishedVersion', { version }) } : null
}

export function revisionBadge(vm, resource) {
  const t = translator(vm)
  const state = revisionState(resource)
  if (state === 'changed') {
    return {
      key: 'unpublished',
      text: t('OpsRevision.Unpublished'),
      level: 'warn',
      tip: t('OpsRevision.UnpublishedTip')
    }
  }
  if (state === 'never' && resource.id) {
    return { key: 'unpublished', text: t('OpsRevision.NeverPublished'), level: 'warn' }
  }
  return null
}

export function buildJobHeading(vm, job) {
  const t = translator(vm)
  return recordHeading(
    [
      { key: 'type', text: job.type?.label },
      revisionMeta(vm, job),
      scheduleMeta(vm, job),
      { key: 'creator', text: job.owner?.name || job.created_by },
      dateMeta('last', job.date_last_run, t('LatestExecution'))
    ],
    [
      revisionBadge(vm, job),
      job.schedule_paused_reason && {
        key: 'paused',
        text: t('OpsWorkspace.SchedulePaused'),
        level: 'warn'
      }
    ]
  )
}

export function buildJobExecutionHeading(vm, execution) {
  const t = translator(vm)
  let status
  if (execution.is_finished === false) {
    status = {
      key: 'running',
      text: execution.date_start ? t('Running') : t('Pending'),
      level: 'warn'
    }
  } else if (execution.is_finished && execution.is_success != null) {
    status = {
      key: 'result',
      text: execution.is_success ? t('Success') : t('Failed'),
      level: execution.is_success ? 'ok' : 'err'
    }
  }
  return recordHeading(
    [
      { key: 'type', text: execution.job_type },
      { key: 'trigger', text: execution.trigger?.label },
      { key: 'creator', text: execution.creator_display },
      dateMeta('start', execution.date_start || execution.date_created),
      (execution.job?.name || execution.name) && recordIdMeta(execution.id)
    ],
    [
      status,
      execution.is_draft_run && {
        key: 'draft-run',
        text: t('OpsRevision.DraftRun'),
        level: 'warn',
        tip: t('OpsRevision.DraftRunExecution')
      },
      isDryRun(execution) && {
        key: 'dry-run',
        text: t('OpsRunOptions.DryRun'),
        level: 'warn',
        tip: t('OpsRunOptions.DryRunExecution')
      },
      execution.retry_of && {
        key: 'retry',
        text: execution.retry_scope?.label || t('OpsExecutionHosts.Rerun'),
        level: 'muted'
      }
    ]
  )
}

export function buildTemplateHeading(vm, template) {
  const t = translator(vm)
  return recordHeading(
    [
      { key: 'type', text: template.module?.label || template.create_method?.label },
      revisionMeta(vm, template),
      { key: 'creator', text: template.created_by },
      dateMeta('created', template.date_created, t('DateCreated'))
    ],
    [revisionBadge(vm, template)]
  )
}
