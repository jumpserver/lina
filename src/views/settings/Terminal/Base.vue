<template>
  <SettingsForm
    layout="custom"
    url="/api/v1/settings/setting/?category=terminal"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :numeric-fields="['TERMINAL_OFFLINE_NOTICE_INTERVAL_MINUTES']"
    :dividers="['TERMINAL_ASSET_LIST_SORT_BY']"
    :can-submit="$hasPerm('settings.change_terminal')"
    :has-detail-in-msg="false"
    :after-get-remote-meta="setChoiceOptions"
    :after-save="syncPublicSettings"
  />
</template>

<script>
import {
  SettingsForm,
  SettingsRadioGroup,
  SettingsSelect,
  createSettingsNumberField
} from '@/components/Settings'
import * as _ from 'lodash-es'

export default {
  name: 'TerminalBasicSettings',
  components: { SettingsForm },
  data() {
    const text = (key) => this.$t(`TerminalSettings.${key}`)
    const switchField = (key) => ({
      type: 'switch',
      attrs: { class: 'settings-row--switch' },
      label: text(key),
      helpText: text(`${key}Help`)
    })
    const licensedClient = (key) => ({
      ...switchField(key),
      hidden: () => !this.$store.getters.hasValidLicense,
      helpDetails: this.$t('TerminalSettings.EndpointHelp', { endpoints: this.$t('Endpoints') })
    })
    const assetSelect = (key) => ({
      type: 'select',
      component: SettingsSelect,
      label: text(key),
      el: { options: [], clearable: false, filterable: false }
    })
    const fieldsMeta = {
      SECURITY_SERVICE_ACCOUNT_REGISTRATION: {
        type: 'radio-group',
        component: SettingsRadioGroup,
        attrs: { class: 'settings-row--radio' },
        label: text('Policy'),
        helpText: '',
        el: { options: [] }
      },
      TERMINAL_OFFLINE_NOTICE_INTERVAL_MINUTES: {
        ...createSettingsNumberField(
          {
            min: 5,
            max: 10080,
            unit: this.$t('Minutes'),
            presets: [5, 15, 30, 60, 120, 360, 720, 1440],
            defaultOption: 60
          },
          this.$t('SettingsForm.IntegerRange', { min: 5, max: 10080 })
        ),
        label: this.$t('TerminalSettings.OfflineReminderInterval'),
        helpText: this.$t('TerminalSettings.OfflineReminderHelp')
      },
      TERMINAL_KOKO_SSH_ENABLED: switchField('SSH'),
      TERMINAL_RAZOR_ENABLED: licensedClient('RDP'),
      TERMINAL_MAGNUS_ENABLED: licensedClient('Database'),
      TERMINAL_PASSWORD_AUTH: switchField('Password'),
      TERMINAL_PUBLIC_KEY_AUTH: {
        ...switchField('PublicKey'),
        helpDetails: text('PublicKeyDetails')
      },
      TERMINAL_ASSET_LIST_SORT_BY: assetSelect('Sort'),
      TERMINAL_ASSET_LIST_PAGE_SIZE: {
        ...assetSelect('PageSize'),
        helpText: text('PageSizeHelp')
      }
    }
    for (const field of Object.values(fieldsMeta)) {
      field.helpTextAsTip = false
      field.helpTextAsPlaceholder = false
    }
    return {
      fieldsMeta,
      fields: [
        [
          'TerminalSettings.Registration',
          ['SECURITY_SERVICE_ACCOUNT_REGISTRATION'],
          { subgroup: true, description: 'TerminalSettings.RegistrationHelp' }
        ],
        [
          'SubscriptionSettings.ComponentHealthAlert',
          ['TERMINAL_OFFLINE_NOTICE_INTERVAL_MINUTES'],
          { subgroup: true }
        ],
        [
          'TerminalSettings.Clients',
          ['TERMINAL_KOKO_SSH_ENABLED', 'TERMINAL_RAZOR_ENABLED', 'TERMINAL_MAGNUS_ENABLED'],
          { subgroup: true, description: 'TerminalSettings.ClientsHelp' }
        ],
        [
          'TerminalSettings.Terminal',
          [
            'TERMINAL_PASSWORD_AUTH',
            'TERMINAL_PUBLIC_KEY_AUTH',
            'TERMINAL_ASSET_LIST_SORT_BY',
            'TERMINAL_ASSET_LIST_PAGE_SIZE'
          ],
          { subgroup: true, description: 'TerminalSettings.TerminalHelp', compact: true }
        ]
      ]
    }
  },
  methods: {
    setChoiceOptions(meta) {
      const choices = meta.SECURITY_SERVICE_ACCOUNT_REGISTRATION?.choices || []
      const keys = { auto: 'Automatic', true: 'Always', false: 'Disabled' }
      this.fieldsMeta.SECURITY_SERVICE_ACCOUNT_REGISTRATION.el.options = choices.map((option) => {
        const key = keys[option.value]
        if (!key) return option
        return {
          ...option,
          label: this.$t(`TerminalSettings.${key}`),
          description: this.$t(`TerminalSettings.${key}Help`)
        }
      })
      for (const name of ['TERMINAL_ASSET_LIST_SORT_BY', 'TERMINAL_ASSET_LIST_PAGE_SIZE']) {
        this.fieldsMeta[name].el.options = meta[name]?.choices || []
      }
    },
    syncPublicSettings(saved, changes) {
      const current = this.$store.getters.publicSettings
      const updated = Object.keys(changes).filter((name) => Object.hasOwn(current, name))
      if (updated.length) {
        this.$store.commit('settings/SET_PUBLIC_SETTINGS', {
          ...current,
          ..._.pick({ ...changes, ...saved }, updated)
        })
      }
    }
  }
}
</script>
