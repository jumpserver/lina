<template>
  <SettingsFormPanel alignment="start" :max-width="1000">
    <SettingsForm
      layout="custom"
      :url="settingsUrl"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :can-submit="$hasPerm('settings.change_vault')"
      :after-get-form-value="loadDraft"
      :after-get-remote-meta="applyMeta"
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
  SettingsSelect,
  SettingsForm,
  SettingsFormPanel,
  SettingsInput,
  SettingsPasswordInput,
  SettingsRadioGroup
} from '@/components/Settings'
import { createSettingsSecrets } from '@/components/Settings/secrets'
import { openBaoCertificate } from '../openBaoCertificate'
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
    return {
      enabled: false,
      backend: '',
      settingsUrl,
      secrets: createSettingsSecrets('vault', this.$t)
    }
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
          helpDetails: text('RecordDetails'),
          hidden: () => !this.enabled
        }
      }
      if (this.provider) {
        for (const name of this.provider.fields) {
          meta[name] = {
            component: SettingsInput,
            attrs: { class: 'settings-row--bounded' },
            el: { type: 'text' }
          }
        }
        meta[this.provider.secret] = {
          component: SettingsPasswordInput,
          attrs: { class: 'settings-row--bounded' },
          trim: false,
          el: this.secretProps(this.$t('SecretKey')),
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
          meta[certificateField] = openBaoCertificate(this.$t, certificateField, {
            active: (form) => form.VAULT_OPENBAO_VERIFY_TLS
          })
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
    secretProps(label) {
      return {
        ...this.secrets.props(this.provider.secret, label),
        clearHelp: this.$t('AccountStorageSettings.ClearCredentialHelp')
      }
    },
    applyMeta(remote) {
      const field = this.provider?.secret
      if (field && remote[field]?.label) {
        this.fieldsMeta[field].el = this.secretProps(remote[field].label)
      }
    },
    readSettings(response) {
      const fields = this.provider ? [this.provider.secret] : []
      return readDraft(this.secrets.read(response, fields), this.provider)
    },
    loadDraft(response) {
      this.enabled = response.VAULT_ENABLED
      this.backend = response.VAULT_BACKEND
      return this.readSettings(response)
    },
    async save(changes) {
      const response = await this.$axios.patch(settingsUrl, toPayload(changes, this.provider))
      return this.readSettings(response)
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
