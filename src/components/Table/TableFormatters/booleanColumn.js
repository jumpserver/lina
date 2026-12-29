// Only a resource's own availability or a completed result warrants a red cross.
// Feature flags (including *_enabled), roles and capabilities are optional.
const availability = new Set(['is_active', 'is_valid', 'validity', 'is_alive', 'enabled'])
const risks = new Set([
  'is_expired',
  'is_locked',
  'login_blocked',
  'is_login_blocked',
  'need_update_password'
])

export function booleanMode(prop) {
  if (availability.has(prop)) return 'availability'
  if (risks.has(prop)) return 'risk'
  if (prop === 'is_success') return 'result'
  return 'attribute'
}

export function isBooleanField(meta) {
  return (
    meta?.type === 'boolean' ||
    (Array.isArray(meta?.choices) &&
      meta.choices.length > 0 &&
      meta.choices.every((choice) => typeof choice.value === 'boolean'))
  )
}

const check = { icon: 'action-activate', color: 'text-primary' }
const cross = { icon: 'status-failure', color: 'text-danger' }
const warning = { icon: 'status-warning', color: 'text-danger' }
const dash = { icon: null }
const unknown = { ...dash, label: 'Unknown' }

// An open session already has a login result. Only task executions need to
// wait for completion before interpreting is_success.
function unfinishedExecution(row) {
  const status = row.status ?? row.state
  const key = String(status?.value ?? status ?? '').toLowerCase()
  if (['revoked', 'canceled', 'cancelled'].includes(key)) return { ...dash, label: 'Cancelled' }
  if (key === 'unverified') return { ...dash, label: 'TicketChangeSecretUnverified' }
  if (['pending', 'ready', 'received', 'queued'].includes(key)) {
    return { ...dash, label: 'Ready' }
  }
  if (
    row.is_finished === false ||
    row.is_finished === 'false' ||
    ['running', 'started', 'retry'].includes(key)
  ) {
    return { icon: 'status-loading', label: 'Running' }
  }
}

export function booleanMarker(value, mode, row) {
  if (mode === 'execution') {
    const pending = unfinishedExecution(row)
    if (pending) return pending
  }
  if (value == null || value === '') return unknown
  if (value !== true && value !== false && value !== 'true' && value !== 'false') return null
  const yes = value === true || value === 'true'
  if (mode === 'risk') return yes ? warning : dash
  if (mode === 'result' || mode === 'execution') {
    return yes ? { ...check, label: 'Success' } : { ...cross, label: 'Failed' }
  }
  return yes ? check : mode === 'availability' ? cross : dash
}
