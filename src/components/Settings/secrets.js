import { reactive } from 'vue'
import request from '@/utils/request'

export async function clearSettingsSecret(category, field) {
  const result = await request.post(
    '/api/v1/settings/secret/clear/',
    { category, field },
    { disableFlashErrorMsg: true }
  )
  if (result?.[field + '_CONFIGURED'] !== false) {
    throw new Error('Credential removal was not confirmed')
  }
}

// Keep presence flags outside the form so they never become editable values.
export function createSettingsSecrets(category, t, onClear) {
  const configured = reactive({})

  function read(response, fields) {
    const draft = { ...response }
    for (const field of fields) {
      const flag = field + '_CONFIGURED'
      // A provider-specific PATCH can omit the other providers' flags.
      if (Object.hasOwn(draft, flag)) configured[field] = draft[flag] === true
      delete draft[flag]
      draft[field] = ''
    }
    return draft
  }

  function props(field, label) {
    return {
      field,
      label,
      placeholder: t('SettingsPassword.EnterCredential'),
      configured: () => configured[field] === true,
      clearTitle: t('AuthServiceForm.ClearCredentialTitle', { field: label }),
      clearHelp: t('SettingsPassword.ClearCredentialHelp'),
      clearFailedMessage: t('AuthServiceForm.ClearCredentialFailed'),
      clearPassword: (context) =>
        context.runFieldAction({
          fields: [field],
          perform: async () => {
            await clearSettingsSecret(category, field)
            configured[field] = false
            onClear?.(field)
            return { [field]: '' }
          }
        })
    }
  }

  return { read, props }
}
