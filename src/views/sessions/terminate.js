import { terminateSession } from '@/api/sessions'

export async function confirmAndTerminateSessions(vm, ids) {
  try {
    await vm.$confirm(
      vm.$t('TerminateSessionConfirmMsg', { count: ids.length }, ids.length),
      vm.$t('SessionTerminate'),
      {
        type: 'warning',
        confirmButtonText: vm.$t('Terminate'),
        cancelButtonText: vm.$t('Cancel'),
        confirmButtonClass: 'el-button--danger'
      }
    )
  } catch (error) {
    if (error === 'cancel' || error === 'close') return null
    throw error
  }
  const result = await terminateSession(ids)
  const accepted = new Set(result.ok)
  const count = ids.filter((id) => accepted.has(id)).length
  if (count === ids.length) {
    vm.$message.success(vm.$t('TerminateTaskSendSuccessMsg'))
  } else {
    vm.$message.warning(
      vm.$t('TerminateTaskSendPartialMsg', { count, total: ids.length }, ids.length)
    )
  }
  return count
}
