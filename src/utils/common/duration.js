import { safeDate } from './time'

// Use at most two adjacent units, including for spans longer than a day.
export function formatDuration(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return ''
  if (value < 0.01) return '<0.01s'

  const rounded = Math.round(value * 100) / 100
  if (rounded < 60) return `${rounded}s`
  const minutes = Math.floor(rounded / 60)
  if (minutes < 60) return `${minutes}m ${Math.floor(rounded % 60)}s`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

export function formatExecutionDuration(row) {
  // An explicit zero takes precedence over timestamps, including for running tasks.
  const duration = row.duration ?? row.time_cost
  if (duration != null) return formatDuration(duration)

  const start = row.date_start ?? row.date_started
  if (!start || !row.date_finished) return ''
  return formatDuration((safeDate(row.date_finished) - safeDate(start)) / 1000)
}

export function formatDurationColumn(row) {
  return formatExecutionDuration(row) || '-'
}
