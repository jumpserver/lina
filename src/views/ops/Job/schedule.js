// Older jobs may have both values. Beat uses cron in that case.
export function scheduleFields(job) {
  return {
    schedule_mode: job.crontab || !job.interval ? 'cron' : 'interval',
    crontab: job.crontab || '0 0 * * *',
    interval: job.interval || 24
  }
}

export function schedulePayload(form) {
  const enabled = form.is_periodic && !form.instant
  const cron = form.schedule_mode === 'cron'
  return {
    crontab: enabled && cron ? (form.crontab || '').trim() : '',
    interval: enabled && !cron && form.interval !== '' ? form.interval : null
  }
}
