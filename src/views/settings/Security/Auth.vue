<template>
  <div class="auth-security-demo">
    <SettingsForm v-bind="config" />
  </div>
</template>

<script>
import MFAMethodSelect from './components/AuthMFAMethodSelect.vue'
import SettingsNumberInput from '@/components/Settings/SettingsNumberInput.vue'
import SettingsInput from '@/components/Settings/SettingsInput.vue'
import SettingsRadioGroup from '@/components/Settings/SettingsRadioGroup.vue'
import SettingsForm from '@/components/Settings/SettingsForm.vue'

export default {
  name: 'Auth',
  components: { SettingsForm },
  data() {
    const numberField = (min, max, options = {}) => ({
      component: SettingsNumberInput,
      el: { min, max, ...options },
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
          { subgroup: true, description: 'SecurityAuthLayout.LoginProtectionHelp' }
        ],
        [
          'SecurityAuthLayout.UserProtection',
          ['SECURITY_CHECK_DIFFERENT_CITY_LOGIN', 'SECURITY_UNCOMMON_USERS_TTL'],
          { subgroup: true, description: 'SecurityAuthLayout.UserProtectionHelp' }
        ],
        [
          'SecurityAuthLayout.OTPAdvanced',
          ['OTP_VALID_WINDOW', 'OTP_ISSUER_NAME'],
          { subgroup: true, description: 'SecurityAuthLayout.OTPAdvancedHelp', compact: true }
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
          { subgroup: true, description: 'SecurityAuthLayout.MFAHelp', compact: true, column: 1 }
        ]
      ],
      columnCount: 2,
      numericFields: ['SECURITY_UNCOMMON_USERS_TTL', 'SECURITY_MFA_VERIFY_TTL', 'OTP_VALID_WINDOW'],
      unorderedFields: ['SECURITY_MFA_METHODS'],
      dividers: ['SECURITY_MFA_AUTH_ENABLED_FOR_THIRD_PARTY', 'SECURITY_MFA_BY_EMAIL'],
      afterGetRemoteMeta: (meta) => {
        const choices = meta.SECURITY_MFA_AUTH?.choices
        if (!choices) return
        const descriptionKeys = {
          0: 'SecurityAuthLayout.MFANotEnforcedHelp',
          1: 'SecurityAuthLayout.MFAAllUsersHelp',
          2: 'SecurityAuthLayout.MFAAdminsOnlyHelp'
        }
        config.fieldsMeta.SECURITY_MFA_AUTH.options = choices.map((option) => {
          const descriptionKey = descriptionKeys[option.value]
          return {
            ...option,
            label: option.value === 0 ? this.$t('SecurityAuthLayout.MFANotEnforced') : option.label,
            description: descriptionKey ? this.$t(descriptionKey) : ''
          }
        })
        config.fieldsMeta.SECURITY_MFA_AUTH.el.options = config.fieldsMeta.SECURITY_MFA_AUTH.options
      },
      fieldsMeta: {
        SECURITY_MFA_AUTH: {
          component: SettingsRadioGroup,
          type: 'mfa-scope-select',
          attrs: { class: 'settings-row--radio' },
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
          attrs: { class: 'settings-row--wide' },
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
        SECURITY_UNCOMMON_USERS_TTL: numberField(30, 99999, { unit: this.$t('Days') }),
        SECURITY_MFA_VERIFY_TTL: numberField(5, 36000, {
          unit: this.$t('SecurityAuthLayout.Seconds')
        }),
        OTP_VALID_WINDOW: numberField(0, 10, { width: 230 }),
        OTP_ISSUER_NAME: {
          component: SettingsInput,
          el: { maxlength: 16 },
          rules: [
            {
              type: 'string',
              max: 16,
              message: this.$t('SettingsForm.MaxLength', { max: 16 }),
              trigger: ['change', 'blur']
            }
          ]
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
          ...(switches.has(name)
            ? { type: 'switch', attrs: { class: 'settings-row--switch' } }
            : {}),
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
