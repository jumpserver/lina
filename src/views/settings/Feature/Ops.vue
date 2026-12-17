<template>
  <SettingsForm
    layout="custom"
    ref="settingsForm"
    url="/api/v1/settings/setting/?category=ops"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :can-submit="$hasPerm('settings.change_ops')"
    :has-detail-in-msg="false"
    :after-get-remote-meta="setListTitle"
    :after-save="syncPublicSettings"
  />
</template>

<script>
import { h, shallowRef } from 'vue'
import { SettingsCountLink, SettingsForm, SettingsListEditor } from '@/components/Settings'
import * as _ from 'lodash-es'

export default {
  name: 'OpsSettings',
  components: { SettingsForm },
  data() {
    const editor = shallowRef(null)
    const text = (key) => this.$t(`JobCenterSettings.${key}`)
    const switchField = {
      type: 'switch',
      attrs: { class: 'settings-row--switch' },
      helpTextAsTip: false,
      helpTextAsPlaceholder: false
    }
    return {
      fields: [
        [
          'JobCenterSettings.Execution',
          ['SECURITY_COMMAND_EXECUTION', 'ANSIBLE_DOCKER_ENABLED'],
          { subgroup: true, description: 'JobCenterSettings.ExecutionHelp' }
        ],
        [
          'JobCenterSettings.Restrictions',
          ['SECURITY_COMMAND_BLACKLIST'],
          { subgroup: true, description: 'JobCenterSettings.RestrictionsHelp' }
        ]
      ],
      fieldsMeta: {
        SECURITY_COMMAND_EXECUTION: {
          ...switchField,
          label: text('Enable'),
          helpText: text('EnableHelp')
        },
        ANSIBLE_DOCKER_ENABLED: {
          ...switchField,
          helpSummary: text('IsolationHelp'),
          el: { beforeChange: this.confirmLocalExecution }
        },
        SECURITY_COMMAND_BLACKLIST: {
          component: SettingsListEditor,
          type: 'settings-list-editor',
          attrs: { class: 'settings-row--action' },
          helpText: '',
          helpTextAsTip: false,
          helpTextAsPlaceholder: false,
          helpTextFormatter: () =>
            h(SettingsCountLink, {
              messageKey: 'JobCenterSettings.BlocklistHelp',
              count: editor.value?.value?.length ?? '—',
              actionLabel: `${this.$t('SettingsForm.Manage')} ${editor.value?.title || ''}`,
              disabled: !editor.value || editor.value.isDisabled,
              onOpen: () => editor.value?.openEditor()
            }),
          el: {
            ref: (control) => (editor.value = control),
            field: 'SECURITY_COMMAND_BLACKLIST',
            title: '',
            description: text('EntryHelp'),
            placeholder: this.$t('Command'),
            saveImmediately: true,
            pagination: true,
            unique: true,
            batchActionType: 'danger',
            selectionTone: 'danger',
            itemValidator: (value) =>
              !/[\s\u0000\uD800-\uDFFF]/u.test(value) && Array.from(value).length <= 1024,
            addDisabledReason: text('InvalidEntry')
          }
        }
      }
    }
  },
  methods: {
    async confirmLocalExecution() {
      if (!this.$refs.settingsForm.getValues().ANSIBLE_DOCKER_ENABLED) return true
      try {
        await this.$confirm(
          this.$t('JobCenterSettings.LocalExecutionWarning'),
          this.$t('JobCenterSettings.DisableIsolation'),
          {
            type: 'warning',
            confirmButtonText: this.$t('Confirm'),
            cancelButtonText: this.$t('Cancel')
          }
        )
        return true
      } catch {
        return false
      }
    },
    setListTitle(meta) {
      const list = meta.SECURITY_COMMAND_BLACKLIST
      if (list) {
        this.fieldsMeta.SECURITY_COMMAND_BLACKLIST.el.title = list.label
        list.help_text = ''
      }
    },
    syncPublicSettings(saved, changes) {
      const current = this.$store.getters.publicSettings
      const keys = Object.keys(changes).filter((name) => Object.hasOwn(current, name))
      if (keys.length) {
        this.$store.commit('settings/SET_PUBLIC_SETTINGS', {
          ...current,
          ..._.pick({ ...changes, ...saved }, keys)
        })
      }
    }
  }
}
</script>
