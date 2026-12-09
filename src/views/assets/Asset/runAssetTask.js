import { h } from 'vue'
import { ElMessageBox } from 'element-plus'
import i18n from '@/i18n/i18n'
import request from '@/utils/request'
import { openTaskPage } from '@/utils/jms'
import { reportRecipientsField } from '@/views/accounts/Automation/reportRecipients'

async function selectReportRecipients() {
  const field = reportRecipientsField()
  let recipients = []
  const message = h('div', { style: { width: 'min(340px, 70vw)' } }, [
    h('div', { style: { marginBottom: '6px' } }, field.label),
    h(field.component, {
      ...field.el,
      'onUpdate:modelValue': (ids) => {
        recipients = ids
      }
    }),
    h('div', { class: 'help-block' }, field.helpText)
  ])
  try {
    await ElMessageBox.confirm(message, i18n.t('TestAssetsConnective'), {
      confirmButtonText: i18n.t('Execute'),
      cancelButtonText: i18n.t('Cancel'),
      closeOnClickModal: false
    })
  } catch (action) {
    if (action === 'cancel' || action === 'close') return
    throw action
  }
  return recipients
}

export async function runAssetTask(url, payload) {
  if (payload.action === 'test') {
    const recipients = await selectReportRecipients()
    if (!recipients) return
    payload = { ...payload, recipients }
  }
  const { task } = await request.post(url, payload)
  openTaskPage(task)
}
