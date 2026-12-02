<template>
  <div>
    <el-button class="settings-manage-button" :disabled="disabled" @click="visible = true">
      {{ $t('SettingsForm.Manage') }}
    </el-button>
    <SettingsFormDialog
      v-model:visible="visible"
      :title="$t('EmailSettings.Content')"
      :disabled="disabled"
      :form-config="config"
    />
  </div>
</template>

<script>
import { SettingsFormDialog, SettingsInput } from '@/components/Settings'
import rules from '@/components/Form/DataForm/rules'
import { textField } from './config'

export default {
  name: 'EmailTemplate',
  inheritAttrs: false,
  components: { SettingsFormDialog },
  props: { disabled: Boolean },
  data() {
    const text = (key) => this.$t(`EmailSettings.${key}`)
    const input = (label, max, extra = {}) =>
      textField(this.$t, text(label), max, {
        component: SettingsInput,
        attrs: { class: 'settings-row--wide' },
        helpText: '',
        helpTextAsTip: false,
        helpTextAsPlaceholder: false,
        ...extra
      })
    return {
      visible: false,
      config: {
        url: '/api/v1/settings/setting/?category=email_content',
        fields: [
          'EMAIL_SUBJECT_PREFIX',
          'EMAIL_CUSTOM_USER_CREATED_SUBJECT',
          'EMAIL_CUSTOM_USER_CREATED_HONORIFIC',
          'EMAIL_CUSTOM_USER_CREATED_BODY'
        ],
        fieldsMeta: {
          EMAIL_SUBJECT_PREFIX: input('SubjectPrefix', 1024, {
            helpText: text('SubjectPrefixHelp'),
            rules: [rules.Required, ...textField(this.$t, '', 1024).rules]
          }),
          EMAIL_CUSTOM_USER_CREATED_SUBJECT: input('Subject', 1024, {
            helpText: text('SubjectHelp')
          }),
          EMAIL_CUSTOM_USER_CREATED_HONORIFIC: input('Greeting', 1024, {
            helpText: text('GreetingHelp')
          }),
          EMAIL_CUSTOM_USER_CREATED_BODY: input('Body', 4096, {
            trim: false,
            el: { type: 'textarea', autosize: { minRows: 4, maxRows: 8 } },
            helpText: this.$t('EmailSettings.Variables', {
              variables: '{username}, {name}, {email}'
            })
          })
        }
      }
    }
  },
  deactivated() {
    this.visible = false
  }
}
</script>
