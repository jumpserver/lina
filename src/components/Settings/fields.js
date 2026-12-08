import SettingsNumberInput from './SettingsNumberInput.vue'
import SettingsRadioGroup from './SettingsRadioGroup.vue'

export function createCertificateVerificationField(t, { modeHelp = {}, ...extra } = {}) {
  const options = [
    { value: 'system', label: t('EmailSettings.SystemTrust') },
    { value: 'custom_ca', label: t('EmailSettings.CustomCA') },
    { value: 'none', label: t('EmailSettings.IgnoreVerification') }
  ]
  const help = {
    system: t('EmailSettings.SystemTrustHelp'),
    custom_ca: t('EmailSettings.CustomCAHelp'),
    none: t('EmailSettings.IgnoreVerificationHelp'),
    ...modeHelp
  }
  return {
    label: t('EmailSettings.Verification'),
    type: 'radio-group',
    component: SettingsRadioGroup,
    options,
    // Keep parenthetical warnings intact when the form normalizes option labels.
    el: { inline: true, options: options.map((option) => ({ ...option })) },
    helpText: (mode) => help[mode] || help.system,
    ...extra
  }
}

// Keep the input bounds and form validation together. Pages supply domain
// limits, unit labels, optional width and the translated validation message.
export function createSettingsNumberField(
  { min, max, allowEmpty = false, ...inputProps },
  message
) {
  return {
    component: SettingsNumberInput,
    el: { min, max, ...inputProps },
    rules: [
      {
        required: !allowEmpty,
        trigger: 'blur',
        validator: (_rule, value, callback) => {
          if (allowEmpty && (value === '' || value == null)) return callback()
          const number = Number(value)
          const valid =
            value !== '' &&
            value != null &&
            Number.isInteger(number) &&
            (min === undefined || number >= min) &&
            (max === undefined || number <= max)
          callback(valid ? undefined : new Error(message))
        }
      }
    ]
  }
}
