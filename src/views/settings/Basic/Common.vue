<template>
  <SettingsFormPanel alignment="start" :max-width="1000" :control-width="440">
    <SettingsForm
      url="/api/v1/settings/setting/?category=basic"
      save-mode="manual"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :can-submit="$hasPerm('settings.change_basic')"
      :after-save="updateHelpLinks"
    />
  </SettingsFormPanel>
</template>

<script>
import { SettingsForm, SettingsFormPanel, SettingsInput } from '@/components/Settings'
import SiteUrlInput from './SiteUrlInput.vue'

const helpLinks = ['HELP_DOCUMENT_URL', 'HELP_SUPPORT_URL']

export default {
  name: 'Basic',
  components: { SettingsForm, SettingsFormPanel },
  data() {
    const formSections = [
      { id: 'site', title: 'SiteInfo', fields: ['SITE_URL'] },
      { id: 'navigation', title: 'NavHelp', fields: helpLinks }
    ]
    const fields = formSections.flatMap((section) => section.fields)
    const urlInput = { type: 'url', inlineEdit: true }
    const navigationField = {
      labelIcon: 'Link',
      el: { ...urlInput, style: { '--settings-control-width': '560px' } }
    }
    const fieldsMeta = Object.fromEntries(
      fields.map((name) => [
        name,
        {
          component: SettingsInput,
          ...(helpLinks.includes(name) ? navigationField : { el: urlInput }),
          helpTextAsTip: false,
          helpTextAsPlaceholder: false
        }
      ])
    )
    fieldsMeta.SITE_URL.component = SiteUrlInput
    fieldsMeta.SITE_URL.required = true
    fieldsMeta.SITE_URL.helpDetails = this.$t('SiteURLTip')
    return {
      fields: [
        [
          '',
          fields,
          {
            subgroup: true,
            compact: true,
            formCard: true,
            formSections,
            restoreDefaultFields: helpLinks
          }
        ]
      ],
      fieldsMeta
    }
  },
  methods: {
    updateHelpLinks(saved, changes) {
      const updated = helpLinks.filter((field) => Object.hasOwn(changes, field))
      if (!updated.length) return
      const settings = { ...this.$store.getters.publicSettings }
      for (const field of updated) {
        settings[field] = Object.hasOwn(saved || {}, field) ? saved[field] : changes[field]
      }
      this.$store.commit('settings/SET_PUBLIC_SETTINGS', settings)
    }
  }
}
</script>
