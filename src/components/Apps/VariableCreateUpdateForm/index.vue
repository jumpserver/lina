<template>
  <AutoDataForm
    v-bind="$data"
    ref="AutoDataForm"
    class="variable-add"
    :submit-btn-text="submitBtnText"
    @submit="confirm"
  />
</template>

<script>
import AutoDataForm from '@/components/Form/AutoDataForm/index.vue'
import {
  DEFAULT_FIELDS,
  LENGTH_TYPES,
  OPTION_TYPES,
  PATTERN_TYPES,
  fromEditorForm,
  parseOptions,
  toEditorForm,
  typeOf
} from '@/utils/jms/jobParameters'

const OPTION_LINE = /^[^:]+:[^:]+$/

export default {
  name: 'VariableCreateForm',
  components: {
    AutoDataForm
  },
  props: {
    variable: {
      type: Object,
      default: () => ({})
    }
  },
  emits: ['add', 'edit'],
  data() {
    const t = (key) => this.$t(key)
    const isType =
      (...types) =>
      (form) =>
        types.includes(typeOf(form))
    const hiddenUnless =
      (...types) =>
      (form) =>
        !types.includes(typeOf(form))
    const requiredDefault = (type) => (rule, value, callback) => {
      const empty =
        value === undefined ||
        value === null ||
        value === '' ||
        (Array.isArray(value) && !value.length)
      const form = this.$refs.AutoDataForm?.iForm || {}
      if (form.required && typeOf(form) === type && type !== 'bool' && empty) {
        callback(new Error(t('FieldRequiredError')))
      } else {
        callback()
      }
    }
    const initial = toEditorForm(this.variable)
    const initialOptions = parseOptions(initial.extra_args)
    const number = (label, extra = {}) => ({
      label,
      type: 'input-number',
      el: { controlsPosition: 'right', valueOnClear: null, ...extra }
    })
    return {
      submitBtnText: this.$t('Confirm'),
      url: '/api/v1/ops/variables/',
      form: { on_invalid: 'error', ...initial },
      fields: [
        [this.$t('Basic'), ['name', 'var_name', 'type', 'group', 'tips', 'required']],
        [
          this.$t('OpsJobParameters.ValueGroup'),
          ['extra_args', ...Object.values(DEFAULT_FIELDS), 'secret_default', 'clear_secret_default']
        ],
        [
          this.$t('OpsJobParameters.RulesGroup'),
          [
            'rule_min_length',
            'rule_max_length',
            'rule_pattern',
            'rule_pattern_message',
            'rule_min',
            'rule_max',
            'rule_integer'
          ]
        ]
      ],
      fieldsMeta: {
        var_name: {
          helpTextAsTip: false
        },
        type: {
          type: 'select',
          el: { filterable: false }
        },
        group: {
          label: this.$t('OpsJobParameters.Group'),
          helpTip: this.$t('OpsJobParameters.GroupHelp'),
          el: { placeholder: this.$t('OpsJobParameters.GroupPlaceholder') }
        },
        tips: {
          label: this.$t('OpsJobParameters.HelpText'),
          el: { type: 'textarea', rows: 2 }
        },
        extra_args: {
          label: this.$t('OpsJobParameters.Options'),
          hidden: hiddenUnless(...OPTION_TYPES),
          el: { type: 'textarea', rows: 4, placeholder: this.$t('ExtraArgsPlaceholder') },
          rules: [
            {
              validator: (rule, value, callback) => {
                const form = this.$refs.AutoDataForm?.iForm || {}
                if (!OPTION_TYPES.includes(typeOf(form))) return callback()
                const lines = String(value || '')
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean)
                if (!lines.length || lines.some((line) => !OPTION_LINE.test(line))) {
                  return callback(new Error(t('ExtraArgsFormatError')))
                }
                callback()
              }
            }
          ],
          on: {
            change: () => this.syncDefaultOptions()
          }
        },
        default_text: {
          label: this.$t('DefaultValue'),
          helpTip: this.$t('DefaultValueTip'),
          hidden: hiddenUnless('text'),
          rules: [{ validator: requiredDefault('text') }],
          el: { type: 'input' }
        },
        default_textarea: {
          label: this.$t('DefaultValue'),
          helpTip: this.$t('DefaultValueTip'),
          hidden: hiddenUnless('textarea'),
          rules: [{ validator: requiredDefault('textarea') }],
          el: { type: 'textarea', rows: 4 }
        },
        default_number: {
          ...number(this.$t('DefaultValue')),
          helpTip: this.$t('DefaultValueTip'),
          hidden: hiddenUnless('number'),
          rules: [{ validator: requiredDefault('number') }]
        },
        default_bool: {
          label: this.$t('DefaultValue'),
          type: 'switch',
          hidden: hiddenUnless('bool'),
          el: {}
        },
        default_select: {
          label: this.$t('DefaultValue'),
          helpTip: this.$t('DefaultValueTip'),
          type: 'select',
          options: initialOptions,
          hidden: hiddenUnless('select'),
          rules: [{ validator: requiredDefault('select') }],
          el: { clearable: true, placeholder: this.$t('PleaseSelect') }
        },
        default_multi_select: {
          label: this.$t('DefaultValue'),
          helpTip: this.$t('DefaultValueTip'),
          type: 'select',
          options: initialOptions,
          hidden: hiddenUnless('multi_select'),
          rules: [{ validator: requiredDefault('multi_select') }],
          el: { multiple: true, clearable: true, placeholder: this.$t('PleaseSelect') }
        },
        secret_default: {
          label: this.$t('OpsJobParameters.SecretDefault'),
          helpTip: this.$t('OpsJobParameters.SecretDefaultHelp'),
          type: 'input',
          hidden: hiddenUnless('secret'),
          el: {
            type: 'password',
            showPassword: true,
            autocomplete: 'new-password',
            placeholder: this.variable?.has_secret_default
              ? this.$t('OpsJobParameters.SecretSet')
              : this.$t('OpsJobParameters.SecretNotSet')
          }
        },
        clear_secret_default: {
          label: this.$t('OpsJobParameters.ClearSecretDefault'),
          type: 'checkbox',
          hidden: (form) => !(isType('secret')(form) && this.variable?.has_secret_default),
          el: {}
        },
        rule_min_length: {
          ...number(this.$t('OpsJobParameters.MinLength'), { min: 0, precision: 0 }),
          hidden: hiddenUnless(...LENGTH_TYPES)
        },
        rule_max_length: {
          ...number(this.$t('OpsJobParameters.MaxLength'), { min: 1, precision: 0 }),
          hidden: hiddenUnless(...LENGTH_TYPES)
        },
        rule_pattern: {
          label: this.$t('OpsJobParameters.Pattern'),
          helpTip: this.$t('OpsJobParameters.PatternHelp'),
          type: 'input',
          hidden: hiddenUnless(...PATTERN_TYPES),
          el: { placeholder: '^[a-z0-9-]+$', maxlength: 256 }
        },
        rule_pattern_message: {
          label: this.$t('OpsJobParameters.PatternMessage'),
          type: 'input',
          hidden: (form) => !PATTERN_TYPES.includes(typeOf(form)) || !form.rule_pattern,
          el: { placeholder: this.$t('OpsJobParameters.PatternMessagePlaceholder') }
        },
        rule_min: {
          ...number(this.$t('OpsJobParameters.Min')),
          hidden: hiddenUnless('number')
        },
        rule_max: {
          ...number(this.$t('OpsJobParameters.Max')),
          hidden: hiddenUnless('number')
        },
        rule_integer: {
          label: this.$t('OpsJobParameters.Integer'),
          type: 'switch',
          hidden: hiddenUnless('number'),
          el: {}
        }
      },
      hasSaveContinue: false,
      method: 'get'
    }
  },
  methods: {
    // Default select options follow the options typed above them.
    syncDefaultOptions() {
      const form = this.$refs.AutoDataForm?.iForm
      if (!form) return
      const options = parseOptions(form.extra_args)
      const values = options.map((item) => item.value)
      const renderer = this.$refs.AutoDataForm?.$refs?.dataForm?.$refs?.form
      for (const field of ['default_select', 'default_multi_select']) {
        renderer?.setOptions?.(field, options)
      }
      if (form.default_select && !values.includes(form.default_select)) form.default_select = ''
      if (Array.isArray(form.default_multi_select)) {
        form.default_multi_select = form.default_multi_select.filter((v) => values.includes(v))
      }
    },
    confirm(form) {
      const variable = fromEditorForm(form, this.variable || {})
      if (this.variable?.name) {
        this.$emit('edit', variable)
      } else {
        this.$emit('add', variable)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.variable-add {
  :deep(.el-form-item) {
    margin-bottom: 5px;

    .help-block {
      margin-bottom: 5px;
    }
  }

  :deep(.form-group-header) {
    .hr-line-dashed {
      margin: 5px 0;
    }

    h3 {
      margin-bottom: 10px;
    }
  }
}
</style>
