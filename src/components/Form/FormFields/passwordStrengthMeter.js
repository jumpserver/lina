import PasswordStrengthMeter from 'vue-password-strength-meter'
import 'vue-password-strength-meter/style.css'

export default {
  ...PasswordStrengthMeter,
  mounted() {
    PasswordStrengthMeter.mounted?.call(this)
    // vue-password-strength-meter initializes `password` to null and only syncs on
    // subsequent modelValue changes. Sync the initial prop so passwords typed while
    // the async chunk loads show their strength bar immediately on mount.
    if (this.modelValue && this.password !== this.modelValue) {
      this.password = this.modelValue
    }
  }
}
