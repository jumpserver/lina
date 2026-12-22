<template>
  <el-button
    class="settings-reset-action"
    size="small"
    :disabled="disabled"
    :loading="pending === 'test'"
    @click="testConnection"
  >
    {{ $t('TestConnection') }}
  </el-button>
  <el-button
    class="settings-reset-action"
    size="small"
    :disabled="transferDisabled"
    :loading="pending === 'sync'"
    @click="openConfirmation('sync')"
    >{{ $t('AccountStorageSettings.Sync') }}</el-button
  >
  <el-button
    class="settings-reset-action"
    size="small"
    :disabled="transferDisabled"
    :loading="pending === 'restore'"
    @click="openConfirmation('restore')"
    >{{ $t('AccountStorageSettings.Restore') }}</el-button
  >
  <SettingsDialog
    :visible="confirmVisible"
    width="440px"
    :title="
      $t(
        confirmAction === 'sync' ? 'AccountStorageSettings.Sync' : 'AccountStorageSettings.Restore'
      )
    "
    @update:visible="confirmVisible = $event"
    @cancel="confirmVisible = false"
    @confirm="transfer"
  >
    {{
      $t(confirmAction === 'sync' ? 'AccountStorageSettings.SyncConfirm' : 'RestoreVaultConfirm')
    }}
  </SettingsDialog>
</template>

<script>
import { SettingsDialog } from '@/components/Settings'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { openTaskPage } from '@/utils/jms/index'
import { getProvider, toPayload } from './config'
import * as _ from 'lodash-es'

export default {
  name: 'VaultActions',
  components: { SettingsDialog },
  inheritAttrs: false,
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  data() {
    return { pending: '', confirmAction: '', confirmVisible: false }
  },
  computed: {
    backend() {
      const values = this.editor.getSavedValues()
      return values?.VAULT_ENABLED && values.VAULT_BACKEND
    },
    disabled() {
      return (
        !getProvider(this.backend) ||
        !this.editor.canSubmit() ||
        this.editor.isSubmitting() ||
        !!this.pending
      )
    },
    transferDisabled() {
      return this.disabled || this.editor.hasUnsavedChanges()
    }
  },
  methods: {
    async testConnection() {
      if (this.disabled) return
      this.pending = 'test'
      try {
        const provider = getProvider(this.backend)
        const fields = provider.fields.filter(
          (name) =>
            name !== 'VAULT_OPENBAO_CACERT_CONTENT' ||
            this.editor.getValues().VAULT_OPENBAO_VERIFY_TLS
        )
        await this.editor.validateFields(fields)
        const values = _.pick(this.editor.getValues(), fields)
        const response = await this.$axios.post(
          '/api/v1/settings/vault/' + this.backend + '/testing/',
          toPayload(values, provider)
        )
        this.$message.success(response.msg)
      } catch {
        // Field validation and the request interceptor present errors.
      } finally {
        this.pending = ''
      }
    },
    openConfirmation(action) {
      if (this.transferDisabled) return
      this.confirmAction = action
      this.confirmVisible = true
    },
    async transfer() {
      if (!this.confirmVisible || this.transferDisabled) return
      const action = this.confirmAction
      this.confirmVisible = false
      this.pending = action
      try {
        const { task } = await this.$axios.post('/api/v1/settings/vault/' + action + '/')
        openTaskPage(task)
      } catch {
        // The request interceptor presents the error.
      } finally {
        this.pending = ''
      }
    }
  }
}
</script>
