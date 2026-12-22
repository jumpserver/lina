import i18n from '@/i18n/i18n'
import request from '@/utils/request'
import { message } from '@/utils/vue/message'

export function hasJumpGate(settings) {
  return (settings?.JUMPGATE_SSO_ENABLED ?? settings?.JUMPWAF_SSO_ENABLED) === true
}

// Keep credentials out of query strings, navigation history and opener references.
export async function openJumpGate(newTab, settings) {
  const legacy = settings?.JUMPGATE_SSO_ENABLED == null && settings?.JUMPWAF_SSO_ENABLED === true
  const gateway = legacy ? 'jumpwaf' : 'jumpgate'
  if (window.location.protocol !== 'https:') return false
  const tab = newTab ? window.open('', '_blank') : null
  if (tab) tab.opener = null
  try {
    const { ticket } = await request({
      url: `/api/v1/common/${gateway}/sso/`,
      method: 'post',
      disableFlashErrorMsg: true
    })
    if (!/^[a-f0-9]{64}$/.test(ticket)) throw new Error('Invalid console ticket')
    if (tab?.closed) return false
    const doc = tab?.document || document
    const form = doc.createElement('form')
    form.method = 'post'
    form.action = new URL(`/${gateway}/sso/exchange`, window.location.origin).href
    const input = doc.createElement('input')
    input.type = 'hidden'
    input.name = 'ticket'
    input.value = ticket
    form.appendChild(input)
    doc.body.appendChild(form)
    form.submit()
    form.remove()
    return true
  } catch (error) {
    tab?.close()
    message.error(
      error?.response?.status === 403 ? i18n.t('BadRoleErrorMsg') : i18n.t('BadRequestErrorMsg')
    )
    return false
  }
}
