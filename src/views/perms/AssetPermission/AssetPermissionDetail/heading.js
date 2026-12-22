import {
  compactMeta,
  fullDate,
  shortDate,
  toTime,
  translator
} from '@/layout/components/GenericDetailPage/heading'

const LONG_TERM_MS = 50 * 365 * 24 * 3600 * 1000

function countMeta(key, text, amount) {
  return { key, text: amount ? text : '' }
}

// Only abnormal states get a badge; a permission in effect is the normal case.
function stateBadge(vm, perm) {
  const t = translator(vm)
  const range = `${fullDate(perm.date_start)} ~ ${fullDate(perm.date_expired)}`
  if (perm.is_active === false) {
    return { key: 'state', level: 'muted', text: t('Disabled') }
  }
  if (!perm.is_expired) return null
  if (toTime(perm.date_start) > Date.now()) {
    return { key: 'state', level: 'warn', text: t('DetailHeading.NotStarted'), tip: range }
  }
  return { key: 'state', level: 'warn', text: t('DetailHeading.Expired'), tip: range }
}

function validityMeta(vm, perm) {
  const t = translator(vm)
  const title = `${fullDate(perm.date_start)} ~ ${fullDate(perm.date_expired)}`
  if (toTime(perm.date_start) > Date.now()) {
    return {
      key: 'validity',
      text: t('DetailHeading.StartsOn', { date: shortDate(vm, perm.date_start) }),
      title
    }
  }
  // New permissions default to expiring decades out, which means "no end date": leave it out.
  if (toTime(perm.date_expired) - Date.now() > LONG_TERM_MS) return null
  const until = shortDate(vm, perm.date_expired)
  return { key: 'validity', text: until && t('DetailHeading.ValidUntil', { date: until }), title }
}

export function buildAssetPermissionHeading(vm, perm) {
  if (!perm || !perm.id) return null
  const t = translator(vm)
  const users = perm.users_amount ?? (perm.users || []).length
  const groups = perm.user_groups_amount ?? (perm.user_groups || []).length
  const assets = perm.assets_amount ?? (perm.assets || []).length
  const nodes = perm.nodes_amount ?? (perm.nodes || []).length

  return {
    badges: [stateBadge(vm, perm)].filter(Boolean),
    meta: compactMeta([
      // Who is granted, then what is granted; empty sides are left out.
      countMeta('users', t('DetailHeading.UserCount', { count: users }), users),
      countMeta('groups', t('DetailHeading.UserGroupCount', { count: groups }), groups),
      countMeta('assets', t('DetailHeading.AssetCount', { count: assets }), assets),
      countMeta('nodes', t('DetailHeading.NodeCount', { count: nodes }), nodes),
      validityMeta(vm, perm)
    ])
  }
}
