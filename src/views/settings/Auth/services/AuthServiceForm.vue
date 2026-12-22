<template>
  <AuthFormLoader v-slot="loaded" :url="form.url" :enable-key="service.authKey">
    <SettingsForm
      ref="settingsForm"
      v-bind="loaded"
      :fields="form.fields"
      :fields-meta="form.fieldsMeta"
      :can-submit="$hasPerm('settings.change_auth')"
      :after-get-form-value="load"
      :after-get-remote-meta="applyMeta"
      :perform-submit="save"
      :after-save="syncEnabled"
      :numeric-fields="form.numericFields"
      :unordered-fields="form.orgFields"
      :encrypted-fields="form.secretFields"
      :has-detail-in-msg="false"
      save-mode="manual"
      submit-visible-fields-only
    >
      <template v-if="form.testFields.length" #form-actions>
        <ConnectionTest
          :category="form.category"
          :fields="form.testFields"
          :secrets="form.secretFields"
        />
      </template>
    </SettingsForm>
  </AuthFormLoader>
</template>

<script>
import AuthFormLoader from '../components/AuthFormLoader.vue'
import { useId } from 'vue'
import { SettingsForm } from '@/components/Settings'
import ConnectionTest from './ConnectionTest.vue'
import { createServiceForm } from './forms'
import { applyRemoteMeta } from './fields'
import { readDraft, toPayload } from './values'

export default {
  name: 'AuthServiceForm',
  components: { AuthFormLoader, SettingsForm, ConnectionTest },
  props: { service: { type: Object, required: true } },
  emits: ['disabled'],
  setup() {
    return { formId: useId() }
  },
  data() {
    return { form: createServiceForm(this), configuredSecrets: {}, connectionStatus: null }
  },
  methods: {
    load(response) {
      this.connectionStatus = response.TICKET_CONNECTION || null
      for (const field of this.form.secretFields) {
        const flag = field + '_CONFIGURED'
        if (Object.hasOwn(response, flag)) this.configuredSecrets[field] = response[flag] === true
      }
      return readDraft(response, this.form)
    },
    clearSecret(field, context) {
      return context.runFieldAction({
        fields: [field],
        perform: async () => {
          const response = await this.$axios.post(
            '/api/v1/settings/auth/secret/clear/',
            { category: this.form.category, field },
            { disableFlashErrorMsg: true }
          )
          if (response?.[field + '_CONFIGURED'] !== false) {
            throw new Error(this.$t('AuthServiceForm.ClearCredentialFailed'))
          }
          this.configuredSecrets[field] = false
          if (this.form.fieldsMeta.TICKET_CONNECTION) {
            const saved = await this.$axios.get(this.form.url)
            this.connectionStatus = saved.TICKET_CONNECTION
          }
          return { [field]: '' }
        }
      })
    },
    applyMeta(remote) {
      applyRemoteMeta(this.form.fieldsMeta, remote, this.$t)
    },
    async save(changes) {
      let data
      if (changes.AUTH_OAUTH2_LOGO_PATH instanceof File) {
        data = new FormData()
        data.append('AUTH_OAUTH2_LOGO_PATH', changes.AUTH_OAUTH2_LOGO_PATH)
      } else {
        data = toPayload(changes, this.form, this.$refs.settingsForm.getValues())
      }
      const saved = await this.$axios.patch(this.form.url, data)
      return this.load(saved)
    },
    syncEnabled(response, changes) {
      const key = this.service.authKey
      if (!Object.hasOwn(changes, key)) return
      const value = response[key] ?? changes[key]
      this.$store.commit('settings/SET_AUTH_METHOD_STATUS', { key, value })
      if (!value) this.$emit('disabled')
    }
  }
}
</script>

<style scoped>
:deep(a.settings-external-link) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  vertical-align: middle;
  color: var(--color-primary);
  text-decoration: none;
}

:deep(a.settings-external-link:hover > span) {
  text-decoration: underline;
  text-underline-offset: 2px;
}

:deep(a.settings-external-link::after) {
  content: '';
  flex: none;
  width: 1em;
  height: 1em;
  background-color: currentColor;
  mask: url('@/assets/img/external-link.svg') center / contain no-repeat;
}

:deep(.auth-login-orgs.select2.is-multiple .el-select__wrapper) {
  min-height: 36px;
  padding: 4px 10px;
  font-size: 13px;
}

:deep(.auth-login-orgs.select2.is-multiple .el-select__selection) {
  min-height: 26px;
  margin-inline-start: 0;
  gap: 4px 6px;
}

:deep(.auth-login-orgs.select2.is-multiple .el-select__input-wrapper),
:deep(.auth-login-orgs.select2.is-multiple .el-select__input),
:deep(.auth-login-orgs.select2.is-multiple .el-select__placeholder) {
  min-height: 24px;
  height: 24px;
  line-height: 24px;
  margin-inline-start: 0;
  font-size: inherit;
}

:deep(.auth-login-orgs .el-select__wrapper.is-focused:not(.is-disabled)) {
  --settings-control-background: var(--el-fill-color-blank);
  --settings-control-hover-background: var(--el-fill-color-blank);
  outline: 1px solid var(--el-color-primary);
  outline-offset: -1px;
}

:deep(
  .el-form-item:not(.settings-field--dirty, .is-error)
    .auth-login-orgs
    .el-select__wrapper:not(.is-focused)
) {
  --auth-org-tag-background: var(--el-fill-color-dark);
}

:deep(.auth-login-orgs .el-select__selection .el-tag.el-tag--info) {
  --el-tag-bg-color: var(--auth-org-tag-background, var(--el-fill-color-light));
  --el-tag-text-color: var(--el-text-color-regular);
  margin: 0;
  padding-inline: 6px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--list-corner-radius, 4px);
}
</style>
