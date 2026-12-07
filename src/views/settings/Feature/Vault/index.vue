<template>
  <SettingsFormPanel alignment="start" :max-width="1000" :control-width="440">
    <SettingsForm
      :url="settingsUrl"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :can-submit="$hasPerm('settings.change_vault')"
      :after-get-form-value="loadDraft"
      :perform-submit="save"
      :numeric-fields="['HISTORY_ACCOUNT_CLEAN_LIMIT', 'VAULT_OPENBAO_TIMEOUT']"
      :encrypted-fields="[]"
      :has-detail-in-msg="false"
      save-mode="manual"
      submit-visible-fields-only
    >
      <template v-if="provider" #form-actions>
        <VaultActions />
      </template>
    </SettingsForm>
  </SettingsFormPanel>
</template>

<script>
import { useId } from 'vue'
import {
  createSettingsNumberField,
  SettingsCertificateInput,
  SettingsSelect,
  SettingsForm,
  SettingsFormPanel,
  SettingsInput,
  SettingsRadioGroup
} from '@/components/Settings'
import { encryptPassword } from '@/utils/secure'
import VaultActions from './VaultActions.vue'
import {
  certificateField,
  getProvider,
  providerOptions,
  readDraft,
  settingsUrl,
  toPayload
} from './config'

export default {
  name: 'VaultSettings',
  components: { SettingsForm, SettingsFormPanel, VaultActions },
  setup() {
    return { enabledId: useId() }
  },
  data() {
    return { enabled: false, backend: '', settingsUrl }
  },
  computed: {
    provider() {
      return this.enabled ? getProvider(this.backend) : null
    },
    fields() {
      const sections = [
        {
          id: 'basic',
          title: 'Basic',
          fields: ['VAULT_ENABLED', 'VAULT_BACKEND', 'HISTORY_ACCOUNT_CLEAN_LIMIT']
        }
      ]
      if (this.provider) {
        sections.push({
          id: 'connection',
          title: 'AccountStorageSettings.Connection',
          fields: this.provider.fields
        })
      }
      return [
        [
          '',
          sections.flatMap((s) => s.fields),
          { subgroup: true, compact: true, formCard: true, formSections: sections }
        ]
      ]
    },
    fieldsMeta() {
      const text = (key) => this.$t('AccountStorageSettings.' + key)
      const number = (min, max, unit) =>
        createSettingsNumberField(
          { min, max, unit, showControls: false },
          this.$t('SettingsForm.IntegerRange', { min, max })
        )
      const meta = {
        VAULT_ENABLED: {
          type: 'checkbox',
          disabled: true,
          persist: false,
          attrs: {
            class: 'settings-row--inline-checkbox settings-row--status-checkbox',
            for: this.enabledId
          },
          el: { id: this.enabledId },
          label: text('ExternalStorage'),
          helpText: text('ManagedInConfig'),
          helpDetails: [text('EnableSteps'), text('DisableSteps')]
            .map((line) => `<p>${line}</p>`)
            .join('')
        },
        VAULT_BACKEND: {
          component: SettingsSelect,
          type: 'select',
          persist: false,
          label: text('ServiceType'),
          el: {
            class: 'vault-service-type',
            options: providerOptions,
            clearable: false,
            popperClass: 'vault-service-type-options'
          },
          helpText: text('ServiceTypeHelp'),
          helpDetails: this.$t('AccountStorageSettings.ServiceTypeValues', {
            values: providerOptions
              .map(({ value, label }) => `${value} (${label})`)
              .join(/^(zh|ja)(?:[-_]|$)/i.test(this.$i18n.locale) ? '、' : ', ')
          }),
          hidden: () => !this.enabled
        },
        HISTORY_ACCOUNT_CLEAN_LIMIT: {
          ...number(1, 999),
          label: text('RecordLimit'),
          helpText: text(this.enabled ? 'RecordHelp' : 'LocalRecordHelp'),
          helpDetails: text('RecordDetails')
        }
      }
      if (this.provider) {
        for (const name of this.provider.fields) {
          meta[name] = { component: SettingsInput, el: { type: 'text' } }
        }
        meta[this.provider.secret] = {
          component: SettingsInput,
          trim: false,
          el: { type: 'password', showPassword: true, autocomplete: 'new-password' },
          helpText: text('SecretHelp')
        }
        if (this.backend === 'openbao') {
          meta.VAULT_OPENBAO_ADDR.helpText = text('AddressHelp')
          meta.VAULT_OPENBAO_MOUNT_POINT.helpText = text('MountHelp')
          meta.VAULT_OPENBAO_TIMEOUT = number(1, 120, this.$t('SecurityAuthLayout.Seconds'))
          const verification = [
            { value: true, label: text('VerificationOn') },
            { value: false, label: text('VerificationOff') }
          ]
          meta.VAULT_OPENBAO_VERIFY_TLS = {
            component: SettingsRadioGroup,
            type: 'radio-group',
            label: text('Verification'),
            options: verification,
            el: { inline: true, options: verification }
          }
          meta[certificateField] = {
            component: SettingsCertificateInput,
            type: 'certificate',
            attrs: { class: 'settings-row--wide' },
            label: this.$t('CACertificate'),
            hidden: (values) => !values.VAULT_OPENBAO_VERIFY_TLS,
            helpText: '',
            validateOnChange: false,
            rules: [
              {
                trigger: 'submit',
                validator: (_rule, value, done) =>
                  done(
                    value?.invalid || (value?.content && !value.summary?.certificates?.length)
                      ? new Error(this.$t('SettingsCertificate.ValidRequired'))
                      : undefined
                  )
              }
            ],
            el: {
              field: certificateField,
              label: this.$t('CACertificate'),
              description: text('CertificateHelp'),
              preview: (content, filename) =>
                this.$axios.post(
                  '/api/v1/settings/vault/certificate/preview/',
                  {
                    content: encryptPassword(content),
                    filename
                  },
                  { disableFlashErrorMsg: true }
                )
            }
          }
        }
      }
      for (const value of Object.values(meta)) {
        value.helpTextAsTip = false
        value.helpTextAsPlaceholder = false
      }
      return meta
    }
  },
  methods: {
    loadDraft(response) {
      this.enabled = response.VAULT_ENABLED
      this.backend = response.VAULT_BACKEND
      return readDraft(response, this.provider)
    },
    async save(changes) {
      const response = await this.$axios.patch(settingsUrl, toPayload(changes, this.provider))
      return readDraft(response, this.provider)
    }
  }
}
</script>

<style>
/* The menu lists deployment choices for reference. Keep the standard option contrast. */
.el-form .el-form-item__content .vault-service-type .el-select__wrapper,
.el-form .el-form-item__content .vault-service-type .el-select__wrapper *,
.vault-service-type-options .el-select-dropdown__item.is-disabled {
  cursor: not-allowed;
}
.vault-service-type-options .el-select-dropdown__item.is-disabled {
  color: var(--color-text-primary, var(--el-text-color-primary));
}
.vault-service-type-options .el-select-dropdown__item.is-disabled:hover {
  background-color: var(--el-fill-color-light);
}
</style>
