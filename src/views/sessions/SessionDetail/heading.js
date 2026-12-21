import {
  dateMeta,
  recordHeading,
  recordIdMeta,
  translator
} from '@/layout/components/GenericDetailPage/heading'

export function buildSessionHeading(vm, session) {
  const t = translator(vm)
  const status =
    session.is_finished == null
      ? null
      : {
          key: 'session',
          text: session.is_finished ? t('Closed') : t('Online'),
          level: session.is_finished ? 'muted' : 'ok'
        }
  const failed = session.is_success === false && session.is_finished
  return recordHeading(
    [
      { key: 'user', text: session.user },
      { key: 'account', text: session.account },
      { key: 'protocol', text: session.protocol?.toUpperCase() },
      { key: 'ip', text: session.remote_addr },
      dateMeta('start', session.date_start),
      session.asset && recordIdMeta(session.id)
    ],
    [
      failed
        ? { key: 'result', text: t('Failed'), level: 'err', tip: session.error_reason?.label }
        : status
    ]
  )
}
