import { LABEL_API } from '@/components/Table/labelSelector'
import LabelColorInput from '@/components/Widgets/ILabel/LabelColorInput.vue'
import { labelHex, randomLabelColor } from '@/components/Widgets/ILabel/colorPresets'
import { normalizeLabelFormErrors } from './utils'

export function getLabelCreateFormConfig(vm) {
  let originalColor
  return {
    initial: { color: randomLabelColor() },
    afterGetFormValue(form) {
      // Older labels can have a CSS color name or no color at all.
      if (form.id) originalColor = form.color
      return form
    },
    fields: [
      [vm.$t('Basic'), ['name', 'value', 'color']],
      [vm.$t('Other'), ['comment']]
    ],
    continueCleanFields: ['name', 'value'],
    url: LABEL_API,
    hasDetailInMsg: false,
    onPerformError(error, method, formVm) {
      const response = error.response
      const data = normalizeLabelFormErrors(response?.data)
      if (response?.status === 400 && data && typeof data === 'object') {
        formVm.$refs.form.setErrors(data)
      }
      vm.$emit('performError', data)
    },
    fieldsMeta: {
      color: {
        component: LabelColorInput,
        rules: [
          {
            trigger: 'blur',
            validator: (_rule, value, done) => {
              if (labelHex(value) || value === originalColor) return done()
              done(new Error(vm.$t('InvalidLabelColor')))
            }
          }
        ]
      }
    }
  }
}
