<template>
  <SettingsForm
    url="/api/v1/settings/setting/?category=virtualapp"
    layout="custom"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :can-submit="$hasPerm('settings.change_virtualapp')"
    :has-detail-in-msg="false"
    :after-save="syncPublicSettings"
  />
</template>

<script>
import { SettingsForm } from '@/components/Settings'

export default {
  name: 'VirtualAppSettings',
  components: { SettingsForm },
  data() {
    return {
      fields: [
        [
          'VirtualApps',
          ['VIRTUAL_APP_ENABLED'],
          {
            subgroup: true,
            description: 'VirtualAppSettings.Description'
          }
        ]
      ],
      fieldsMeta: {
        VIRTUAL_APP_ENABLED: {
          type: 'switch',
          attrs: { class: 'settings-row--switch' },
          label: this.$t('VirtualAppSettings.Enable'),
          helpText: this.$t('VirtualAppSettings.EnableHelp', {
            apps: this.$t('VirtualApp'),
            providers: this.$t('AppProvider')
          }),
          helpTextAsTip: false,
          helpTextAsPlaceholder: false
        }
      }
    }
  },
  methods: {
    syncPublicSettings(saved, changes) {
      this.$store.commit('settings/SET_PUBLIC_SETTINGS', {
        ...this.$store.getters.publicSettings,
        VIRTUAL_APP_ENABLED: saved?.VIRTUAL_APP_ENABLED ?? changes.VIRTUAL_APP_ENABLED
      })
    }
  }
}
</script>
