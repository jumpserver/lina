import { platformHeadingIcon } from '@/utils/jms/index'
import {
  compactMeta,
  connectivityBadge,
  lastLoginMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'

export function buildAccountHeading(vm, account) {
  if (!account || !account.id) return null
  const t = translator(vm)
  const asset = account.asset || {}
  const identity = [account.username, asset.name].filter(Boolean).join('@')
  const secretType = account.secret_type?.label || ''
  const source = account.source?.label || ''

  const badges = [connectivityBadge(vm, account)]
  if (account.privileged) {
    badges.push({ key: 'privileged', level: 'muted', icon: 'fa-star', text: t('Privileged') })
  }
  // Only abnormal states get a badge; an enabled account is the normal case.
  if (account.is_active === false) {
    badges.push({ key: 'active', level: 'muted', text: t('Disabled') })
  }

  return {
    // An account lives on an asset; its platform icon says what kind of system it signs into.
    icon: platformHeadingIcon(asset),
    badges,
    meta: compactMeta([
      { key: 'identity', text: identity, title: `${t('Username')}: ${account.username}` },
      {
        key: 'address',
        text: asset.address,
        title: `${t('Address')}: ${asset.address}`
      },
      { key: 'secret_type', text: secretType, title: `${t('SecretType')}: ${secretType}` },
      { key: 'source', text: source, title: `${t('Source')}: ${source}` },
      lastLoginMeta(vm, account.date_last_login)
    ])
  }
}
