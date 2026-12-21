import {
  choiceBadge,
  dateMeta,
  disabledBadge,
  lastLoginMeta,
  recordHeading,
  recordIdMeta,
  scheduleMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'
import { platformHeadingIcon } from '@/utils/jms/index'

export function buildAutomationHeading(vm, task) {
  const t = translator(vm)
  const assets = task.assets_amount ?? task.assets?.length
  const nodes = task.nodes_amount ?? task.nodes?.length
  return recordHeading(
    [
      { key: 'backup', text: task.backup_type?.label },
      scheduleMeta(vm, task),
      assets > 0 && { key: 'assets', text: t('DetailHeading.AssetCount', { count: assets }) },
      nodes > 0 && { key: 'nodes', text: t('DetailHeading.NodeCount', { count: nodes }) },
      dateMeta('last', task.last_execution_date, t('LatestExecution'))
    ],
    [disabledBadge(vm, task)]
  )
}

export function automationExecutionTitle(execution) {
  return execution.snapshot?.name || execution.automation?.name || execution.id
}

export function buildAutomationExecutionHeading(vm, execution) {
  const t = translator(vm)
  return recordHeading(
    [
      { key: 'trigger', text: execution.trigger?.label || execution.trigger_display },
      dateMeta('start', execution.date_start, t('StartTime')),
      execution.id !== automationExecutionTitle(execution) && recordIdMeta(execution.id)
    ],
    [
      choiceBadge(execution.status, {
        success: 'ok',
        failed: 'err',
        error: 'err',
        running: 'warn',
        pending: 'warn'
      })
    ]
  )
}

export function buildDiscoveredAccountHeading(vm, account) {
  const asset = account.asset || {}
  return recordHeading(
    [
      { key: 'asset', text: asset.name },
      { key: 'address', text: asset.address },
      account.date_last_login && lastLoginMeta(vm, account.date_last_login)
    ],
    [choiceBadge(account.status, { 0: 'warn', 1: 'ok' })],
    platformHeadingIcon(asset)
  )
}

export function buildApplicationHeading(vm, app) {
  const t = translator(vm)
  return recordHeading(
    [
      app.accounts_amount != null && {
        key: 'accounts',
        text: t('AuthorizedAccountsCount', { count: app.accounts_amount })
      },
      { key: 'id', text: app.id }
    ],
    [disabledBadge(vm, app)],
    app.logo ? { src: app.logo.replace(/^http:/, location.protocol) } : null
  )
}

export function buildVirtualAccountHeading(vm, account) {
  const t = translator(vm)
  return recordHeading([
    { key: 'username', text: account.username },
    { key: 'alias', text: account.alias !== account.name && account.alias },
    dateMeta('created', account.date_created, t('DateCreated'))
  ])
}
