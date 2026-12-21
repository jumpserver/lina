import { compactMeta, translator } from '@/layout/components/GenericDetailPage/heading'

// What a matching rule does decides its color: blocking is an error, allowing is fine,
// anything that adds a step (review, notify, face check...) is a warning.
function actionLevel(action) {
  if (action === 'reject') return 'err'
  if (action === 'accept') return 'ok'
  return 'warn'
}

export function buildAclHeading(vm, acl, { meta = [] } = {}) {
  if (!acl || !acl.id) return null
  const t = translator(vm)
  const action = acl.action || null

  const badges = []
  if (action?.label) {
    badges.push({ key: 'action', level: actionLevel(action.value), text: action.label })
  }
  if (acl.is_active === false) {
    badges.push({ key: 'active', level: 'muted', text: t('Disabled') })
  }

  return {
    badges,
    meta: compactMeta([
      ...meta,
      acl.priority != null && {
        key: 'priority',
        text: t('DetailHeading.Priority', { priority: acl.priority })
      },
      { key: 'comment', text: acl.comment, title: acl.comment }
    ])
  }
}

export function buildCommandGroupHeading(vm, group) {
  if (!group || !group.id) return null
  const t = translator(vm)
  const type = group.type?.label || ''
  return {
    meta: compactMeta([
      { key: 'type', text: type, title: `${t('Type')}: ${type}` },
      { key: 'comment', text: group.comment, title: group.comment }
    ])
  }
}
