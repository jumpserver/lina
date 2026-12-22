<template>
  <SettingsForm ref="settingsForm" v-bind="config" :can-submit="$hasPerm('settings.change_sms')" />
</template>

<script>
import { useId } from 'vue'
import { SettingsForm, SettingsSelect, createSettingsNumberField } from '@/components/Settings'
import { createSettingsSecrets } from '@/components/Settings/secrets'
import {
  createProviderFields,
  createSmsTestField,
  getProvider,
  providerIds,
  readDraft,
  toPayload
} from './providerConfig'

const settingsUrl = '/api/v1/settings/setting/?category=sms'

export default {
  name: 'SMS',
  components: { SettingsForm },
  setup() {
    return { enableCheckboxId: useId() }
  },
  data() {
    const secrets = createSettingsSecrets('sms', this.$t)
    const sections = [
      { id: 'sms-basic', title: 'SettingsForm.BasicSection', fields: ['SMS_ENABLED'] },
      { id: 'sms-service', title: 'SMSSettings.Title', fields: ['SMS_BACKEND', 'SMS_CODE_LENGTH'] }
    ]
    const dividers = []
    const initial = {}
    const fieldsMeta = {
      SMS_ENABLED: {
        type: 'checkbox',
        attrs: {
          class: 'settings-row--inline-checkbox',
          for: this.enableCheckboxId
        },
        label: this.$t('SMSSettings.Enable'),
        el: { id: this.enableCheckboxId },
        helpText: ''
      },
      SMS_BACKEND: {
        type: 'select',
        component: SettingsSelect,
        label: this.$t('SMSProvider'),
        required: true,
        rules: [
          { required: true, trigger: 'change', message: this.$t('SMSSettings.SelectProvider') }
        ],
        el: {
          ariaRequired: true,
          options: [],
          filterable: false,
          clearable: false,
          style: { minWidth: 'min(250px, 100%)' }
        }
      },
      SMS_CODE_LENGTH: {
        ...createSettingsNumberField(
          { min: 4, max: 16, unit: this.$t('SMSSettings.Digits'), showControls: false },
          this.$t('SettingsForm.IntegerRange', { min: 4, max: 16 })
        ),
        label: this.$t('SMSSettings.CodeLength'),
        helpText: this.$t('SMSSettings.CodeLengthHelp')
      },
      SMS_TEST_PHONE: createSmsTestField(this.$t)
    }

    for (const id of providerIds) {
      const provider = getProvider(id)
      const { template, fieldsMeta: providerMeta } = createProviderFields(id, this.$t, secrets)
      const names = Object.keys(providerMeta)
      if (provider.secret) initial[provider.secret] = ''
      sections.push({ id, title: provider.title, fields: names })
      Object.assign(fieldsMeta, providerMeta)
      if (template.length) {
        dividers.push({ field: template[0], title: 'SMSSettings.TemplateSection' })
      }
    }
    sections.push({ id: 'sms-test', title: 'SMSSettings.TestSection', fields: ['SMS_TEST_PHONE'] })
    const fields = sections.flatMap((section) => section.fields)
    for (const field of Object.values(fieldsMeta)) {
      field.helpTextAsTip = false
      field.helpTextAsPlaceholder = false
    }

    const secretFields = providerIds.map((id) => getProvider(id).secret).filter(Boolean)
    const readSettings = (data) => readDraft(secrets.read(data, secretFields))
    const config = {
      url: settingsUrl + '&providers=all',
      initial,
      hasDetailInMsg: false,
      saveMode: 'manual',
      submitVisibleFieldsOnly: true,
      numericFields: ['SMS_CODE_LENGTH', 'CMPP2_PORT'],
      fields: [
        ['', fields, { subgroup: true, compact: true, formCard: true, formSections: sections }]
      ],
      fieldsMeta,
      dividers,
      afterGetFormValue: readSettings,
      afterGetRemoteMeta: (meta) => {
        for (const field of secretFields) {
          if (meta[field]?.label) fieldsMeta[field].el = secrets.props(field, meta[field].label)
        }
        fieldsMeta.SMS_BACKEND.el.options = (meta.SMS_BACKEND?.choices || []).map((choice) => {
          const provider = getProvider(choice.value)
          return provider ? { ...choice, label: this.$t(provider.title) } : choice
        })
      },
      performSubmit: async (changes) => {
        const provider = getProvider(this.$refs.settingsForm.getValues().SMS_BACKEND)
        const payload = toPayload(changes, provider?.secret)
        const response = await this.$axios.patch(settingsUrl, payload)
        return readSettings(response)
      }
    }
    return { config }
  }
}
</script>

<style scoped>
:deep([data-setting-field='SMS_BACKEND'] > .el-form-item__label > span:first-child::after) {
  display: none;
}
</style>
