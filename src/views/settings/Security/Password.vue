<template>
  <SettingsForm v-bind="config" />
</template>

<script>
import { h, ref, shallowRef } from 'vue'
import LeakPasswords from '@/components/Apps/LeakPasswords/index.vue'
import { SettingsForm, createSettingsNumberField, SettingsCountLink } from '@/components/Settings'

export default {
  name: 'PasswordSecurity',
  components: { SettingsForm },
  data() {
    const passwordCount = ref('—')
    const passwordControl = shallowRef(null)
    const text = (key) => this.$t(`SecurityPasswordLayout.${key}`)
    const numberField = (label, min, max, unit, helpKey) => ({
      ...createSettingsNumberField(
        { min, max, unit },
        this.$t('SettingsForm.IntegerRange', { min, max })
      ),
      label: text(label),
      ...(helpKey ? { helpText: text(helpKey) } : {})
    })
    const switches = {
      SECURITY_PASSWORD_UPPER_CASE: 'RequireUppercase',
      SECURITY_PASSWORD_LOWER_CASE: 'RequireLowercase',
      SECURITY_PASSWORD_NUMBER: 'RequireNumber',
      SECURITY_PASSWORD_SPECIAL_CHAR: 'RequireSpecial'
    }
    const config = {
      url: '/api/v1/settings/setting/?category=security_password',
      columnCount: 2,
      fields: [
        [
          'SecurityPasswordLayout.Lifetime',
          [
            'SECURITY_PASSWORD_EXPIRATION_TIME_ADMIN',
            'SECURITY_PASSWORD_EXPIRATION_TIME',
            'OLD_PASSWORD_HISTORY_LIMIT_COUNT'
          ],
          { subgroup: true, description: 'SecurityPasswordLayout.LifetimeHelp' }
        ],
        [
          'SecurityPasswordLayout.TokenCleanup',
          ['SECURITY_EXPIRED_TOKEN_RECORD_KEEP_DAYS'],
          { subgroup: true, description: 'SecurityPasswordLayout.TokenCleanupHelp' }
        ],
        [
          'SecurityPasswordLayout.Rules',
          [
            'SECURITY_ADMIN_USER_PASSWORD_MIN_LENGTH',
            'SECURITY_PASSWORD_MIN_LENGTH',
            ...Object.keys(switches)
          ],
          {
            subgroup: true,
            description: 'SecurityPasswordLayout.RulesHelp',
            descriptionSummary: 'SecurityPasswordLayout.RulesSummary',
            column: 1
          }
        ],
        [
          'SecurityPasswordLayout.WeakPasswords',
          ['SECURITY_LEAK_PASSWORD_LIST'],
          {
            subgroup: true,
            description: 'SecurityPasswordLayout.WeakPasswordsHelp',
            descriptionSummary: 'SecurityPasswordLayout.WeakPasswordsSummary',
            column: 1
          }
        ]
      ],
      numericFields: [
        'SECURITY_PASSWORD_EXPIRATION_TIME_ADMIN',
        'SECURITY_PASSWORD_EXPIRATION_TIME',
        'OLD_PASSWORD_HISTORY_LIMIT_COUNT',
        'SECURITY_EXPIRED_TOKEN_RECORD_KEEP_DAYS',
        'SECURITY_PASSWORD_MIN_LENGTH',
        'SECURITY_ADMIN_USER_PASSWORD_MIN_LENGTH'
      ],
      fieldsMeta: {
        SECURITY_PASSWORD_EXPIRATION_TIME_ADMIN: {
          ...numberField('AdminExpiration', 1, 99999, this.$t('Days')),
          helpText: text('AdminExpirationSummary'),
          helpDetails: text('AdminExpirationHelp')
        },
        SECURITY_PASSWORD_EXPIRATION_TIME: {
          ...numberField('UserExpiration', 1, 99999, this.$t('Days')),
          helpText: text('UserExpirationSummary'),
          helpDetails: text('UserExpirationHelp')
        },
        OLD_PASSWORD_HISTORY_LIMIT_COUNT: numberField(
          'PasswordHistory',
          0,
          99999,
          text('Passwords'),
          'PasswordHistoryHelp'
        ),
        SECURITY_EXPIRED_TOKEN_RECORD_KEEP_DAYS: {
          ...numberField('TokenRetention', 1, 99999, this.$t('Days')),
          helpText: text('TokenRetentionSummary'),
          helpDetails: text('TokenRetentionHelp')
        },
        SECURITY_PASSWORD_MIN_LENGTH: numberField('UserMinLength', 6, 30, text('Characters')),
        SECURITY_ADMIN_USER_PASSWORD_MIN_LENGTH: numberField(
          'AdminMinLength',
          6,
          30,
          text('Characters')
        ),
        SECURITY_LEAK_PASSWORD_LIST: {
          component: LeakPasswords,
          persist: false,
          label: this.$t('LeakPasswordList'),
          helpText: '',
          attrs: { class: 'settings-row--action' },
          helpTextFormatter: () =>
            h(SettingsCountLink, {
              messageKey: 'SecurityPasswordLayout.WeakPasswordSummary',
              count: passwordCount.value,
              actionLabel: `${this.$t('SettingsForm.Manage')} ${this.$t('LeakPasswordList')}`,
              disabled: !passwordControl.value || !this.$hasPerm('settings.change_security'),
              onOpen: () => passwordControl.value?.onOpenDialog()
            }),
          el: { ref: (control) => (passwordControl.value = control) },
          on: {
            'count-change': ([count]) => {
              passwordCount.value = count
            }
          }
        }
      }
    }
    for (const [, fields] of config.fields) {
      for (const name of fields) {
        config.fieldsMeta[name] = {
          helpTextAsTip: false,
          helpTextAsPlaceholder: false,
          ...(switches[name]
            ? {
                type: 'switch',
                label: text(switches[name]),
                attrs: { class: 'settings-row--switch' }
              }
            : {}),
          ...config.fieldsMeta[name]
        }
      }
    }
    return { config }
  }
}
</script>
