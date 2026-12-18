import {
  compactMeta,
  lastLoginMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'

export function buildUserHeading(vm, user) {
  if (!user || !user.id) return null
  const t = translator(vm)
  const roles = (user.system_roles || [])
    .map((role) => role?.display_name || role?.name || role?.label || '')
    .filter(Boolean)
    .join(', ')
  const source = user.source?.label || ''

  // Only abnormal states get a badge; an active, valid user is the normal case.
  const badges = []
  if (user.is_active === false) {
    badges.push({ key: 'active', level: 'muted', text: t('Disabled') })
  }
  if (user.is_expired) {
    badges.push({ key: 'expired', level: 'warn', text: t('DetailHeading.Expired') })
  }
  if (user.login_blocked) {
    badges.push({ key: 'blocked', level: 'err', text: t('LoginBlocked') })
  }

  return {
    // Without an avatar the page falls back to the menu icon.
    icon: user.avatar_url ? { src: user.avatar_url, round: true } : null,
    badges,
    meta: compactMeta([
      // The title already shows the name; repeat the username only when it adds information.
      {
        key: 'username',
        text: user.username === user.name ? '' : user.username,
        title: `${t('Username')}: ${user.username}`
      },
      { key: 'email', text: user.email, title: `${t('Email')}: ${user.email}` },
      { key: 'roles', text: roles, title: `${t('SystemRoles')}: ${roles}` },
      { key: 'source', text: source, title: `${t('Source')}: ${source}` },
      lastLoginMeta(vm, user.last_login)
    ])
  }
}
