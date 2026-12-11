import SettingsDurationInput from './SettingsDurationInput.vue'
import { getI18nLocale } from '@/i18n/utils'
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

// Cards validate and persist the API unit even when the user edits a larger unit.
export function createSettingsDurationField(t, { baseUnit, label, policyLimit, ...options }) {
  return {
    component: SettingsDurationInput,
    autoSaveTrigger: 'blur',
    ...(label ? { label } : {}),
    resolveMeta({ min_value, max_value }) {
      const min = Math.max(min_value ?? 0, policyLimit > 0 ? 1 : 0)
      const max = policyLimit > 0 ? Math.min(policyLimit, max_value ?? Infinity) : max_value
      const locale = getI18nLocale().replace('_', '-')
      const formatter = new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: baseUnit,
        unitDisplay: locale.startsWith('zh') ? 'short' : 'long'
      })
      const message =
        max == null
          ? t('IntegerMinimumRequired', { min: formatter.format(min) })
          : t('SettingsForm.IntegerRange', {
              min: formatter.format(min),
              max: formatter.format(max)
            })
      const { el, rules } = createSettingsNumberField(
        { ...options, min, max: max ?? undefined },
        message
      )
      return { el: { ...el, label, baseUnit }, rules }
    }
  }
}
