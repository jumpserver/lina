import SettingsNumberInput from './SettingsNumberInput.vue'

// Keep the input bounds and form validation together. Pages supply domain
// limits, unit labels, optional width and the translated validation message.
export function createSettingsNumberField({ min, max, ...inputProps }, message) {
  return {
    component: SettingsNumberInput,
    el: { min, max, ...inputProps },
    rules: [
      {
        required: true,
        trigger: 'blur',
        validator: (_rule, value, callback) => {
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
