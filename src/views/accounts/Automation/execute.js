import { openTaskPage } from '@/utils/jms/index'

export async function executeAccountAutomation(vm, row, operation) {
  const message =
    operation === 'change-secret'
      ? vm.$t('ExecuteCredentialChangeConfirm')
      : vm.$t('ConfirmExecuteOperation')
  try {
    await vm.$confirm(message, row.name, {
      type: 'warning',
      confirmButtonText: vm.$t('Execute')
    })
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    throw error
  }
  const result = await vm.$axios.post(`/api/v1/accounts/${operation}-executions/`, {
    automation: row.id,
    type: row.type?.value
  })
  openTaskPage(result.task)
}
