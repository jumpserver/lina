<template>
  <SettingsFormPanel alignment="start" :max-width="1000" :control-width="440">
    <SettingsForm
      ref="settingsForm"
      :url="url"
      save-mode="manual"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :after-get-remote-meta="useAnnouncementMetadata"
      :after-get-form-value="loadAnnouncement"
      :perform-submit="saveAnnouncement"
      :can-submit="$hasPerm('settings.change_announcement')"
    />
  </SettingsFormPanel>
</template>

<script>
import { useId } from 'vue'
import { SettingsForm, SettingsFormPanel, SettingsInput } from '@/components/Settings'
import AnnouncementContentEditor from './AnnouncementContentEditor.vue'

const contentFields = ['SUBJECT', 'CONTENT', 'LINK']
const dateFields = ['DATE_START', 'DATE_END']
const announcementFields = [...contentFields, ...dateFields]

// Core returns display-formatted dates on GET and ISO dates after a write.
function toPickerDate(value) {
  if (!value) return null
  const iso = value.replace(
    /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/,
    '$1-$2-$3T$4$5:$6'
  )
  return new Date(iso)
}

function editableAnnouncement(announcement) {
  return {
    SUBJECT: announcement.SUBJECT ?? '',
    CONTENT: announcement.CONTENT ?? '',
    LINK: announcement.LINK ?? '',
    DATE_START: toPickerDate(announcement.DATE_START),
    DATE_END: toPickerDate(announcement.DATE_END)
  }
}

export default {
  name: 'Announcement',
  components: { SettingsForm, SettingsFormPanel },
  setup() {
    return { enabledId: useId() }
  },
  data() {
    const sections = [
      { id: 'announcement-basic', title: 'Basic', fields: ['ANNOUNCEMENT_ENABLED'] },
      { id: 'announcement-content', title: 'AnnouncementSettings.Content', fields: contentFields },
      { id: 'announcement-schedule', title: 'AnnouncementSettings.Schedule', fields: dateFields }
    ]
    const fields = sections.flatMap((section) => section.fields)
    const requiredText = {
      required: true,
      rules: [
        {
          trigger: 'blur',
          validator: (_rule, value, done) => {
            // A fresh installation has no content. It must still be possible to turn it off.
            const draft = this.$refs.settingsForm.getValues()
            const writingContent =
              draft.ANNOUNCEMENT_ENABLED ||
              !_.isEqual(
                _.pick(draft, announcementFields),
                editableAnnouncement(this.savedAnnouncement)
              )
            done(
              writingContent && !value?.trim()
                ? new Error(this.$t('FieldRequiredError'))
                : undefined
            )
          }
        }
      ]
    }
    const fieldsMeta = {
      ANNOUNCEMENT_ENABLED: {
        type: 'checkbox',
        label: this.$t('AnnouncementSettings.Enable'),
        attrs: { class: 'settings-row--inline-checkbox', for: this.enabledId },
        el: { id: this.enabledId }
      },
      SUBJECT: {
        ...requiredText,
        component: SettingsInput,
        el: { type: 'text', inlineEdit: true }
      },
      CONTENT: {
        ...requiredText,
        component: AnnouncementContentEditor,
        trim: false,
        attrs: { showMessage: false }
      },
      LINK: {
        component: SettingsInput,
        labelIcon: 'Link',
        el: { type: 'url', inlineEdit: true }
      },
      DATE_START: { el: { type: 'datetime', clearable: false } },
      DATE_END: { el: { type: 'datetime', clearable: false } }
    }
    return {
      url: '/api/v1/settings/setting/?category=announcement',
      savedAnnouncement: {},
      fieldsMeta,
      fields: [
        ['', fields, { subgroup: true, compact: true, formCard: true, formSections: sections }]
      ]
    }
  },
  methods: {
    useAnnouncementMetadata(meta) {
      const children = meta.ANNOUNCEMENT?.children || {}
      Object.assign(meta, _.pick(children, announcementFields))
      const limit = children.SUBJECT?.max_length
      if (limit) {
        this.fieldsMeta.SUBJECT.el.maxlength = limit
        this.fieldsMeta.SUBJECT.rules = [
          this.fieldsMeta.SUBJECT.rules[0],
          {
            max: limit,
            trigger: 'blur',
            message: this.$t('SettingsForm.MaxLength', { max: limit })
          }
        ]
      }
    },
    loadAnnouncement(settings) {
      this.savedAnnouncement = settings.ANNOUNCEMENT || {}
      return {
        ANNOUNCEMENT_ENABLED: settings.ANNOUNCEMENT_ENABLED,
        ...editableAnnouncement(this.savedAnnouncement)
      }
    },
    async saveAnnouncement(changes) {
      const payload = _.pick(changes, ['ANNOUNCEMENT_ENABLED'])
      const edits = _.pick(changes, announcementFields)
      if (Object.keys(edits).length) {
        // Core replaces this setting as one document and assigns a new announcement ID.
        payload.ANNOUNCEMENT = { ..._.pick(this.savedAnnouncement, announcementFields), ...edits }
      }
      let saved
      try {
        saved = await this.$axios.patch(this.url, payload)
      } catch (error) {
        const errors = error.response?.data
        if (_.isPlainObject(errors?.ANNOUNCEMENT)) {
          error.response.data = { ..._.omit(errors, 'ANNOUNCEMENT'), ...errors.ANNOUNCEMENT }
        }
        throw error
      }
      const confirmed = _.pick(saved, Object.keys(payload))
      this.$store.commit('settings/SET_PUBLIC_SETTINGS', {
        ...this.$store.getters.publicSettings,
        ...confirmed
      })
      if (Object.hasOwn(confirmed, 'ANNOUNCEMENT')) {
        this.savedAnnouncement = confirmed.ANNOUNCEMENT
      }
      return {
        ..._.pick(confirmed, 'ANNOUNCEMENT_ENABLED'),
        ...editableAnnouncement(this.savedAnnouncement)
      }
    }
  }
}
</script>
