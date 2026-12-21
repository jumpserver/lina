import { dateMeta, recordHeading, translator } from '@/layout/components/GenericDetailPage/heading'
import { ACCOUNT_PROVIDER_ATTRS_MAP } from './const'

export function buildCloudAccountHeading(vm, account) {
  const t = translator(vm)
  const image = ACCOUNT_PROVIDER_ATTRS_MAP[account.provider?.value]?.image
  const category = { host: t('Host'), database: t('Database') }
  return recordHeading(
    [
      { key: 'provider', text: account.provider?.label },
      { key: 'category', text: category[account.category] || account.category?.label },
      dateMeta('last', account.sync_status?.latest_execution_at, t('LatestExecution'))
    ],
    [],
    image ? { src: image } : null
  )
}

export function buildStrategyHeading(vm, strategy) {
  const t = translator(vm)
  return recordHeading([
    strategy.priority != null && {
      key: 'priority',
      text: t('DetailHeading.Priority', { priority: strategy.priority })
    },
    { key: 'org', text: strategy.org_name },
    { key: 'comment', text: strategy.comment }
  ])
}
