import { h } from 'vue'
import { ElTag } from 'element-plus'
import { executionStatus, formatSeconds } from '@/utils/jms/executionHosts'

const statusTypes = { warn: 'warning', ok: 'success', err: 'danger' }

export function executionStatusColumn(t) {
  return {
    label: t('Status'),
    width: '100px',
    formatter: (row) => {
      const status = executionStatus(t, row)
      if (!status) return '-'
      return h(
        ElTag,
        { type: statusTypes[status.level], size: 'small', disableTransitions: true },
        () => status.text
      )
    }
  }
}

export function executionTimeColumns(t) {
  return {
    queue_time: {
      label: t('OpsJobConsole.QueueTime'),
      width: '106px',
      formatter: (row) => formatSeconds(row.queue_time)
    },
    time_cost: {
      label: t('OpsJobConsole.RunTime'),
      width: '106px',
      formatter: (row) => (row.date_start ? formatSeconds(row.time_cost) : '-')
    }
  }
}
