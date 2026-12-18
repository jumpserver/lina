<template>
  <SettingsForm
    url="/api/v1/settings/setting/?category=basic"
    save-mode="manual"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :can-submit="$hasPerm('settings.change_basic')"
    :after-save="updateHelpLinks"
  />
</template>

<script>
import { SettingsForm, SettingsInput } from '@/components/Settings'
import SiteUrlInput from './SiteUrlInput.vue'

const helpLinks = ['HELP_DOCUMENT_URL', 'HELP_SUPPORT_URL']
// Top bar Help menu items opened by each link.
const helpMenuItems = { HELP_DOCUMENT_URL: 'Docs', HELP_SUPPORT_URL: 'Support' }

export default {
  name: 'Basic',
  components: { SettingsForm },
  data() {
    const formSections = [
      { id: 'site', title: 'SiteInfo', fields: ['SITE_URL'] },
      { id: 'navigation', title: 'HelpMenu', fields: helpLinks }
    ]
    const fields = formSections.flatMap((section) => section.fields)
    const fieldsMeta = Object.fromEntries(
      fields.map((name) => [
        name,
        {
          component: SettingsInput,
          attrs: { class: 'settings-row--bounded' },
          el: { type: 'url', inlineEdit: true },
          helpTextAsTip: false,
          helpTextAsPlaceholder: false
        }
      ])
    )
    fieldsMeta.SITE_URL.component = SiteUrlInput
    fieldsMeta.SITE_URL.required = true
    fieldsMeta.SITE_URL.helpText = this.$t('SiteUrlHelp')
    fieldsMeta.SITE_URL.helpDetails = this.$t('SiteURLTip')
    for (const name of helpLinks) {
      const menu = `${this.$t('Help')} → ${this.$t(helpMenuItems[name])}`
      fieldsMeta[name].helpText = this.$t('HelpMenuLinkHelp', { menu })
    }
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
