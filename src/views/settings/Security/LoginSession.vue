<template>
  <SettingsForm v-bind="config" />
</template>

<script>
import { SettingsForm, createSettingsNumberField } from '@/components/Settings'
import { refreshWebSessionLock } from '@/composables/useWebSessionLock'

export default {
  name: 'LoginSessionSecurity',
  components: { SettingsForm },
  data() {
    const text = (key) => this.$t(`SecurityLoginSessionLayout.${key}`)
    const numberField = (label, min, max, unit) => ({
      ...createSettingsNumberField(
        { min, max, unit },
        this.$t('SettingsForm.IntegerRange', { min, max })
      ),
      label: text(label)
    })
    const switches = {
      SESSION_EXPIRE_AT_BROWSER_CLOSE: 'BrowserClose',
      SESSION_RENEW_ON_REQUEST: 'RenewOnRequest',
      SECURITY_CLIENT_REAUTH_ON_EXIT: 'ClientExit'
    }
    const config = {
      url: '/api/v1/settings/setting/?category=security_session',
      hasDetailInMsg: false,
      columnCount: 2,
      fields: [
        [
          'PersonalSecurity.Web',
          [
            'SESSION_EXPIRE_AT_BROWSER_CLOSE',
            'SESSION_COOKIE_AGE',
            'SESSION_RENEW_ON_REQUEST',
            'SECURITY_WEB_IDLE_LOCK_TIME'
          ],
          { subgroup: true, description: 'SecurityLoginSessionLayout.WebHelp' }
        ],
        [
          'PersonalSecurity.Client',
          [
            'SECURITY_CLIENT_REAUTH_ON_EXIT',
            'SECURITY_CLIENT_MAX_SESSION_TIME',
            'SECURITY_CLIENT_IDLE_LOCK_TIME'
          ],
          { subgroup: true, description: 'SecurityLoginSessionLayout.ClientHelp', column: 1 }
        ]
      ],
      dividers: ['SECURITY_WEB_IDLE_LOCK_TIME', 'SECURITY_CLIENT_IDLE_LOCK_TIME'],
      numericFields: [
        'SESSION_COOKIE_AGE',
        'SECURITY_WEB_IDLE_LOCK_TIME',
        'SECURITY_CLIENT_MAX_SESSION_TIME',
        'SECURITY_CLIENT_IDLE_LOCK_TIME'
      ],
      initial: {
        SESSION_EXPIRE_AT_BROWSER_CLOSE: false,
        SESSION_COOKIE_AGE: 86400,
        SESSION_RENEW_ON_REQUEST: false,
        SECURITY_WEB_IDLE_LOCK_TIME: 15,
        SECURITY_CLIENT_REAUTH_ON_EXIT: false,
        SECURITY_CLIENT_MAX_SESSION_TIME: 0,
        SECURITY_CLIENT_IDLE_LOCK_TIME: 15
      },
      fieldsMeta: {
        SESSION_EXPIRE_AT_BROWSER_CLOSE: {
          helpText: text('BrowserCloseSummary'),
          helpDetails: text('BrowserCloseDetails')
        },
        SESSION_RENEW_ON_REQUEST: {
          helpText: text('RenewOnRequestSummary'),
          helpDetails: text('RenewOnRequestDetails')
        },
        SESSION_COOKIE_AGE: {
          ...numberField('WebLifetime', 300, 31536000, this.$t('SecurityAuthLayout.Seconds')),
          helpText: text('WebLifetimeSummary'),
          helpDetails: text('WebLifetimeDetails')
        },
        SECURITY_WEB_IDLE_LOCK_TIME: {
          ...numberField('IdleLock', 0, 99999, this.$t('Minutes')),
          helpText: text('WebIdleSummary'),
          helpDetails: text('WebIdleDetails')
        },
        SECURITY_CLIENT_MAX_SESSION_TIME: {
          ...numberField('ClientLifetime', 0, 99999, this.$t('Minutes')),
          helpText: text('ClientLifetimeSummary'),
          helpDetails: text('ClientLifetimeDetails')
        },
        SECURITY_CLIENT_IDLE_LOCK_TIME: {
          ...numberField('IdleLock', 0, 99999, this.$t('Minutes')),
          helpText: text('ClientIdleSummary'),
          helpDetails: text('ClientIdleHelp')
        }
      },
      // Keep the shared save baseline and refresh the active login's lock policy
      // without remounting the settings form or replacing any in-flight edits.
      afterSave: () => {
        void refreshWebSessionLock().catch(() => {})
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
