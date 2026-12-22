import { markRaw } from 'vue'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect/index.vue'
import i18n from '@/i18n/i18n'

export function reportRecipientsField() {
  return {
    type: 'resourceSelect',
    component: markRaw(ResourceSelect),
    label: i18n.t('AutomationReportRecipients'),
    helpText: i18n.t('OnlyMailSend'),
    el: {
      value: [],
      url: '/api/v1/users/users/?fields_size=mini',
      resourceName: i18n.t('Users')
    }
  }
}

export function reportRecipientsDetail(recipients) {
  return {
    key: i18n.t('AutomationReportRecipients'),
    value:
      recipients?.map((user) => user.name || user.username || user.id || user).join(', ') || '-'
  }
}
