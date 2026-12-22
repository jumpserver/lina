import { translateOperateLogText } from './OperateLog/translate'
import { choiceBadge, dateMeta, recordHeading } from '@/layout/components/GenericDetailPage/heading'

export function buildLoginLogHeading(vm, log) {
  return recordHeading(
    [
      { key: 'ip', text: log.ip },
      { key: 'city', text: log.city },
      { key: 'backend', text: log.backend_display },
      dateMeta('time', log.datetime)
    ],
    [choiceBadge(log.status, { 1: 'ok', 0: 'err', true: 'ok', false: 'err' })]
  )
}

export function buildOperateLogHeading(vm, log) {
  return recordHeading(
    [
      {
        key: 'resource',
        text: translateOperateLogText(log.resource_type || log.resource_type_display)
      },
      { key: 'user', text: log.user },
      { key: 'ip', text: log.remote_addr },
      dateMeta('time', log.datetime)
    ],
    [choiceBadge(log.action)]
  )
}
