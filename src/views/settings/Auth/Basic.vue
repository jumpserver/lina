<template>
  <AuthFormLoader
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
import { computed } from 'vue'
import AuthFormLoader from './components/AuthFormLoader.vue'
import { SettingsForm, SettingsInput, SettingsSelect } from '@/components/Settings'
import { getAuthItems } from './const'
import * as _ from 'lodash-es'

const inputNames = ['EMAIL_SUFFIX', 'FORGOT_PASSWORD_URL']
const settingNames = [...inputNames, 'LOGIN_REDIRECT_TO_BACKEND', 'LOGIN_REDIRECT_MSG_ENABLED']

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
      initialSettings: _.pick(this.$store.state.settings.authMethods, settingNames),
      fields: [
        [
          'BasicSettings',
          settingNames,
          { subgroup: true, description: 'AuthBasicSettings.Description' }
        ]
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
            clearable: false,
            filterable: false,
            // An empty string is the saved value for automatic selection.
            emptyValues: [null, undefined],
            defaultOption: ''
          }
        },
        LOGIN_REDIRECT_MSG_ENABLED: {
          ...field('RedirectNotice'),
          type: 'switch',
          hidden: (form) => form.LOGIN_REDIRECT_TO_BACKEND === 'DIRECT',
          attrs: { class: 'settings-row--switch' }
        }
      }
    }
  },
  methods: {
    syncSettings(saved, changes) {
      for (const key of Object.keys(changes)) {
        this.$store.commit('settings/SET_AUTH_METHOD_STATUS', {
          key,
          value: saved?.[key] ?? changes[key]
        })
      }
    },
    redirectOptions(choices) {
      const methods = this.$store.state.settings.authMethods
      const items = getAuthItems()
      return choices.flatMap(({ value, label, display_name }) => {
        if (value === '') return [{ value, label: this.$t('AuthBasicSettings.RedirectAuto') }]
        if (value === 'DIRECT') {
          return [{ value, label: this.$t('AuthBasicSettings.RedirectLocal') }]
        }
        const key = `AUTH_${value}`
        const item = items.find((method) => method.authKey === key)
        if (!item && methods.LOGIN_REDIRECT_TO_BACKEND !== value) return []
        const title = item?.title || label || display_name || value
        const disabled = !item || !methods[key]
        return [
          {
            value,
            label: disabled ? `${title} (${this.$t('AuthIntegrations.Disabled')})` : title,
            disabled
          }
        ]
      })
    },
    setFieldMeta(meta) {
      const target = this.fieldsMeta.LOGIN_REDIRECT_TO_BACKEND
      const choices = meta.LOGIN_REDIRECT_TO_BACKEND?.choices
      if (choices?.length) {
        // The basic tab stays mounted while integrations are enabled or disabled.
        target.el.options = computed(() => this.redirectOptions(choices))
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
