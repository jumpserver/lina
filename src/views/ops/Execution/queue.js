import { shallowRef, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { rowRequest } from '@/utils/jms/opsWorkspace'

// One sidebar poll feeds both the preview and the execution list counters.
export const executionQueue = shallowRef(null)
export const queueRefresh = ref(0)

export async function stopExecution(vm, row, queued) {
  const t = vm.$t
  try {
    await ElMessageBox.confirm(
      t(queued ? 'TaskMonitorRevokeConfirm' : 'TaskMonitorStopConfirm', { id: row.task_id }),
      t(queued ? 'TaskMonitorRevoke' : 'StopJob'),
      { type: 'warning', confirmButtonText: t('Confirm'), cancelButtonText: t('Cancel') }
    )
  } catch {
    return
  }
  try {
    await vm.$axios.post(
      '/api/v1/ops/job-executions/stop/',
      { task_id: row.task_id, queued_only: queued },
      rowRequest(row.workspace_id)
    )
    vm.$message.success(t(queued ? 'TaskMonitorRevoked' : 'StopJobMsg'))
  } finally {
    // The worker may have taken the job during the confirmation dialog.
    queueRefresh.value++
  }
}
