export function scheduleFields(job) {
  // Pausing a published schedule does not disable the plan in the editor.
  const { crontab, interval } = job.draft_schedule || job
  return {
    ...(job.schedule_paused_reason && { is_periodic: true }),
    ...job.draft_schedule,
    // Older jobs may have both values. Beat uses cron in that case.
    schedule_mode: crontab || !interval ? 'cron' : 'interval',
    crontab: crontab || '0 0 * * *',
    interval: interval || 24
  }
}

export function scheduleText(schedule, t) {
  if (!schedule.is_periodic && !schedule.schedule_paused_reason) return t('ManualExecution')
  const daily = schedule.crontab?.match(/^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/)
  if (daily) {
    const [, minute, hour] = daily
    return t('ReportMail.DailyAt', { time: hour.padStart(2, '0') + ':' + minute.padStart(2, '0') })
  }
  return schedule.crontab || (schedule.interval ? schedule.interval + ' ' + t('Hour') : '-')
}

export function revisionScheduleText(schedule, t, owner) {
  const period = scheduleText(schedule, t)
  if (!schedule.is_periodic || !schedule.run_as) return period
  const identity =
    schedule.run_as === 'system' ? t('OpsWorkspace.RunAsSystem') : t('OpsWorkspace.JobOwner')
  const name = owner?.id === schedule.owner ? owner?.name : schedule.owner
  return [period, identity, name].filter(Boolean).join(' · ')
}

export function schedulePayload(form) {
  const enabled = form.is_periodic && !form.instant
  const cron = form.schedule_mode === 'cron'
  return {
    crontab: enabled && cron ? (form.crontab || '').trim() : '',
    interval: enabled && !cron && form.interval !== '' ? form.interval : null
  }
}
