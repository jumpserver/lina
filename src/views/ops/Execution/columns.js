import { h } from 'vue'
import { ElTag } from 'element-plus'
import { executionStatus } from '@/utils/jms/executionHosts'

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
