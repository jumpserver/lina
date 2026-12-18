import { platformHeadingIcon } from '@/utils/jms/index'
import {
  compactMeta,
  connectivityBadge,
  lastLoginMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'

export function buildAssetHeading(vm, asset) {
  if (!asset || !asset.id) return null
  const t = translator(vm)
  const platform = asset.platform || {}
  const kind = [...new Set([asset.category?.label, asset.type?.label].filter(Boolean))].join(' / ')
  const protocols = (asset.protocols || []).map((p) => `${p.name}/${p.port}`).join(', ')
  const nodes = (asset.nodes_display || [])
    .map((n) => (typeof n === 'string' ? n : n?.value || n?.name || ''))
    .filter(Boolean)
    .join(', ')

  const badges = [connectivityBadge(vm, asset)]
  // Only abnormal states get a badge; an enabled asset is the normal case.
  if (asset.is_active === false) {
    badges.push({ key: 'active', level: 'muted', text: t('Disabled') })
  }

  return {
    icon: platformHeadingIcon(asset),
    badges,
    meta: compactMeta([
      { key: 'address', text: asset.address, title: `${t('Address')}: ${asset.address}` },
      { key: 'kind', text: kind, title: `${t('Platform')}: ${platform.name || '-'}` },
      { key: 'protocols', text: protocols, title: `${t('Protocols')}: ${protocols}` },
      { key: 'nodes', text: nodes, title: `${t('Node')}: ${nodes}` },
      lastLoginMeta(vm, asset.date_last_login)
    ])
  }
}
