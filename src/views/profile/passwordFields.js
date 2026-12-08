import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import PasswordInput from '@/components/Form/FormFields/PasswordInput.vue'
import UserPassword from '@/components/Form/FormFields/UserPassword.vue'
import { Required } from '@/components/Form/DataForm/rules'

function passwordHelp(t, locale, policy, admin) {
  if (!policy) return ''
  const length = admin
    ? policy.SECURITY_ADMIN_USER_PASSWORD_MIN_LENGTH
    : policy.SECURITY_PASSWORD_MIN_LENGTH
  const requirements = [
    policy.SECURITY_PASSWORD_UPPER_CASE && t('ProfileLoginPassword.Uppercase'),
    policy.SECURITY_PASSWORD_LOWER_CASE && t('ProfileLoginPassword.Lowercase'),
    policy.SECURITY_PASSWORD_NUMBER && t('ProfileLoginPassword.Digit'),
    policy.SECURITY_PASSWORD_SPECIAL_CHAR && t('ProfileLoginPassword.Special')
  ].filter(Boolean)
  if (!requirements.length) return t('MIN_LENGTH_ERROR', [length])
  const types = new Intl.ListFormat(locale.replace('_', '-')).format(requirements)
  return t('ProfileLoginPassword.Requirements', { length, types })
}

export function useProfilePasswordFields({
  getValues,
  userIsOrgAdmin,
  fileEncryption = false,
  login = false
}) {
  const { t, locale } = useI18n()
  const store = useStore()
  const name = fileEncryption ? 'secret_key' : login ? 'new_password' : 'password'
  const confirm = name + '_again'
  const max = fileEncryption ? 1024 : login ? 128 : null
  const required = [Required]
  if (max) required.push({ max, trigger: 'blur', message: t('SettingsForm.MaxLength', { max }) })
  const inputAttrs = (field) => ({
    name: field,
    class: 'settings-input jms-input-spacing',
    autocomplete: field === 'old_password' ? 'current-password' : 'new-password',
    placeholder: ''
  })
  const passwordField = (field, label) => ({
    label: t(label),
    component: PasswordInput,
    trim: false,
    rules: required,
    el: { attrs: inputAttrs(field) }
  })
  const newPassword = passwordField(name, 'NewPassword')
  if (login) {
    const admin = userIsOrgAdmin ?? store.getters.currentUserIsAdmin
    newPassword.component = UserPassword
    newPassword.el = { ...inputAttrs(name), userIsOrgAdmin: admin }
    newPassword.helpText = passwordHelp(
      t,
      locale.value,
      store.getters.publicSettings.PASSWORD_RULE,
      admin
    )
  } else if (!fileEncryption) {
    const min = 4
    const message = t('MIN_LENGTH_ERROR', [min])
    newPassword.helpText = message
    newPassword.rules = [Required, { min, trigger: ['blur', 'change'], message }]
  }
  const fieldsMeta = {
    ...(login ? { old_password: passwordField('old_password', 'OldPassword') } : {}),
    [name]: newPassword,
    [confirm]: {
      ...passwordField(confirm, 'ConfirmPassword'),
      rules: [
        ...required,
        {
          trigger: ['blur', 'change'],
          validator: (_rule, value, done) => {
            const password = getValues()?.[name]
            done(value && value !== password ? new Error(t('PasswordMismatch')) : undefined)
          }
        }
      ]
    }
  }
  const encryptedFields = Object.keys(fieldsMeta)
  return {
    fieldsMeta,
    encryptedFields,
    initial: Object.fromEntries(encryptedFields.map((field) => [field, '']))
  }
}
