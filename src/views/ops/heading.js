import {
  dateMeta,
  recordHeading,
  recordIdMeta,
  scheduleMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'
import { isDryRun } from '@/utils/jms/runOptions'

export function buildJobHeading(vm, job) {
  const t = translator(vm)
  return recordHeading(
    [
      { key: 'type', text: job.type?.label },
      scheduleMeta(vm, job),
      { key: 'creator', text: job.owner?.name || job.created_by },
      dateMeta('last', job.date_last_run, t('LatestExecution'))
    ],
    [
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
  return recordHeading([
    { key: 'type', text: template.module?.label || template.create_method?.label },
    { key: 'creator', text: template.created_by },
    dateMeta('created', template.date_created, t('DateCreated'))
  ])
}
