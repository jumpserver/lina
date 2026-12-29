// Request bodies for workspace administration. Free of app imports for unit tests.

export const ALL_ACCOUNTS = '@ALL'

export function relatedIds(values) {
  if (!Array.isArray(values)) return []
  return values
    .map((item) => (item && typeof item === 'object' ? (item.id ?? item.pk ?? item.value) : item))
    .filter((item) => item !== undefined && item !== null && item !== '')
}

/**
 * Account usernames for asset pools and automatic approval rules.
 * The shared account picker adds markers (`@SPEC`, `!name`, `%template`) that the
 * workspace API does not know: keep `@ALL` and plain usernames only.
 */
export function cleanWorkspaceAccounts(accounts) {
  const list = Array.isArray(accounts) ? accounts : []
  if (list.includes(ALL_ACCOUNTS)) return [ALL_ACCOUNTS]
  const usernames = list
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item && !/^[@!%]/.test(item))
  return [...new Set(usernames)]
}

// BitChoices fields are read as [{ value, label }] and written as values.
export function choiceValues(values) {
  if (!Array.isArray(values)) return []
  return values.map((item) => (item && typeof item === 'object' ? item.value : item))
}

// Nodes only filter the asset picker. Grants stay with the selected assets.
export function buildGrantPayload(workspaceId, value) {
  return {
    workspace: workspaceId,
    assets: relatedIds(value.assets),
    accounts: cleanWorkspaceAccounts(value.accounts),
    actions: choiceValues(value.actions),
    date_expired: value.date_expired || null,
    comment: value.comment || ''
  }
}

// Approving may override the expiration the applicant asked for; empty means never.
export function buildProcessPayload(action, value) {
  const payload = { comment: (value?.comment || '').trim() }
  if (action === 'approve') payload.date_expired = value?.date_expired || null
  return payload
}

/**
 * Team workspace form. Owners are only set on create (members are managed
 * afterwards); settings are sent as a partial object the backend merges.
 */
export function buildWorkspacePayload(value, { create = false } = {}) {
  const payload = {
    name: value.name,
    comment: value.comment || '',
    is_active: value.is_active !== false,
    ...(value.asset_approvers && { asset_approvers: relatedIds(value.asset_approvers) }),
    // Settings are namespaced by feature; the backend merges each section.
    settings: { ops: { allow_operator_quick_run: Boolean(value.allow_operator_quick_run) } }
  }
  if (create) {
    payload.owners = relatedIds(value.owners)
    if (value.slug?.trim()) payload.slug = value.slug.trim()
  }
  return payload
}

export function buildAutoApprovalRulePayload(value) {
  return {
    ...value,
    workspaces: relatedIds(value.workspaces),
    accounts: cleanWorkspaceAccounts(value.accounts),
    actions: choiceValues(value.actions),
    max_days: value.max_days === '' || value.max_days === undefined ? null : value.max_days
  }
}
