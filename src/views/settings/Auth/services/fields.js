import { markRaw } from 'vue'
import {
  createSettingsNumberField,
  SettingsCertificateInput,
  SettingsInput,
  SettingsPasswordInput,
  SettingsRadioGroup,
  SettingsSelect
} from '@/components/Settings'
import JsonEditor from '@/components/Form/FormFields/JsonEditor.vue'
import { previewPrivateKey } from '@/components/Settings/privateKeySummary'
import { encryptPassword } from '@/utils/secure'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import { GLOBAL_ORG_ID, SYSTEM_ORG_ID } from '@/utils/jms/org'
import { certificateClearAction } from '../certificate'

const select = (options, attrs = {}) => ({
  type: 'select',
  component: markRaw(SettingsSelect),
  el: { options, preferStart: true, clearable: false, ...attrs }
})

// Build fresh metadata for each mounted service. AutoDataForm enriches these
// objects with the server's localized labels, help and validation constraints.
export function createFields(vm) {
  const t = vm.$t
  const text = (key, params) => t('AuthServiceForm.' + key, params)
  const { title: service, authKey } = vm.service
  const checkbox = (extra = {}) => ({
    type: 'checkbox',
    ...extra
  })
  const logout = checkbox({ label: text('Logout'), helpText: text('LogoutHelp', { service }) })
  const enable = checkbox({
    label: text('Enable', {
      service:
        /^zh/.test(vm.$i18n.locale) && /^[A-Za-z]/.test(service) ? ' ' + service + ' ' : service
    })
  })
  const input = (extra = {}) => ({
    component: SettingsInput,
    type: 'input',
    el: { type: 'text', inlineEdit: true, spellcheck: 'false', autocapitalize: 'off' },
    ...extra
  })
  const urlInput = (extra) =>
    input({ attrs: { style: { '--settings-control-width': '560px' } }, ...extra })
  const secret = (extra = {}) => ({
    component: SettingsPasswordInput,
    trim: false,
    el: { placeholder: text('KeepSaved') },
    ...extra
  })
  const number = (min, max, label, unit = '') => ({
    ...createSettingsNumberField(
      { min, max, unit, showControls: false, width: 110 },
      max === undefined ? t('SettingsForm.Integer') : t('SettingsForm.IntegerRange', { min, max })
    ),
    ...(label ? { label } : {})
  })
  const radio = (label, options, extra = {}) => ({
    type: 'radio-group',
    component: SettingsRadioGroup,
    label,
    options,
    // AutoDataForm may extract parenthesized hints from its option labels.
    el: { inline: true, options: options?.map((option) => ({ ...option })) },
    ...extra
  })
  const json = (extra = {}) => ({
    component: JsonEditor,
    trim: false,
    attrs: { class: 'settings-row--wide' },
    el: { rawText: true, settingsStyle: true, lineWrapping: true },
    required: true,
    rules: [
      {
        trigger: 'submit',
        validator: (_rule, value, done) => {
          if (extra.required === false && !value?.trim()) return done()
          try {
            const parsed = JSON.parse(value)
            if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error()
            if (authKey === 'AUTH_CAS' && !Object.values(parsed).includes('username')) {
              return done(new Error(t('requiredHasUserNameMapped')))
            }
            done()
          } catch {
            done(new Error(t('InvalidJson')))
          }
        }
      }
    ],
    ...extra
  })
  const mapping = json({
    required: ['AUTH_CAS', 'AUTH_OPENID', 'AUTH_OAUTH2'].includes(authKey),
    label: t('LdapSettings.Mapping'),
    helpText: text(
      ['AUTH_CAS', 'AUTH_SAML2'].includes(authKey) ? 'ReverseMappingHelp' : 'MappingHelp',
      { service }
    )
  })
  const orgs = {
    label: text('LoginOrganizations'),
    component: Select2,
    helpText: text('OrganizationHelp'),
    el: {
      class: 'settings-select auth-login-orgs',
      style: { width: 'min(100%, var(--settings-control-width))' },
      multiple: true,
      remoteShowSuffix: true,
      collapseTagsCount: 3,
      maxCollapseTags: 3,
      collapseTagsTooltip: true,
      reserveKeyword: false,
      placeholder: text('SearchOrganizations'),
      popperClass: 'settings-select-options',
      showArrow: false,
      offset: 4,
      ajax: {
        url: '/api/v1/orgs/orgs/',
        filterOption: ({ value }) => ![GLOBAL_ORG_ID, SYSTEM_ORG_ID].includes(value)
      }
    },
    hidden: () => !vm.$store.getters.hasValidLicense
  }
  const verificationHelp = {
    system: t('EmailSettings.SystemTrustHelp'),
    custom_ca: t('EmailSettings.CustomCAHelp'),
    none: t('EmailSettings.IgnoreVerificationHelp')
  }
  const verification = ({ modeHelp = verificationHelp, ...extra } = {}) =>
    radio(
      t('EmailSettings.Verification'),
      [
        { value: 'system', label: t('EmailSettings.SystemTrust') },
        { value: 'custom_ca', label: t('EmailSettings.CustomCA') },
        { value: 'none', label: t('EmailSettings.IgnoreVerification') }
      ],
      { helpText: (mode) => modeHelp[mode] || modeHelp.system, ...extra }
    )
  const certificate = (
    field,
    {
      label = t('CACertificate'),
      privateKey = false,
      required = false,
      inactive,
      clearUrl,
      ...extra
    } = {}
  ) => ({
    component: SettingsCertificateInput,
    type: 'certificate',
    label,
    required,
    attrs: { class: 'settings-row--wide' },
    validateOnChange: false,
    isEmpty: (value) => !value?.summary || value.invalid || value.summary.invalid,
    rules: [
      {
        trigger: 'submit',
        validator: (_rule, value, done) => {
          const form = vm.$refs.settingsForm?.getValues() || {}
          if (inactive?.(form)) return done()
          const isRequired = typeof required === 'function' ? required(form) : required
          const invalid =
            value?.invalid || value?.summary?.invalid || (value?.content && !value.summary)
          if (invalid && (value?.content || value?.invalid || isRequired)) {
            return done(
              new Error(
                t(
                  privateKey
                    ? 'SettingsPrivateKey.ValidRequired'
                    : 'SettingsCertificate.ValidRequired'
                )
              )
            )
          }
          done(
            isRequired && !value?.summary ? new Error(t('SettingsCertificate.Required')) : undefined
          )
        }
      }
    ],
    el: {
      field,
      label,
      privateKey,
      required:
        typeof required === 'function'
          ? (context) => required(context?.getValues() || {})
          : required,
      ...(inactive
        ? {
            inactive: (context) => inactive(context?.getValues() || {}),
            allowInactiveReplace: false
          }
        : {}),
      ...(clearUrl ? { clearCertificate: certificateClearAction(vm, clearUrl, field) } : {}),
      ...(privateKey
        ? {
            accept: '.pem,.key',
            privateKeyHelp: text(field === 'AUTH_UKEY_CA_KEY_CONTENT' ? 'CAKeyHelp' : 'SPKeyHelp'),
            allowEncryptedKey: field === 'AUTH_UKEY_CA_KEY_CONTENT'
          }
        : {}),
      preview: privateKey
        ? (content, filename) =>
            previewPrivateKey(content, filename, field === 'AUTH_UKEY_CA_KEY_CONTENT')
        : (content, filename) =>
            vm.$axios.post(
              '/api/v1/settings/ldap/certificate/preview/',
              { content: encryptPassword(content), filename },
              { disableFlashErrorMsg: true }
            )
    },
    ...extra
  })
  return {
    t,
    text,
    enable,
    checkbox,
    logout,
    input,
    urlInput,
    secret,
    number,
    select,
    radio,
    json,
    mapping,
    orgs,
    verification,
    certificate
  }
}

export function applyRemoteMeta(fields, remote, t) {
  for (const [name, meta] of Object.entries(fields)) {
    const info = remote[name]
    if (!info) {
      if (meta.remoteOnly) meta.hidden = true
      continue
    }
    if (meta.selectFromChoices && info.choices?.length) {
      Object.assign(meta, select(null, meta.selectFromChoices))
    }
    if ([SettingsSelect, SettingsRadioGroup].includes(meta.component) && !meta.el.options) {
      meta.el.options = (info.choices || []).map(({ value, label, display_name }) => ({
        value,
        label: label || display_name || String(value)
      }))
      if (meta.component === SettingsRadioGroup) {
        meta.options = meta.el.options.map((option) => ({ ...option }))
      }
    }
    if (meta.component === SettingsPasswordInput) {
      meta.el.label = meta.label || info.label
      meta.el.clearTitle = t('AuthServiceForm.ClearCredentialTitle', { field: meta.el.label })
    }
    if (![SettingsInput, SettingsPasswordInput].includes(meta.component)) continue
    const max = info.max_length
    if (max) meta.el.maxlength = max
    const rules = [...(meta.rules || [])]
    if (info.required && meta.required !== false) {
      rules.push({
        required: true,
        whitespace: true,
        trigger: 'blur',
        message: t('FieldRequiredError')
      })
    }
    if (max) rules.push({ max, trigger: 'blur', message: t('SettingsForm.MaxLength', { max }) })
    meta.rules = rules
  }
}
