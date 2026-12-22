<template>
  <div v-if="editor.canSubmit() && names.every((name) => Object.hasOwn(defaults, name))">
    <SettingsCardRestore
      :title="title"
      :names="names"
      :defaults="defaults"
      :disabled="editor.isSubmitting()"
      @restore="visible = true"
    />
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
      {{ $t('AppearanceSettings.ResetConfirm', { name: $t(title) }) }}
      <template #footer>
        <el-button class="dialog-cancel-action" :disabled="saving" @click="visible = false">
          {{ $t('Cancel') }}
        </el-button>
        <el-button
          type="danger"
          :loading="saving"
          :disabled="!editor.canSubmit() || editor.isSubmitting()"
          @click="restore"
        >
          {{ $t('Confirm') }}
        </el-button>
      </template>
    </SettingsDialog>
  </div>
</template>

<script>
import { SettingsDialog } from '@/components/Settings'
import SettingsCardRestore from '@/components/Settings/SettingsCardRestore.vue'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { updateInterface } from '@/api/interface'

export default {
  name: 'RestoreAppearance',
  components: { SettingsCardRestore, SettingsDialog },
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: {
    title: { type: String, required: true },
    names: { type: Array, required: true },
    defaults: { type: Object, required: true }
  },
  data() {
    return { visible: false, saving: false }
  },
  methods: {
    async restore() {
      if (!this.visible || !this.editor.canSubmit() || this.saving || this.editor.isSubmitting()) {
        return
      }
      this.saving = true
      try {
        // Clear overrides so localized names, footers and images follow installation defaults.
        const overrides = { theme: this.defaults.theme, footer_content: '' }
        const changes = Object.fromEntries(
          this.names.map((name) => [name, overrides[name] ?? null])
        )
        await this.editor.runFieldAction({
          fields: this.names,
          replaceDraft: true,
          perform: () => updateInterface(changes)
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
