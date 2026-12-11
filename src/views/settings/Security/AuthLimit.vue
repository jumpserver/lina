<template>
  <SettingsForm v-bind="config" />
</template>

<script>
import { h, ref, shallowRef } from 'vue'
import { BlockedIPs } from '@/components'
import BlockedUsers from '@/components/Apps/BlockedUsers/index.vue'
import {
  SettingsForm,
  createSettingsNumberField,
  createSettingsDurationField,
  SettingsListEditor,
  SettingsCountLink
} from '@/components/Settings'
import { getIPRuleKey, isValidIPRule } from '@/utils/ip'

export default {
  name: 'AuthLimit',
  components: { SettingsForm },
  data() {
    // Live operational state must not enter the settings draft or PATCH payload.
    const lockedIPCount = ref(0)
    const lockedUserCount = ref('—')
    const lockedUsersControl = shallowRef(null)
    const lockedIPsControl = shallowRef(null)
    const countSummary = (
      messageKey,
      count,
      control,
      title,
      disabled = false,
      openMethod = 'onOpenDialog'
    ) =>
      h(SettingsCountLink, {
        messageKey,
        count,
        actionLabel: `${this.$t('SettingsForm.Manage')} ${title}`,
        disabled: !control || disabled,
        onOpen: () => control?.[openMethod]()
      })
    const numberField = (min, unit) =>
      createSettingsNumberField(
        { min, max: 99999, unit },
        this.$t('SettingsForm.IntegerRange', { min, max: 99999 })
      )
    const lockoutDuration = () =>
      createSettingsDurationField(this.$t, {
        baseUnit: 'minute',
        label: this.$t('SecurityLoginLimitLayout.LockoutDuration')
      })
    const ipLists = ['SECURITY_LOGIN_IP_WHITE_LIST', 'SECURITY_LOGIN_IP_BLACK_LIST']
    const ipListControls = Object.fromEntries(ipLists.map((name) => [name, shallowRef(null)]))
    const switches = [
      'USER_LOGIN_SINGLE_MACHINE_ENABLED',
      'ONLY_ALLOW_EXIST_USER_AUTH',
      'ONLY_ALLOW_AUTH_FROM_SOURCE'
    ]
    const config = {
      url: '/api/v1/settings/setting/?category=security_login_limit',
      dividers: ['SECURITY_LOGIN_IP_WHITE_LIST'],
      fields: [
        [
          'SecurityLoginLimitLayout.UserLimits',
          [
            'SECURITY_LOGIN_LIMIT_COUNT',
            'SECURITY_LOGIN_LIMIT_TIME',
            'SECURITY_VIEW_BLOCKED_USERS'
          ],
          { subgroup: true, description: 'SecurityLoginLimitLayout.UserLimitsHelp' }
        ],
        [
          'SecurityLoginLimitLayout.LoginRules',
          switches,
          { subgroup: true, description: 'SecurityLoginLimitLayout.LoginRulesHelp' }
        ],
        [
          'SecurityLoginLimitLayout.IPLimits',
          [
            'SECURITY_LOGIN_IP_LIMIT_COUNT',
            'SECURITY_LOGIN_IP_LIMIT_TIME',
            'SECURITY_VIEW_BLOCKED_IPS',
            ...ipLists
          ],
          { subgroup: true, description: 'SecurityLoginLimitLayout.IPLimitsHelp' }
        ]
      ],
      numericFields: [
        'SECURITY_LOGIN_LIMIT_COUNT',
        'SECURITY_LOGIN_LIMIT_TIME',
        'SECURITY_LOGIN_IP_LIMIT_COUNT',
        'SECURITY_LOGIN_IP_LIMIT_TIME'
      ],
      unorderedFields: ipLists,
      afterGetRemoteMeta: (meta) => {
        for (const name of ipLists) {
          Object.assign(config.fieldsMeta[name].el, {
            title: meta[name]?.label || this.$t('IP')
          })
        }
      },
      fieldsMeta: {
        SECURITY_LOGIN_LIMIT_COUNT: {
          ...numberField(3, this.$t('SecurityLoginLimitLayout.Attempts')),
          label: this.$t('SecurityLoginLimitLayout.UserFailuresLimit'),
          helpText: this.$t('SecurityLoginLimitLayout.UserFailuresSummary'),
          helpDetails: this.$t('SecurityLoginLimitLayout.UserFailuresHelp')
        },
        SECURITY_LOGIN_IP_LIMIT_COUNT: {
          ...numberField(3, this.$t('SecurityLoginLimitLayout.Attempts')),
          label: this.$t('SecurityLoginLimitLayout.IPFailuresLimit'),
          helpText: this.$t('SecurityLoginLimitLayout.IPFailuresSummary'),
          helpDetails: this.$t('SecurityLoginLimitLayout.IPFailuresHelp')
        },
        SECURITY_LOGIN_LIMIT_TIME: {
          ...lockoutDuration(),
          helpText: this.$t('SecurityLoginLimitLayout.UserLockoutSummary'),
          helpDetails: this.$t('SecurityLoginLimitLayout.UserLockoutHelp')
        },
        SECURITY_LOGIN_IP_LIMIT_TIME: {
          ...lockoutDuration(),
          helpText: this.$t('SecurityLoginLimitLayout.IPLockoutSummary'),
          helpDetails: this.$t('SecurityLoginLimitLayout.IPLockoutHelp')
        },
        ONLY_ALLOW_EXIST_USER_AUTH: {
          helpText: this.$t('SecurityLoginLimitLayout.ExistingUsersOnlySummary'),
          helpDetails: this.$t('SecurityLoginLimitLayout.ExistingUsersOnlyDetails')
        },
        ONLY_ALLOW_AUTH_FROM_SOURCE: {
          helpText: this.$t('SecurityLoginLimitLayout.AuthenticationSourceSummary'),
          helpDetails: this.$t('SecurityLoginLimitLayout.AuthenticationSourceDetails')
        },
        SECURITY_VIEW_BLOCKED_USERS: {
          component: BlockedUsers,
          persist: false,
          label: this.$t('SecurityLoginLimitLayout.LockedUsers'),
          helpText: '',
          helpTextFormatter: () =>
            countSummary(
              'SecurityLoginLimitLayout.LockedUserSummary',
              lockedUserCount.value,
              lockedUsersControl.value,
              this.$t('SecurityLoginLimitLayout.LockedUsers'),
              lockedUsersControl.value?.rootPermissions !== null &&
                !lockedUsersControl.value?.canView
            ),
          el: { ref: (control) => (lockedUsersControl.value = control) },
          on: {
            'count-change': ([count]) => {
              lockedUserCount.value = count
            }
          },
          attrs: { class: 'settings-row--action' }
        },
        SECURITY_VIEW_BLOCKED_IPS: {
          component: BlockedIPs,
          persist: false,
          label: this.$t('BlockedIPS'),
          helpText: '',
          helpTextFormatter: () =>
            countSummary(
              'SecurityLoginLimitLayout.BlockedIPSummary',
              lockedIPCount.value,
              lockedIPsControl.value,
              this.$t('BlockedIPS')
            ),
          el: { ref: (control) => (lockedIPsControl.value = control) },
          on: {
            'count-change': ([count]) => {
              lockedIPCount.value = count
            }
          },
          attrs: { class: 'settings-row--action' }
        }
      },
      cleanFormValue(value) {
        for (const name of ipLists) {
          if (Array.isArray(value[name])) value[name] = value[name].filter(Boolean)
        }
        // Viewing or unlocking users/IPs is an action, not a persisted setting.
        delete value.SECURITY_VIEW_BLOCKED_USERS
        delete value.SECURITY_VIEW_BLOCKED_IPS
        return value
      }
    }
    for (const [, fields] of config.fields) {
      for (const name of fields) {
        config.fieldsMeta[name] = {
          helpTextAsTip: false,
          helpTextAsPlaceholder: false,
          ...(switches.includes(name)
            ? { type: 'switch', attrs: { class: 'settings-row--switch' } }
            : {}),
          ...(ipLists.includes(name)
            ? {
                component: SettingsListEditor,
                type: 'settings-list-editor',
                helpText: '',
                helpTextFormatter: () => {
                  const control = ipListControls[name].value
                  const values = control?.value
                  const count = Array.isArray(values)
                    ? values.filter((value) => typeof value === 'string' && value.trim()).length
                    : '—'
                  const key =
                    name === 'SECURITY_LOGIN_IP_WHITE_LIST'
                      ? 'SecurityLoginLimitLayout.IPWhitelistSummary'
                      : 'SecurityLoginLimitLayout.IPBlacklistSummary'
                  return countSummary(
                    key,
                    count,
                    control,
                    control?.title || this.$t('IP'),
                    control?.isDisabled,
                    'openEditor'
                  )
                },
                el: {
                  ref: (control) => (ipListControls[name].value = control),
                  field: name,
                  saveImmediately: true,
                  batchActionType: 'danger',
                  selectionTone: 'danger',
                  description: this.$t('SecurityLoginLimitLayout.IPRuleHelp'),
                  examples: [
                    ['IPv4AddressExample', '192.168.10.1'],
                    ['IPv6AddressExample', '2001:db8:2de::e13'],
                    ['IPv4SubnetExample', '192.168.1.0/24'],
                    ['IPv6SubnetExample', '2001:db8:1a:1110::/64'],
                    ['IPRangeExample', '10.1.1.1-10.1.1.20'],
                    ['AllAddressesExample', '*']
                  ].map(([key, value]) => ({
                    label: this.$t(`SecurityLoginLimitLayout.${key}`),
                    value
                  })),
                  placeholder: this.$t('IP'),
                  emptySearchText: this.$t('SecurityLoginLimitLayout.NoMatchingIPs'),
                  unique: true,
                  itemKey: getIPRuleKey,
                  itemValidator: (value) =>
                    Array.from(value).length <= 1024 &&
                    !/[\u0000\uD800-\uDFFF]/u.test(value) &&
                    isValidIPRule(value),
                  addDisabledReason: this.$t('SecurityLoginLimitLayout.AddIPHelp')
                }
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
