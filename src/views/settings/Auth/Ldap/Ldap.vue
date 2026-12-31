<template>
  <AuthFormLoader v-slot="loaded" :url="settingsUrl" :enable-key="config.prefix">
    <SettingsForm
      ref="settingsForm"
      v-bind="loaded"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :can-submit="$hasPerm('settings.change_auth')"
      :after-get-form-value="loadSettings"
      :perform-submit="save"
      :after-save="syncEnabled"
      :numeric-fields="numericFields"
      :encrypted-fields="secretFields"
      :has-detail-in-msg="false"
      save-mode="manual"
      submit-visible-fields-only
    >
      <template #form-actions>
        <LdapActions :config="config" :password-configured="passwordConfigured" />
      </template>
    </SettingsForm>
  </AuthFormLoader>
</template>

<script>
import AuthFormLoader from '../components/AuthFormLoader.vue'
import { certificateClearAction } from '../certificate'
import { useId } from 'vue'
import {
  createSettingsDurationField,
  createSettingsNumberField,
  SettingsCertificateInput,
  SettingsForm,
  SettingsInput,
  SettingsPasswordInput,
  SettingsRadioGroup
} from '@/components/Settings'
import { previewPrivateKey } from '@/components/Settings/privateKeySummary'
import JsonEditor from '@/components/Form/FormFields/JsonEditor.vue'
import { encryptPassword } from '@/utils/secure'
import LdapActions from './LdapActions.vue'
import { createLdapConfig, transportForUri, uriForTransport } from './config'

export default {
  name: 'Ldap',
  components: { AuthFormLoader, SettingsForm, LdapActions },
  props: {
    category: {
      type: String,
      default: 'ldap',
      validator: (value) => ['ldap', 'ldap_ha'].includes(value)
    }
  },
  emits: ['disabled'],
  setup() {
    return { formId: useId() }
  },
  data() {
    const config = createLdapConfig(this.category)
    const { key, prefix, sections, hasTls, secretFields, numericFields } = config
    const clearUrl = '/api/v1/settings/' + (this.category === 'ldap_ha' ? 'ldap-ha' : 'ldap')
    const text = (key) => this.$t('LdapSettings.' + key)
    const checkbox = (label, helpText = '') => {
      const id = this.formId + '-' + label
      return {
        type: 'checkbox',
        label: text(label),
        helpText,
        attrs: { class: 'settings-row--inline-checkbox', for: id },
        el: { id }
      }
    }
    const input = (key, placeholder, { max = 1024, multiline = false, helpText } = {}) => ({
      component: SettingsInput,
      attrs: { class: 'settings-row--bounded' },
      label: text(key),
      helpText: helpText || text(key + 'Help'),
      required: true,
      el: {
        placeholder,
        maxlength: max,
        spellcheck: 'false',
        autocorrect: 'off',
        autocapitalize: 'off',
        ...(multiline
          ? { type: 'textarea', rows: 3, resize: 'vertical', class: 'ldap-multiline' }
          : { inlineEdit: true })
      },
      rules: [
        {
          required: true,
          whitespace: true,
          trigger: 'blur',
          message: this.$t('FieldRequiredError')
        },
        { max, trigger: 'blur', message: this.$t('SettingsForm.MaxLength', { max }) }
      ]
    })
    const seconds = (key, min, max) => ({
      ...createSettingsNumberField(
        { min, max, unit: this.$t('SecurityAuthLayout.Seconds'), showControls: false },
        this.$t('SettingsForm.IntegerRange', { min, max })
      ),
      label: text(key),
      helpText: text(key + 'Help')
    })
    const encryptionOptions = [
      { value: 'none', label: this.$t('EmailSettings.Unencrypted') },
      { value: 'ldaps', label: text('LDAPS') },
      { value: 'starttls', label: this.$t('EmailSettings.STARTTLS') }
    ]
    const tlsFile = (field, label, description, privateKey = false) => ({
      component: SettingsCertificateInput,
      type: 'certificate',
      label,
      attrs: { class: 'settings-row--wide' },
      helpText: '',
      hidden: (values) => !hasTls(values),
      validateOnChange: false,
      rules: [
        {
          trigger: 'submit',
          validator: (_rule, value, done) =>
            done(
              value?.invalid || (value?.content && (!value.summary || value.summary.invalid))
                ? new Error(
                    this.$t(
                      privateKey
                        ? 'SettingsPrivateKey.ValidRequired'
                        : 'SettingsCertificate.ValidRequired'
                    )
                  )
                : undefined
            )
        }
      ],
      el: {
        field,
        label,
        description,
        privateKey,
        ...(privateKey ? { accept: '.pem,.key' } : {}),
        clearCertificate: certificateClearAction(this, clearUrl + '/certificate/clear/', field),
        preview: privateKey
          ? previewPrivateKey
          : (content, filename) =>
              this.$axios.post(
                '/api/v1/settings/ldap/certificate/preview/',
                { content: encryptPassword(content), filename },
                { disableFlashErrorMsg: true }
              )
      }
    })
    const fieldsMeta = {
      [prefix]: checkbox(this.category === 'ldap_ha' ? 'EnableHA' : 'Enable'),
      [key('SERVER_URI')]: {
        ...input('Server', 'ldaps://ldap.example.com:636'),
        helpDetails: text('ServerDetails'),
        on: {
          input: ([uri], updateForm) => {
            const current = this.$refs.settingsForm.getValues()[key('TRANSPORT')]
            const mode = transportForUri(uri, current)
            if (mode !== current) updateForm({ [key('TRANSPORT')]: mode })
          }
        }
      },
      [key('BIND_DN')]: input('BindDN', 'cn=reader,dc=example,dc=com', { multiline: true }),
      [key('BIND_PASSWORD')]: {
        component: SettingsPasswordInput,
        attrs: { class: 'settings-row--bounded' },
        label: text('BindPassword'),
        helpText: text('BindPasswordHelp'),
        helpDetails: text('BindPasswordDetails'),
        trim: false,
        el: {
          field: key('BIND_PASSWORD'),
          label: text('BindPassword'),
          maxlength: 1024,
          placeholder: text('PasswordPlaceholder'),
          configured: () => this.passwordConfigured,
          clearHelp: text('ClearPasswordHelp'),
          clearPassword: (context) =>
            context.runFieldAction({
              fields: [key('BIND_PASSWORD')],
              perform: async () => {
                const response = await this.$axios.post(
                  clearUrl + '/password/clear/',
                  {},
                  { disableFlashErrorMsg: true }
                )
                if (response?.[key('BIND_PASSWORD_CONFIGURED')] !== false) {
                  throw new Error(this.$t('SettingsPassword.ClearFailed'))
                }
                this.passwordConfigured = false
                return { [key('BIND_PASSWORD')]: '' }
              }
            })
        },
        rules: [
          { max: 1024, trigger: 'blur', message: this.$t('SettingsForm.MaxLength', { max: 1024 }) }
        ]
      },
      [key('CONNECT_TIMEOUT')]: seconds('ConnectTimeout', 1, 300),
      [key('TRANSPORT')]: {
        component: SettingsRadioGroup,
        type: 'radio-group',
        label: this.$t('EmailSettings.Encryption'),
        options: encryptionOptions,
        // AutoDataForm extracts parenthesized hints from its own options.
        // Keep the complete label on the inline radios, including "(insecure)".
        el: { inline: true, options: encryptionOptions.map((option) => ({ ...option })) },
        helpText: (value) =>
          text({ ldaps: 'LDAPSHelp', starttls: 'StartTLSHelp' }[value] || 'PlainHelp'),
        on: {
          change: ([mode], updateForm) => {
            const uri = this.$refs.settingsForm.getValues()[key('SERVER_URI')]
            const next = uriForTransport(uri, mode)
            if (uri !== next) updateForm({ [key('SERVER_URI')]: next })
          }
        }
      },
      [key('CACERT_CONTENT')]: tlsFile(
        key('CACERT_CONTENT'),
        this.$t('CACertificate'),
        this.$t('AuthLdapCACertHelpText')
      ),
      [key('CERT_CONTENT')]: tlsFile(
        key('CERT_CONTENT'),
        this.$t('ClientCertificate'),
        this.$t('AuthLdapCertHelpText')
      ),
      [key('KEY_CONTENT')]: tlsFile(
        key('KEY_CONTENT'),
        text('PrivateKey'),
        this.$t('AuthLdapKeyHelpText'),
        true
      ),
      [key('SEARCH_OU')]: input('SearchBase', 'ou=People,dc=example,dc=com', {
        max: 4096,
        multiline: true,
        helpText: this.$t('LdapSettings.SearchBaseHelp', { separator: '|' })
      }),
      [key('SEARCH_FILTER')]: {
        ...input('Filter', '(uid=%(user)s)', { multiline: true }),
        helpDetails: text('FilterDetails')
      },
      [key('USER_ATTR_MAP')]: {
        component: JsonEditor,
        label: text('Mapping'),
        helpText: text('MappingHelp'),
        helpDetails: (_value, values) =>
          typeof values[key('EXPAND_NESTED_GROUPS')] === 'boolean'
            ? [text('MappingDetails'), text('MemberOfRequired')].join('\n')
            : text('MappingDetails'),
        required: true,
        trim: false,
        attrs: { class: 'settings-row--wide settings-row--bounded' },
        el: { rawText: true, lineWrapping: true, settingsStyle: true },
        rules: [
          {
            required: true,
            trigger: 'blur',
            validator: (_rule, value, done) => {
              if (!value?.trim()) return done(new Error(this.$t('FieldRequiredError')))
              try {
                const map = JSON.parse(value)
                if (!map || typeof map !== 'object' || Array.isArray(map)) {
                  return done(new Error(text('InvalidMapping')))
                }
              } catch {
                return done(new Error(this.$t('InvalidJson')))
              }
              done()
            }
          }
        ]
      },
      [key('SEARCH_PAGED_SIZE')]: {
        ...createSettingsNumberField(
          { unit: text('Entries'), showControls: false },
          this.$t('IntegerRequired')
        ),
        label: text('PageSize'),
        helpText: text('PageSizeHelp')
      },
      [key('CACHE_TIMEOUT')]: {
        ...createSettingsDurationField(this.$t, { baseUnit: 'second' }),
        label: text('CacheTimeout'),
        helpText: text('CacheTimeoutHelp'),
        helpDetails: text('CacheTimeoutDetails')
      },
      [key('ALWAYS_UPDATE_USER')]: checkbox('UpdateOnLogin', text('UpdateOnLoginHelp')),
      [key('STRICT_SYNC')]: checkbox('StrictSync', text('StrictSyncHelp')),
      [key('EXPAND_NESTED_GROUPS')]: {
        ...checkbox('ExpandNestedGroups', text('ExpandNestedGroupsHelp')),
        hidden: (values) => !config.canExpandNestedGroups(values)
      }
    }
    for (const meta of Object.values(fieldsMeta)) {
      meta.helpTextAsTip = false
      meta.helpTextAsPlaceholder = false
    }
    return {
      config,
      settingsUrl: '/api/v1/settings/setting/?category=' + this.category,
      passwordConfigured: false,
      secretFields,
      numericFields,
      fieldsMeta,
      fields: [
        [
          '',
          sections.flatMap((section) => section.fields),
          { subgroup: true, compact: true, formCard: true, formSections: sections }
        ]
      ]
    }
  },
  methods: {
    loadSettings(response) {
      this.passwordConfigured = response[this.config.key('BIND_PASSWORD_CONFIGURED')] === true
      return this.config.readDraft(response)
    },
    async save(changes) {
      const saved = await this.$axios.patch(
        this.settingsUrl,
        this.config.toPayload(changes, encryptPassword)
      )
      return this.loadSettings(saved)
    },
    syncEnabled(response, changes) {
      const key = this.config.prefix
      if (!Object.hasOwn(changes, key)) return
      const value = response[key] ?? changes[key]
      this.$store.commit('settings/SET_AUTH_METHOD_STATUS', { key, value })
      if (!value) this.$emit('disabled')
    }
  }
}
</script>

<style scoped>
:deep([data-setting-field$='_BIND_PASSWORD'] .help-block) {
  order: 1;
}

:deep(.ldap-multiline.el-textarea) {
  width: min(100%, var(--settings-control-width));
}

:deep(.ldap-multiline.el-textarea:not(.is-disabled):not(:focus-within)) {
  --el-input-bg-color: var(--settings-control-background, var(--el-fill-color-light));
}
</style>
