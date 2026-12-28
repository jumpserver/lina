// Per-host results of job executions (backend: ops JobExecutionHost) and reruns.
// Kept free of app imports so it can be unit tested with the Node test runner.

export const EXECUTION_HOSTS_URL = '/api/v1/ops/job-execution-hosts/'

// A pending or running execution also has is_success=false. Only finished runs have a result.
export function executionStatus(t, execution) {
  if (execution.is_finished === false) {
    return {
      key: 'running',
      text: execution.date_start ? t('Running') : t('Pending'),
      level: 'warn'
    }
  }
  if (execution.summary?.cancelled) {
    return { key: 'result', text: t('Cancelled'), level: 'warn' }
  }
  if (execution.status === 'timeout') {
    return { key: 'result', text: t('Timeout'), level: 'err' }
  }
  if (
    execution.is_finished &&
    execution.is_success &&
    Object.keys(execution.summary?.excludes || {}).length
  ) {
    return { key: 'result', text: t('Partial'), level: 'warn' }
  }
  if (execution.is_finished && execution.is_success != null) {
    return {
      key: 'result',
      text: execution.is_success ? t('Success') : t('Failed'),
      level: execution.is_success ? 'ok' : 'err'
    }
  }
  return null
}

// Host statuses, most severe first, with the tag type each shows as.
export const HOST_STATUSES = ['unreachable', 'failed', 'timeout', 'changed', 'ok', 'skipped']
export const HOST_STATUS_TYPES = {
  unreachable: 'danger',
  failed: 'danger',
  timeout: 'warning',
  changed: 'warning',
  ok: 'success',
  skipped: 'info',
  ignored: 'info'
}
export const FAILED_HOST_STATUSES = ['failed', 'unreachable']

// Filters of the hosts table; `failed` covers unreachable hosts too.
export const HOST_FILTERS = {
  all: '',
  failed: FAILED_HOST_STATUSES.join(','),
  timeout: 'timeout',
  changed: 'changed',
  ok: 'ok',
  skipped: 'skipped'
}

export function hostStatusValue(host) {
  const status = host?.status
  return status && typeof status === 'object' ? status.value : status || ''
}

export function executionHostsUrl(executionId, filter = 'all') {
  const query = new URLSearchParams({ execution: executionId })
  const status = HOST_FILTERS[filter] ?? ''
  if (status) query.set('status', status)
  return `${EXECUTION_HOSTS_URL}?${query}`
}

// Total hosts of `host_counts` ({ status: count }), and those a retry would run on.
export function hostTotal(counts) {
  return Object.values(counts || {}).reduce((sum, count) => sum + (Number(count) || 0), 0)
}

export function failedHostCount(counts) {
  return FAILED_HOST_STATUSES.reduce((sum, key) => sum + (Number(counts?.[key]) || 0), 0)
}

export function hasHostResults(execution) {
  return hostTotal(execution?.host_counts) > 0
}

/**
 * Reruns of an execution the user may start, as computed by the backend (`rerun` of the
 * execution detail): `all` reruns every host with the original parameters, `failed` only
 * the failed or unreachable ones, of which there are `failed_hosts`.
 */
export function rerunState(execution) {
  const rerun = execution?.rerun || {}
  return {
    rerun: Boolean(rerun.all),
    retryFailed: Boolean(rerun.failed),
    failed: Number(rerun.failed_hosts) || 0,
    // Secret parameters given at run time: a retry asks for them again.
    secrets: Array.isArray(rerun.secrets) ? rerun.secrets : []
  }
}

export function formatSeconds(value) {
  const seconds = Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(seconds)) return '-'
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 2 : 1)}s`
  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ${Math.round(seconds % 60)}s`
}
