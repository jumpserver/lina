import {
  choiceBadge,
  dateMeta,
  disabledBadge,
  recordHeading,
  translator
} from '@/layout/components/GenericDetailPage/heading'

export function buildAppletHeading(vm, app) {
  return recordHeading(
    [
      app.display_name && app.display_name !== app.name && { key: 'name', text: app.name },
      { key: 'version', text: app.version || app.edition?.label },
      { key: 'author', text: app.author },
      { key: 'type', text: app.type?.label || app.image_protocol }
    ],
    [disabledBadge(vm, app)],
    app.icon ? { src: app.icon } : null
  )
}

export function buildProviderHeading(vm, provider) {
  return recordHeading(
    [
      { key: 'address', text: provider.address },
      { key: 'host', text: provider.host?.name },
      { key: 'load', text: provider.load?.label }
    ],
    [
      choiceBadge(provider.deployment?.status, {
        failed: 'err',
        running: 'warn',
        pending: 'warn',
        success: 'ok'
      })
    ]
  )
}

export function buildTerminalHeading(vm, terminal) {
  const t = translator(vm)
  const online =
    terminal.is_alive == null
      ? null
      : {
          key: 'online',
          text: terminal.is_alive ? t('Online') : t('Offline'),
          level: terminal.is_alive ? 'ok' : 'warn'
        }
  return recordHeading(
    [
      { key: 'address', text: terminal.remote_addr },
      { key: 'type', text: terminal.type?.label || terminal.type },
      { key: 'load', text: terminal.load?.label }
    ],
    [disabledBadge(vm, terminal) || online]
  )
}

export function buildTaskHeading(vm, task) {
  const t = translator(vm)
  const levels = {
    green: { level: 'ok', text: t('Healthy') },
    yellow: { level: 'warn', text: t('Degraded') },
    red: { level: 'err', text: t('Unhealthy') }
  }
  const state = task.enabled === false ? { text: t('Disabled') } : levels[task.state]
  return recordHeading(
    [
      task.meta?.queue && { key: 'queue', text: `${t('Queue')}: ${task.meta.queue}` },
      dateMeta('last', task.date_last_publish, t('LastPublishedTime')),
      task.meta?.comment && { key: 'path', text: task.name }
    ],
    [state && { key: 'state', ...state }]
  )
}

export function buildOrganizationHeading(vm, org) {
  const t = translator(vm)
  const stats = org.resource_statistics || {}
  return recordHeading(
    [
      stats.users_amount != null && {
        key: 'users',
        text: t('DetailHeading.UserCount', { count: stats.users_amount })
      },
      stats.assets_amount != null && {
        key: 'assets',
        text: t('DetailHeading.AssetCount', { count: stats.assets_amount })
      },
      stats.nodes_amount != null && {
        key: 'nodes',
        text: t('DetailHeading.NodeCount', { count: stats.nodes_amount })
      },
      { key: 'creator', text: org.created_by }
    ],
    [org.internal && { key: 'internal', text: t('DetailHeading.Builtin') }]
  )
}
