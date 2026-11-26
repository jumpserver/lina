<template>
  <div class="auth-security-demo">
    <AuthSettingsForm v-bind="config" submit-method="patch" />
  </div>
</template>

<script>
import MFAMethodSelect from './components/AuthMFAMethodSelect.vue'
import AuthDataForm from './components/AuthDataForm.vue'
import AuthNumberInput from './components/AuthNumberInput.vue'
import AuthMFAScopeSelect from './components/AuthMFAScopeSelect.vue'
import GenericCreateUpdateForm from '@/layout/components/GenericCreateUpdateForm/index.vue'

const AuthSettingsForm = {
  extends: GenericCreateUpdateForm,
  components: { AutoDataForm: AuthDataForm },
  data() {
    return { submittedValues: null }
  },
  methods: {
    hasUnsavedChanges() {
      return this.$refs.form?.hasUnsavedChanges || false
    },
    handleSubmit(values, ...args) {
      if (this.isSubmitting) return
      const changes = this.$refs.form.getChangedValues(values)
      if (Object.keys(changes).length === 0) return
      this.submittedValues = _.cloneDeep(changes)
      return GenericCreateUpdateForm.methods.handleSubmit.call(this, changes, ...args)
    }
  }
}

export default {
  name: 'Auth',
  components: { AuthSettingsForm },
  data() {
    const numberField = (min, max, unit = '') => ({
      component: AuthNumberInput,
      attrs: { class: 'auth-row--input' },
      el: { min, max, unit },
      rules: [
        {
          validator: (_rule, value, callback) => {
            const number = Number(value)
            const valid =
              value !== '' &&
              value != null &&
              Number.isInteger(number) &&
              number >= min &&
              number <= max
            callback(
              valid
                ? undefined
                : new Error(this.$t('SecurityAuthLayout.IntegerRange', { min, max }))
            )
          },
          required: true,
          trigger: 'blur'
        }
      ]
    })
    const config = {
      url: '/api/v1/settings/setting/?category=security_auth',
      fields: [
        [
          'SecurityAuthLayout.LoginProtection',
          ['SECURITY_LOGIN_CAPTCHA_ENABLED', 'SECURITY_LOGIN_CHALLENGE_ENABLED'],
          { subgroup: true }
        ],
        [
          'SecurityAuthLayout.UserProtection',
          ['SECURITY_CHECK_DIFFERENT_CITY_LOGIN', 'SECURITY_UNCOMMON_USERS_TTL'],
          { subgroup: true }
        ],
        [
          'SecurityAuthLayout.OTPAdvanced',
          ['OTP_VALID_WINDOW', 'OTP_ISSUER_NAME'],
          { subgroup: true }
        ],
        [
          'SecurityAuthLayout.MFA',
          [
            'SECURITY_MFA_AUTH',
            'SECURITY_MFA_IN_LOGIN_PAGE',
            'SECURITY_MFA_AUTH_ENABLED_FOR_THIRD_PARTY',
            'SECURITY_MFA_VERIFY_TTL',
            'SECURITY_MFA_BY_EMAIL',
            'SECURITY_MFA_METHODS'
          ],
          { subgroup: true }
        ]
      ],
      hasDetailInMsg: false,
      afterGetRemoteMeta: (meta) => {
        const choices = meta.SECURITY_MFA_AUTH?.choices
        if (!choices) return
        config.fieldsMeta.SECURITY_MFA_AUTH.options = choices.map((option) => ({
          ...option,
          label: option.value === 0 ? this.$t('SecurityAuthLayout.MFANotEnforced') : option.label
        }))
        config.fieldsMeta.SECURITY_MFA_AUTH.el.options = config.fieldsMeta.SECURITY_MFA_AUTH.options
      },
      onPerformSuccess: async (res, _method, vm) => {
        vm.$refs.form.acceptSavedValues(res, vm.submittedValues)
        await vm.$nextTick()
        vm.initialRenderedFormValue = _.cloneDeep(vm.$refs.form.savedValues)
        vm.submittedValues = null
        this.$message.success(this.$t('UpdateSuccessMsg'))
      },
      fieldsMeta: {
        SECURITY_MFA_AUTH: {
          component: AuthMFAScopeSelect,
          type: 'mfa-scope-select',
          attrs: { class: 'auth-row--radio' },
          helpText: '',
          el: { options: [] },
          on: {
            change: ([value], updateForm) => {
              if (value !== 1) updateForm({ SECURITY_MFA_IN_LOGIN_PAGE: false })
            }
          }
        },
        SECURITY_MFA_METHODS: {
          component: MFAMethodSelect,
          type: 'mfa-method-select',
          attrs: { class: 'auth-row--wide' },
          helpText: '',
          el: { system: true },
          rules: [
            {
              type: 'array',
              required: true,
              min: 1,
              message: this.$t('SecurityAuthLayout.SelectMFAMethod'),
              trigger: 'change'
            }
          ]
        },
        SECURITY_LOGIN_CHALLENGE_ENABLED: {
          on: {
            change: ([val], updateForm) => {
              if (val) {
                updateForm({ SECURITY_MFA_IN_LOGIN_PAGE: false })
                updateForm({ SECURITY_LOGIN_CAPTCHA_ENABLED: false })
              }
            }
          }
        },
        SECURITY_MFA_IN_LOGIN_PAGE: {
          hidden: (form) => {
            return form['SECURITY_MFA_AUTH'] !== 1 || !this.$store.getters.hasValidLicense
          },
          on: {
            change: ([val], updateForm) => {
              if (val) {
                updateForm({ SECURITY_LOGIN_CHALLENGE_ENABLED: false })
                updateForm({ SECURITY_LOGIN_CAPTCHA_ENABLED: false })
              }
            }
          }
        },
        SECURITY_LOGIN_CAPTCHA_ENABLED: {
          on: {
            change: ([val], updateForm) => {
              if (val) {
                updateForm({ SECURITY_LOGIN_CHALLENGE_ENABLED: false })
                updateForm({ SECURITY_MFA_IN_LOGIN_PAGE: false })
              }
            }
          }
        },
        SECURITY_MFA_AUTH_ENABLED_FOR_THIRD_PARTY: {
          helpText: this.$t('ThirdPartyMfaHelpText')
        },
        SECURITY_UNCOMMON_USERS_TTL: numberField(30, 99999, this.$t('Days')),
        SECURITY_MFA_VERIFY_TTL: numberField(5, 36000, this.$t('SecurityAuthLayout.Seconds')),
        OTP_VALID_WINDOW: numberField(0, 10),
        OTP_ISSUER_NAME: {
          attrs: { class: 'auth-row--input' },
          el: { maxlength: 16 }
        }
      }
    }
    const switches = new Set([
      'SECURITY_LOGIN_CAPTCHA_ENABLED',
      'SECURITY_LOGIN_CHALLENGE_ENABLED',
      'SECURITY_CHECK_DIFFERENT_CITY_LOGIN',
      'SECURITY_MFA_IN_LOGIN_PAGE',
      'SECURITY_MFA_BY_EMAIL',
      'SECURITY_MFA_AUTH_ENABLED_FOR_THIRD_PARTY'
    ])
    for (const [, fields] of config.fields) {
      for (const name of fields) {
        config.fieldsMeta[name] = {
          helpTextAsTip: false,
          helpTextAsPlaceholder: false,
          ...(switches.has(name) ? { type: 'switch', attrs: { class: 'auth-row--switch' } } : {}),
          ...config.fieldsMeta[name]
        }
      }
    }
    return { config }
  }
}
</script>

<style scoped>
.auth-security-demo {
  min-width: 0;
  min-height: 160px;
}
</style>
