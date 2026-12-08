<template>
  <el-button class="settings-manage-button" :disabled="disabled" @click="visible = true">
    {{ $t('RestoreButton') }}
  </el-button>
  <SettingsDialog
    v-model:visible="visible"
    width="440px"
    :title="$t('AppearanceSettings.ResetTitle')"
    :close-on-click-modal="!saving"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    @cancel="visible = false"
    @confirm="restore"
  >
    {{ $t('AppearanceSettings.ResetConfirm') }}
    <template #footer>
      <el-button class="dialog-cancel-action" :disabled="saving" @click="visible = false">
        {{ $t('Cancel') }}
      </el-button>
      <el-button
        type="danger"
        :loading="saving"
        :disabled="disabled || editor.isSubmitting()"
        @click="restore"
      >
        {{ $t('Confirm') }}
      </el-button>
    </template>
  </SettingsDialog>
</template>

<script>
import { SettingsDialog } from '@/components/Settings'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { getInterfaceInfo, restoreInterface } from '@/api/interface'

export default {
  name: 'RestoreAppearance',
  inheritAttrs: false,
  components: { SettingsDialog },
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: {
    disabled: Boolean,
    fields: { type: Array, required: true }
  },
  data() {
    return { visible: false, saving: false }
  },
  methods: {
    async restore() {
      if (!this.visible || this.disabled || this.saving || this.editor.isSubmitting()) return
      this.saving = true
      try {
        await this.editor.runFieldAction({
          fields: this.fields,
          perform: async () => {
            await restoreInterface()
            // The restore endpoint only acknowledges the reset. Default assets and
            // product names can differ by installation, so read the effective values.
            return getInterfaceInfo()
          }
        })
        this.visible = false
      } catch {
        this.$message.error(this.$t('SetFailed'))
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
