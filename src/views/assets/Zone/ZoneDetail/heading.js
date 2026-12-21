import { compactMeta, translator } from '@/layout/components/GenericDetailPage/heading'

export function buildZoneHeading(vm, zone) {
  if (!zone || !zone.id) return null
  const t = translator(vm)
  const gateways = (zone.gateways || []).length
  const assets = zone.assets_amount ?? (zone.assets || []).length

  return {
    meta: compactMeta([
      { key: 'gateways', text: t('DetailHeading.GatewayCount', { count: gateways }) },
      { key: 'assets', text: t('DetailHeading.AssetCount', { count: assets }) },
      { key: 'comment', text: zone.comment, title: zone.comment }
    ])
  }
}
