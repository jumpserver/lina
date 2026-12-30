import { executionStatus, formatSeconds } from '@/utils/jms/executionHosts'
import { jobSourceLabel } from '@/utils/jms/jobSource'
import {
  dateMeta,
  recordHeading,
  recordIdMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'
import { scheduleText } from './Job/schedule'
import { isDryRun } from '@/utils/jms/runOptions'
import { revisionLabel, revisionState } from '@/utils/jms/resourceRevisions'
import {
  SYNC_STATUSES,
  isGitProject,
  revisionCommitLabel,
  syncStatus
} from '@/utils/jms/gitProjects'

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
      { key: 'type', text: job.type && jobSourceLabel(t, job) },
      revisionMeta(vm, job),
      job.is_periodic != null && { key: 'schedule', text: scheduleText(job, t) },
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
  const status = executionStatus(t, execution)
  return recordHeading(
    [
      { key: 'type', text: execution.job_type },
      { key: 'trigger', text: execution.trigger?.label },
      { key: 'creator', text: execution.creator_display },
      {
        key: 'queue',
        text:
          execution.id && t('OpsJobConsole.QueueTime') + ' ' + formatSeconds(execution.queue_time)
      },
      {
        key: 'runtime',
        text:
          execution.date_start &&
          t('OpsJobConsole.RunTime') + ' ' + formatSeconds(execution.time_cost)
      },
      {
        key: 'targets',
        text:
          execution.summary?.target_count != null &&
          t('OpsInventory.HostsCount', { count: execution.summary.target_count })
      },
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

// Git projects publish by syncing: their badge is the sync state, not unpublished changes.
export function gitSyncBadge(vm, project) {
  const t = translator(vm)
  const status = syncStatus(project)
  const label = project.sync_status?.label || t(`OpsGitProject.SyncStatuses.${status}`)
  if (status === SYNC_STATUSES.running) return { key: 'sync', text: label, level: 'warn' }
  if (status === SYNC_STATUSES.failed) {
    return { key: 'sync', text: label, level: 'err', tip: project.sync_error || '' }
  }
  if (status === SYNC_STATUSES.never) return { key: 'sync', text: label, level: 'muted' }
  return null
}

export function buildTemplateHeading(vm, template) {
  const t = translator(vm)
  const git = isGitProject(template)
  const version = revisionCommitLabel(
    template.latest_revision && {
      ...template.latest_revision,
      commit: template.git_commit
    }
  )
  return recordHeading(
    [
      {
        key: 'type',
        text: template.module?.label || template.source_type?.label
      },
      git
        ? version && { key: 'revision', text: t('OpsRevision.PublishedVersion', { version }) }
        : revisionMeta(vm, template),
      { key: 'creator', text: template.created_by },
      dateMeta('created', template.date_created, t('DateCreated'))
    ],
    [git ? gitSyncBadge(vm, template) : revisionBadge(vm, template)]
  )
}
