import { platformHeadingIcon } from '@/utils/jms/index'
import { compactMeta, translator } from '@/layout/components/GenericDetailPage/heading'

export function buildPlatformHeading(vm, platform) {
  if (!platform || !platform.id) return null
  const t = translator(vm)
  const kind = [...new Set([platform.category?.label, platform.type?.label].filter(Boolean))].join(
    ' / '
  )
  const protocols = (platform.protocols || [])
    .map((p) => (p.port ? `${p.name}/${p.port}` : p.name))
    .join(', ')
  const assets = platform.assets_amount ?? (platform.assets || []).length

  return {
    icon: platformHeadingIcon(platform),
    // Built-in platforms cannot be edited or deleted; say why the actions are missing.
    badges: platform.internal
      ? [{ key: 'internal', level: 'muted', text: t('DetailHeading.Builtin') }]
      : [],
    meta: compactMeta([
      { key: 'kind', text: kind, title: `${t('Type')}: ${kind}` },
      { key: 'protocols', text: protocols, title: `${t('Protocols')}: ${protocols}` },
      { key: 'assets', text: t('DetailHeading.AssetCount', { count: assets }) },
      { key: 'comment', text: platform.comment, title: platform.comment }
    ])
  }
}
