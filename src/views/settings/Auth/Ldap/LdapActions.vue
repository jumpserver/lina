<template>
  <el-button
    class="settings-reset-action"
    size="small"
    :disabled="disabled"
    :loading="testing"
    @click="testConnection"
    >{{ $t('LdapConnectTest') }}</el-button
  >
  <FormActionButton
    v-for="action in dialogs"
    :key="action.name"
    :data-setting-field="action.name === 'sync' ? config.key('SYNC') : undefined"
    class="settings-reset-action"
    size="small"
    :disabled="disabled"
    :disabled-reason="action.disabledReason"
    @click="dialog = action.name"
    >{{ $t(action.label) }}</FormActionButton
  >
  <TestLoginDialog
    v-if="dialog === 'login'"
    v-model:visible="visible"
    :category="config.category"
  />
  <ImportDialog v-if="dialog === 'import'" v-model:visible="visible" :category="config.category" />
  <SyncSettingDialog
    v-if="dialog === 'sync'"
    v-model:visible="visible"
    :category="config.category"
  />
</template>

<script>
import FormActionButton from '@/components/Form/DataForm/components/FormActionButton.vue'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import ImportDialog from './ImportDialog.vue'
import SyncSettingDialog from './SyncSettingDialog.vue'
import TestLoginDialog from './TestLoginDialog.vue'
import { requestLdap } from './request'
import * as _ from 'lodash-es'

export default {
  name: 'LdapActions',
  components: { FormActionButton, ImportDialog, SyncSettingDialog, TestLoginDialog },
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: { config: { type: Object, required: true }, passwordConfigured: Boolean },
  data() {
    return {
      testing: false,
      dialog: ''
    }
  },
  computed: {
    dialogs() {
      const dirty = this.editor.hasUnsavedChanges()
      return [
        {
          name: 'login',
          label: 'LdapLoginTest',
          disabledReason: dirty ? this.$t('LdapSettings.LoginTestPending') : ''
        },
        {
          name: 'import',
          label: 'LdapBulkImport',
          disabledReason: dirty ? this.$t('LdapSettings.ImportPending') : ''
        },
        { name: 'sync', label: 'SyncSetting' }
      ]
    },
    disabled() {
      return this.testing || !this.editor.canSubmit() || this.editor.isSubmitting()
    },
    visible: {
      get() {
        return !!this.dialog
      },
      set(value) {
        if (!value) this.dialog = ''
      }
    }
  },
  methods: {
    async testConnection() {
      if (this.disabled) return
      this.testing = true
      try {
        const { category, key, connectionFields, toPayload } = this.config
        const values = this.editor.getValues()
        const fields = connectionFields(values)
        await this.editor.validateFields(fields)
        // Core only reuses the saved password for the original server URI.
        const canReusePassword =
          this.passwordConfigured &&
          values[key('SERVER_URI')].trim() === this.editor.getSavedValues()[key('SERVER_URI')]
        if (!values[key('BIND_PASSWORD')]?.trim() && !canReusePassword) {
          this.editor.setFieldError(key('BIND_PASSWORD'), this.$t('FieldRequiredError'))
          return
        }
        const data = await requestLdap(category, {
          msg_type: 'testing_config',
          ...toPayload(_.pick(values, fields))
        })
        this.$message.success(data.msg)
      } catch (error) {
        // Invalid fields are highlighted by SettingsForm, socket errors arrive as Error.
        if (error instanceof Error) this.$message.error(error.message)
      } finally {
        this.testing = false
      }
    }
  }
}
</script>
