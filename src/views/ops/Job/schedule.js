export function scheduleFields(job) {
  // A paused plan is still configured. Editing it must not resume execution.
  const { crontab, interval } = job
  return {
    ...(job.schedule_paused_reason && { is_periodic: true }),
    // Older jobs may have both values. Beat uses cron in that case.
    schedule_mode: crontab || !interval ? 'cron' : 'interval',
    crontab: crontab || '0 0 * * *',
    interval: interval || 24
  }
}

export function localZoneFor(timezone) {
  if (!timezone) return ''
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone
  return local !== timezone ? local : ''
}

export function scheduleTimes({ next_run, timezone }, locale) {
  const date = new Date(next_run)
  const format = (timeZone) =>
    date.toLocaleString(locale.replace('_', '-'), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone
    }) +
    ' ' +
    timeZone
  const local = localZoneFor(timezone)
  return { planned: format(timezone), local: local && format(local) }
}

export function scheduleText(schedule, t) {
  if (!schedule.is_periodic && !schedule.schedule_paused_reason) return t('ManualExecution')
  const { crontab, interval, schedule_timezone: zone } = schedule
  if (!crontab) return interval ? interval + ' ' + t('Hour') : '-'
  const daily = crontab.match(/^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/)
  let period = crontab
  if (daily) {
    const [, minute, hour] = daily
    period = t('ReportMail.DailyAt', {
      time: hour.padStart(2, '0') + ':' + minute.padStart(2, '0')
    })
  }
  return localZoneFor(zone) ? period + ' (' + zone + ')' : period
}

export function revisionScheduleText(schedule, t, owner) {
  const period = scheduleText(schedule, t)
  if (!schedule.is_periodic || !schedule.run_as) return period
  const runAs = schedule.run_as?.value ?? schedule.run_as
  const identity = runAs === 'system' ? t('OpsWorkspace.RunAsSystem') : t('OpsWorkspace.JobOwner')
  const ownerId = schedule.owner?.id ?? schedule.owner
  const name = owner?.id === ownerId ? owner?.name : ownerId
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
