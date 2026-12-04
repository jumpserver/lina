<template>
  <SettingsFormPanel alignment="start" :max-width="1000" :control-width="440">
    <SettingsForm
      ref="settingsForm"
      v-bind="config"
      :can-submit="$hasPerm('settings.change_email')"
    />
  </SettingsFormPanel>
</template>

<script>
import {
  SettingsForm,
  SettingsFormPanel,
  SettingsInput,
  SettingsPasswordInput,
  SettingsSelect,
  SettingsRadioGroup,
  SettingsCertificateInput,
  createSettingsNumberField
} from '@/components/Settings'
import rules from '@/components/Form/DataForm/rules'
import { encryptPassword } from '@/utils/secure'
import EmailTest from './EmailTest.vue'
import {
  fromEmailSettings,
  toEmailPayload,
  cleanEmailDraft,
  isEmailCertificateRequired,
  isValidEmailCertificate,
  textField
} from './config'

export default {
  name: 'Email',
  components: { SettingsForm, SettingsFormPanel },
  data() {
    const text = (key) => this.$t(`EmailSettings.${key}`)
    const acceptPasswordStatus = (response) => {
      if (typeof response?.EMAIL_HOST_PASSWORD_CONFIGURED === 'boolean') {
        this.passwordConfigured = response.EMAIL_HOST_PASSWORD_CONFIGURED
      }
    }
    const serviceOptions = [
      { value: 'smtp', label: 'SMTP' },
      { value: 'exchange', label: 'Microsoft Exchange Server' }
    ]
    const verificationOptions = [
      { value: 'system', label: text('SystemTrust') },
      { value: 'custom_ca', label: text('CustomCA') },
      { value: 'none', label: text('IgnoreVerification') }
    ]
    const encryptionOptions = [
      { value: 'none', label: text('Unencrypted'), description: text('UnencryptedHelp') },
      { value: 'ssl', label: text('ImplicitTLS'), description: text('SSLHelp') },
      { value: 'tls', label: text('STARTTLS'), description: text('TLSHelp') }
    ]
    const input = (label, max, extra = {}) =>
      textField(this.$t, text(label), max, {
        component: SettingsInput,
        el: { inlineEdit: true },
        ...extra
      })
    const smtpHidden = (value) => value.EMAIL_PROTOCOL !== 'smtp'
    const encryptedHidden = (value) => smtpHidden(value) || value.EMAIL_SECURITY_PROTOCOL === 'none'
    const certificateRequired = isEmailCertificateRequired
    const validCertificate = isValidEmailCertificate
    const hasCertificate = (values) =>
      !!(
        values.EMAIL_CACERT_CONTENT?.summary ||
        values.EMAIL_CACERT_CONTENT?.content ||
        values.EMAIL_CACERT_CONTENT?.invalid
      )
    const portField = createSettingsNumberField(
      { min: 1, max: 65535, width: 'calc(10ch + 24px)', showControls: false },
      text('PortInvalid')
    )
    portField.rules.push({
      trigger: 'blur',
      validator: (_rule, value, callback) =>
        callback(/^\d{1,5}$/.test(String(value ?? '')) ? undefined : new Error(text('PortInvalid')))
    })
    const config = {
      url: '/api/v1/settings/setting/?category=email',
      columnCount: 1,
      mutedControls: true,
      hasDetailInMsg: false,
      encryptedFields: ['EMAIL_HOST_PASSWORD'],
      numericFields: ['EMAIL_PORT'],
      initial: {
        EMAIL_HOST_PASSWORD: '',
        EMAIL_CACERT_CONTENT: { content: '', filename: '', summary: null },
        EMAIL_RECIPIENT: ''
      },
      fields: [
        [
          '',
          [
            'EMAIL_PROTOCOL',
            'EMAIL_HOST',
            'EMAIL_PORT',
            'EMAIL_HOST_USER',
            'EMAIL_HOST_PASSWORD',
            'EMAIL_FROM',
            'EMAIL_SECURITY_PROTOCOL',
            'EMAIL_CERT_VERIFY_MODE',
            'EMAIL_CACERT_CONTENT',
            'EMAIL_RECIPIENT'
          ],
          {
            subgroup: true,
            compact: true,
            formCard: true,
            formSections: [
              {
                id: 'server-basic',
                title: 'EmailSettings.BasicSection',
                fields: [
                  'EMAIL_PROTOCOL',
                  'EMAIL_HOST',
                  'EMAIL_PORT',
                  'EMAIL_HOST_USER',
                  'EMAIL_HOST_PASSWORD',
                  'EMAIL_FROM'
                ]
              },
              {
                id: 'server-encryption',
                title: 'EmailSettings.EncryptionSection',
                fields: [
                  'EMAIL_SECURITY_PROTOCOL',
                  'EMAIL_CERT_VERIFY_MODE',
                  'EMAIL_CACERT_CONTENT'
                ]
              },
              {
                id: 'server-test',
                title: 'EmailSettings.TestSection',
                fields: ['EMAIL_RECIPIENT']
              }
            ]
          }
        ]
      ],
      fieldsMeta: {
        EMAIL_PROTOCOL: {
          type: 'select',
          component: SettingsSelect,
          label: text('Service'),
          helpText: text('ServiceHelp'),
          options: serviceOptions,
          el: { options: serviceOptions, style: { minWidth: 'min(250px, 100%)' } }
        },
        EMAIL_HOST: input('Host', 1024, {
          required: true,
          helpText: (_value, form) =>
            text(form.EMAIL_PROTOCOL === 'exchange' ? 'ExchangeHostSummary' : 'SMTPHostSummary'),
          helpDetails: (_value, form) =>
            text(form.EMAIL_PROTOCOL === 'exchange' ? 'ExchangeHostHelp' : 'SMTPHostHelp'),
          rules: [rules.Required, ...textField(this.$t, '', 1024).rules]
        }),
        EMAIL_PORT: {
          ...portField,
          label: text('Port'),
          helpText: text('PortHelp'),
          hidden: smtpHidden
        },
        EMAIL_HOST_USER: input('Username', 128, { helpText: text('UsernameHelp') }),
        EMAIL_HOST_PASSWORD: input('Password', 1024, {
          component: SettingsPasswordInput,
          trim: false,
          helpText: text('PasswordSummary'),
          helpDetails: text('PasswordHelp'),
          el: {
            field: 'EMAIL_HOST_PASSWORD',
            configured: () => this.passwordConfigured,
            clearPassword: (context) =>
              context.runFieldAction({
                fields: ['EMAIL_HOST_PASSWORD'],
                perform: async () => {
                  const response = await this.$axios.post(
                    '/api/v1/settings/mail/password/clear/',
                    {},
                    { disableFlashErrorMsg: true }
                  )
                  if (response?.EMAIL_HOST_PASSWORD_CONFIGURED !== false) {
                    throw new Error(this.$t('SettingsPassword.ClearFailed'))
                  }
                  acceptPasswordStatus(response)
                  return { EMAIL_HOST_PASSWORD: '' }
                }
              }),
            label: text('Password')
          }
        }),
        EMAIL_FROM: input('Sender', 128, {
          helpText: text('SenderSummary'),
          helpDetails: text('SenderHelp'),
          rules: [rules.EmailCheck, ...textField(this.$t, '', 128).rules]
        }),
        EMAIL_SECURITY_PROTOCOL: {
          label: text('Encryption'),
          component: SettingsRadioGroup,
          type: 'radio-group',
          value: 'none',
          hidden: smtpHidden,
          options: encryptionOptions,
          el: {
            inline: true,
            options: encryptionOptions.map(({ value, label }) => ({ value, label }))
          },
          helpText: (value) =>
            encryptionOptions.find((option) => option.value === value)?.description ||
            encryptionOptions[0].description
        },
        EMAIL_CERT_VERIFY_MODE: {
          label: text('Verification'),
          type: 'radio-group',
          component: SettingsRadioGroup,
          hidden: encryptedHidden,
          helpText: (value) =>
            text(
              {
                system: 'SystemTrustHelp',
                custom_ca: 'CustomCAHelp',
                none: 'IgnoreVerificationHelp'
              }[value] || 'SystemTrustHelp'
            ),
          options: verificationOptions,
          el: { inline: true, options: verificationOptions }
        },
        EMAIL_CACERT_CONTENT: {
          label: text('Certificate'),
          component: SettingsCertificateInput,
          type: 'certificate',
          required: certificateRequired,
          isEmpty: (value) => !validCertificate(value),
          hidden: (value) =>
            !hasCertificate(value) &&
            (encryptedHidden(value) || value.EMAIL_CERT_VERIFY_MODE !== 'custom_ca'),
          attrs: { class: 'settings-row--wide' },
          helpText: '',
          validateOnChange: false,
          rules: [
            {
              trigger: 'submit',
              validator: (_rule, value, callback) => {
                const valid = validCertificate(value)
                if (value?.invalid || (value?.content && !valid)) {
                  callback(new Error(this.$t('SettingsCertificate.ValidRequired')))
                  return
                }
                const values = this.$refs.settingsForm?.getValues() || {}
                callback(
                  certificateRequired(values) && !valid
                    ? new Error(this.$t('SettingsCertificate.Required'))
                    : undefined
                )
              }
            }
          ],
          el: {
            field: 'EMAIL_CACERT_CONTENT',
            label: text('Certificate'),
            description: text('CertificateHelp'),
            required: (context) => certificateRequired(context?.getValues() || {}),
            inactive: (context) => {
              const value = context?.getValues() || {}
              return encryptedHidden(value) || value.EMAIL_CERT_VERIFY_MODE !== 'custom_ca'
            },
            clearCertificate: (context) =>
              context.runFieldAction({
                fields: ['EMAIL_CACERT_CONTENT'],
                perform: async () => {
                  const response = await this.$axios.post(
                    '/api/v1/settings/mail/certificate/clear/',
                    {},
                    { disableFlashErrorMsg: true }
                  )
                  if (
                    response?.EMAIL_CACERT_SUMMARY !== null ||
                    response.EMAIL_CACERT_FILENAME !== ''
                  ) {
                    throw new Error(this.$t('SettingsCertificate.ClearFailed'))
                  }
                  // Removal changes only the certificate baseline. Verification
                  // policy and all other current drafts remain untouched.
                  return { EMAIL_CACERT_CONTENT: { content: '', filename: '', summary: null } }
                }
              }),
            preview: (content, filename) =>
              this.$axios.post(
                '/api/v1/settings/mail/certificate/preview/',
                {
                  content: encryptPassword(content),
                  filename
                },
                { disableFlashErrorMsg: true }
              )
          }
        },
        EMAIL_RECIPIENT: {
          autoSaveTrigger: 'blur',
          label: text('Recipient'),
          component: EmailTest,
          type: 'email-test',
          helpText: '',
          rules: [rules.EmailCheck, ...textField(this.$t, '', 128).rules]
        }
      },
      afterGetFormValue: (response) => {
        acceptPasswordStatus(response)
        return fromEmailSettings(response)
      },
      cleanFormValue: cleanEmailDraft,
      // Translate the delta at the API boundary, preserving the frontend choice
      // in the shared saved/reset baseline and edits made during the request.
      async performSubmit(changes) {
        const response = await this.$axios.patch(
          this.iUrl,
          toEmailPayload(changes, encryptPassword)
        )
        acceptPasswordStatus(response)
        return fromEmailSettings(response || {})
      }
    }
    for (const meta of Object.values(config.fieldsMeta)) {
      meta.helpTextAsTip = false
      meta.helpTextAsPlaceholder = false
    }
    return { config, passwordConfigured: null }
  }
}
</script>
