<template>
  <Page>
    <SettingsForm
      layout="custom"
      :url="manage ? '/api/v1/settings/setting/?category=tool' : ''"
      :need-get-object-detail="manage"
      :remote-fields-meta="manage ? null : {}"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :has-detail-in-msg="false"
      :can-submit="manage || $hasPerm('rbac.view_systemtools')"
      :after-save="syncPublicSettings"
      @form-ready="showLinkedTool"
    />
  </Page>
</template>

<script>
import { markRaw } from 'vue'
import { SettingsForm } from '@/components/Settings'
import { Page } from '@/layout/components'
import { tools } from './config'
import ServerTime from './ServerTime.vue'
import ToolDialog from './ToolDialog.vue'

export default {
  name: 'SystemTools',
  components: { Page, SettingsForm },
  data() {
    const manage = this.$route.name === 'Tools' && this.$hasPerm('settings.change_systemtools')
    const fields = []
    const fieldsMeta = {}
    if (manage) {
      fields.push(['Basic', ['TOOL_USER_ENABLED'], { subgroup: true }])
      fieldsMeta.TOOL_USER_ENABLED = {
        type: 'switch',
        attrs: { class: 'settings-row--switch' },
        label: this.$t('ToolSettings.Enable'),
        helpText: this.$t('ToolSettings.EnableHelp', {
          workbench: this.$t('Workbench'),
          more: this.$t('MenuMore'),
          tools: this.$t('SystemTools')
        }),
        helpDetails: this.$t('ToolSettings.EnableDetails'),
        helpTextAsTip: false,
        helpTextAsPlaceholder: false
      }
    }
    const rows = tools.map((tool) => {
      const key = 'ToolSettings.' + tool.name
      const field = 'tool_' + tool.type
      fieldsMeta[field] = {
        label: this.$t(key),
        helpText: this.$t(key + 'Help'),
        helpTextAsTip: false,
        helpTextAsPlaceholder: false,
        component: ToolDialog,
        el: { tool },
        persist: false
      }
      return field
    })
    fields.unshift([
      'ToolSettings.NetworkTools',
      rows,
      { subgroup: true, compact: true, headerExtra: markRaw(ServerTime) }
    ])
    return { manage, fields, fieldsMeta }
  },
  methods: {
    showLinkedTool() {
      // Links from the former tabbed page still lead to the requested tool.
      const tab = String(this.$route.query.tab || '').toLowerCase()
      if (!tools.some((tool) => tool.type === tab)) return
      requestAnimationFrame(() => {
        this.$el
          ?.querySelector('[data-setting-field="tool_' + tab + '"]')
          ?.scrollIntoView({ block: 'center' })
      })
    },
    syncPublicSettings(saved, changes) {
      this.$store.commit('settings/SET_PUBLIC_SETTINGS', {
        ...this.$store.getters.publicSettings,
        TOOL_USER_ENABLED: saved?.TOOL_USER_ENABLED ?? changes.TOOL_USER_ENABLED
      })
    }
  }
}
</script>
