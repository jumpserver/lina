<template>
  <SettingsForm
    ref="settingsForm"
    layout="custom"
    url="/api/v1/settings/setting/?category=mcp"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :dividers="['MCP_DCR_ENABLED']"
    :can-submit="$hasPerm('settings.change_auth')"
    :has-detail-in-msg="false"
    :after-save="syncPublicSettings"
  />
</template>

<script>
import { SettingsForm, SettingsInput } from '@/components/Settings'

const urlMaxLength = 512

export default {
  name: 'MCP',
  components: { SettingsForm },
  data() {
    const field = (label, summary, details) => ({
      label: this.$t(label),
      helpText: this.$t(summary),
      helpDetails: this.$t(details),
      helpTextAsTip: false,
      helpTextAsPlaceholder: false
    })
    const toggle = { type: 'switch', attrs: { class: 'settings-row--switch' } }
    return {
      fields: [
        [
          'MCPSettings.Title',
          ['MCP_ENABLED', 'MCP_PUBLIC_URL', 'MCP_DCR_ENABLED'],
          { subgroup: true, description: 'MCPSettings.Description' }
        ]
      ],
      fieldsMeta: {
        MCP_ENABLED: {
          ...toggle,
          ...field('MCPEnabled', 'MCPEnabledHelp', 'MCPSettings.EnabledDetails'),
          el: { beforeChange: this.beforeToggleAccess },
          on: {
            change: ([enabled]) => {
              if (!enabled) this.$refs.settingsForm.clearFieldErrors(['MCP_PUBLIC_URL'])
            }
          }
        },
        MCP_PUBLIC_URL: {
          ...field('MCPPublicURL', 'MCPPublicURLHelp', 'MCPSettings.URLDetails'),
          component: SettingsInput,
          labelIcon: 'Link',
          required: (form) => !!form.MCP_ENABLED,
          el: {
            type: 'url',
            placeholder: 'https://example.com/koko/mcp',
            maxlength: urlMaxLength,
            style: { '--settings-control-width': '330px' }
          },
          rules: [
            { trigger: 'blur', validator: this.validateAccessURL },
            {
              trigger: 'blur',
              max: urlMaxLength,
              message: this.$t('SettingsForm.MaxLength', { max: urlMaxLength })
            }
          ]
        },
        MCP_DCR_ENABLED: {
          ...toggle,
          ...field('MCPAllowRegistration', 'MCPRegistrationHelp', 'MCPSettings.RegistrationDetails')
        }
      }
    }
  },
  methods: {
    async beforeToggleAccess() {
      const form = this.$refs.settingsForm
      if (form.getValues().MCP_ENABLED) return true
      // Wait for a typed URL to save before enabling the endpoint.
      if (!(await form.waitForSavedField('MCP_PUBLIC_URL'))) return false
      if (form.getValues().MCP_PUBLIC_URL?.trim()) return true

      // Save both fields together. The confirmed values update the switch as well.
      try {
        await form.saveFields({
          MCP_PUBLIC_URL: window.location.origin + '/koko/mcp',
          MCP_ENABLED: true
        })
      } catch (error) {
        form.onPerformError(error, form.method, form)
      }
      return false
    },
    validateAccessURL(_rule, value, done) {
      if (!value?.trim() && this.$refs.settingsForm?.getValues().MCP_ENABLED) {
        return done(new Error(this.$t('MCPSettings.DisableBeforeClearing')))
      }
      done()
    },
    syncPublicSettings(saved, changes) {
      const settings = { ...this.$store.getters.publicSettings }
      for (const key of Object.keys(changes)) {
        settings[key] = saved?.[key] ?? changes[key]
      }
      this.$store.commit('settings/SET_PUBLIC_SETTINGS', settings)
    }
  }
}
</script>
