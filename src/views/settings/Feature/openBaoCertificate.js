import { SettingsCertificateInput } from '@/components/Settings'
import request from '@/utils/request'
import { encryptPassword } from '@/utils/secure'

export function openBaoCertificate(t, field, { active, required = false, getValues, description }) {
  const valid = (value) =>
    !!(value?.summary?.certificates?.length && !value.invalid && !value.summary.invalid)
  return {
    component: SettingsCertificateInput,
    type: 'certificate',
    attrs: { class: 'settings-row--wide' },
    label: t('CACertificate'),
    hidden: (values) => !active(values) && !(required && values[field]?.summary),
    required: required && active,
    isEmpty: (value) => !valid(value),
    helpText: '',
    validateOnChange: false,
    rules: [
      {
        trigger: 'submit',
        validator: (_rule, value, done) => {
          if (getValues && !active(getValues())) return done()
          if (value?.invalid || (value?.content && !valid(value))) {
            return done(new Error(t('SettingsCertificate.ValidRequired')))
          }
          done(required && !valid(value) ? new Error(t('SettingsCertificate.Required')) : undefined)
        }
      }
    ],
    el: {
      field,
      label: t('CACertificate'),
      description: description || t('AccountStorageSettings.CertificateHelp'),
      required: required && ((context) => active(context.getValues())),
      inactive: (context) => !active(context.getValues()),
      allowInactiveReplace: false,
      preview: (content, filename) =>
        request.post(
          '/api/v1/settings/vault/certificate/preview/',
          {
            content: encryptPassword(content),
            filename
          },
          { disableFlashErrorMsg: true }
        )
    }
  }
}
