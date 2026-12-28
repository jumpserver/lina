<template>
  <AuthFormLoader
    :key="providerKey"
    v-slot="loaded"
    url="/api/v1/settings/setting/?category=auth"
    :initial="initialSettings"
  >
    <SettingsForm
      v-bind="loaded"
      layout="custom"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :can-submit="$hasPerm('settings.change_auth')"
      :has-detail-in-msg="false"
      :after-get-remote-meta="setFieldMeta"
      :after-save="syncSettings"
    />
  </AuthFormLoader>
</template>

<script>
import AuthFormLoader from './components/AuthFormLoader.vue'
import { SettingsForm, SettingsInput, SettingsSelect } from '@/components/Settings'
import { LOGIN_PATH } from '@/utils/env'
import { getAuthItems } from './const'
import * as _ from 'lodash-es'

const inputNames = ['EMAIL_SUFFIX', 'FORGOT_PASSWORD_URL']
const redirectNames = ['LOGIN_REDIRECT_TO_BACKEND', 'LOGIN_REDIRECT_MSG_ENABLED']

function builtInLoginPageUrl(siteUrl) {
  let base = window.location.origin
  try {
    const site = new URL(siteUrl)
    if (['http:', 'https:'].includes(site.protocol)) {
      base = site.origin + site.pathname.replace(/\/+$/, '')
    }
  } catch {
    // Older servers may not return the site URL with the authentication settings.
  }
  const login = new URL(LOGIN_PATH.replace(/^\/+/, ''), base + '/')
  login.searchParams.set('admin', '1')
  return login.href
}

export default {
  name: 'AuthBasicSettings',
  components: { AuthFormLoader, SettingsForm },
  data() {
    const inputStyle = { '--settings-control-width': '330px' }
    const field = (key, label = this.$t(`AuthBasicSettings.${key}`)) => ({
      label,
      helpText: this.$t(`AuthBasicSettings.${key}Help`),
      helpTextAsTip: false,
      helpTextAsPlaceholder: false
    })
    return {
      fields: [
        [
          'BasicSettings',
          inputNames,
          { subgroup: true, description: 'AuthBasicSettings.Description' }
        ],
        ['AuthBasicSettings.RedirectTitle', redirectNames, { subgroup: true }]
      ],
      fieldsMeta: {
        EMAIL_SUFFIX: {
          ...field('EmailSuffix'),
          helpDetails: this.$t('AuthBasicSettings.EmailSuffixDetails', {
            example: 'alex@example.com'
          }),
          component: SettingsInput,
          el: { placeholder: 'example.com', style: inputStyle },
          rules: [
            {
              required: true,
              whitespace: true,
              trigger: 'blur',
              message: this.$t('FieldRequiredError')
            }
          ]
        },
        FORGOT_PASSWORD_URL: {
          ...field('ForgotPassword', this.$t('ForgotPasswordURL')),
          component: SettingsInput,
          el: {
            type: 'url',
            style: inputStyle,
            placeholder: this.$t('ForgotPasswordURL')
          }
        },
        LOGIN_REDIRECT_TO_BACKEND: {
          ...field('RedirectTarget'),
          type: 'select',
          component: SettingsSelect,
          el: {
            style: { minWidth: 'min(120px, 100%)' },
            clearable: false,
            filterable: false,
            // An empty string is the saved value for automatic selection.
            emptyValues: [null, undefined],
            defaultOption: ''
          }
        },
        LOGIN_REDIRECT_MSG_ENABLED: {
          ...field('RedirectNotice'),
          helpDetails: this.builtInLoginPageHint,
          type: 'switch',
          hidden: (form) => form.LOGIN_REDIRECT_TO_BACKEND === 'DIRECT',
          attrs: { class: 'settings-row--switch' }
        }
      }
    }
  },
  computed: {
    redirectProviders() {
      const methods = this.$store.state.settings.authMethods
      return getAuthItems().filter((item) => item.type === 'SSO' && methods[item.authKey])
    },
    providerKey() {
      // Refresh cached OPTIONS only when the available providers change.
      return this.redirectProviders.map((item) => item.authKey).join(',')
    },
    initialSettings() {
      const initial = _.pick(this.$store.state.settings.authMethods, inputNames, redirectNames)
      const target = initial.LOGIN_REDIRECT_TO_BACKEND
      if (target && target !== 'DIRECT' && !this.providerFor(target)) {
        initial.LOGIN_REDIRECT_TO_BACKEND = ''
      }
      return initial
    }
  },
  methods: {
    providerFor(value) {
      return this.redirectProviders.find((item) => item.authKey === `AUTH_${value}`)
    },
    builtInLoginPageHint(_value, form) {
      if (!this.providerFor(form.LOGIN_REDIRECT_TO_BACKEND)) return ''
      const url = _.escape(builtInLoginPageUrl(this.$store.state.settings.authMethods.SITE_URL))
      return this.$t('AuthBasicSettings.BuiltInLoginPageHint', {
        url: `<a class="auth-local-login-link" href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`
      })
    },
    syncSettings(saved, changes) {
      for (const key of Object.keys(changes)) {
        this.$store.commit('settings/SET_AUTH_METHOD_STATUS', {
          key,
          value: saved?.[key] ?? changes[key]
        })
      }
    },
    redirectOptions(choices) {
      // Keep Core's provider priority and place the built-in page last.
      const ordered = _.sortBy(choices, ({ value }) => value === 'DIRECT')
      return ordered.flatMap(({ value }) => {
        if (value === '') return [{ value, label: this.$t('AuthBasicSettings.RedirectAuto') }]
        if (value === 'DIRECT') {
          return [{ value, label: this.$t('AuthBasicSettings.RedirectLocal') }]
        }
        const item = this.providerFor(value)
        return item ? [{ value, label: item.title, logo: item.logo }] : []
      })
    },
    setFieldMeta(meta) {
      const target = this.fieldsMeta.LOGIN_REDIRECT_TO_BACKEND
      const choices = meta.LOGIN_REDIRECT_TO_BACKEND?.choices
      if (choices?.length) {
        target.el.options = this.redirectOptions(choices)
      } else {
        target.hidden = () => true
      }
      for (const name of inputNames) {
        const max = meta[name]?.max_length
        if (!max) continue
        const field = this.fieldsMeta[name]
        field.el.maxlength = max
        field.rules = [
          ...(field.rules || []),
          { max, trigger: 'blur', message: this.$t('SettingsForm.MaxLength', { max }) }
        ]
      }
    }
  }
}
</script>

<style scoped>
:deep(a.auth-local-login-link) {
  color: var(--color-info);
  text-underline-offset: 2px;
}

:deep(a.auth-local-login-link:hover) {
  text-decoration: underline;
}
</style>
