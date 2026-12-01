<template>
  <div class="settings-text-editor">
    <el-button
      class="settings-manage-button"
      :disabled="isDisabled"
      :aria-label="`${title}: ${$t('SettingsForm.Manage')}`"
      @click="openEditor"
    >
      {{ $t('SettingsForm.Manage') }}
    </el-button>
    <SettingsDialog
      v-model:visible="visible"
      class="settings-text-editor-dialog"
      :title="title"
      max-height="560px"
      :close-on-click-modal="!hasChanges"
      :close-on-press-escape="!hasChanges"
      destroy-on-close
      @cancel="closeEditor"
      @confirm="confirmEditor"
    >
      <div ref="body" class="settings-text-editor__body">
        <SettingsVariableInput
          :value="draft"
          :disabled="isDisabled"
          :label="title"
          :variables="variables"
          :description="description"
          :autosize="{ minRows: 4, maxRows: 8 }"
          @input="draft = $event"
        />
      </div>
    </SettingsDialog>
  </div>
</template>

<script>
import SettingsDialog from './SettingsDialog.vue'
import SettingsVariableInput from './SettingsVariableInput.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsTextEditor',
  inheritAttrs: false,
  components: { SettingsDialog, SettingsVariableInput },
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    value: { type: String, default: '' },
    disabled: Boolean,
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    variables: { type: Array, default: () => [] }
  },
  emits: ['input'],
  data() {
    return { visible: false, draft: '', initialValue: '', unregisterEditor: null }
  },
  computed: {
    isDisabled() {
      return this.disabled || this.settingsEditorContext?.canSubmit() === false
    },
    hasChanges() {
      return this.draft !== this.initialValue
    }
  },
  watch: {
    isDisabled(disabled) {
      if (disabled) this.closeEditor()
    }
  },
  mounted() {
    this.unregisterEditor = this.settingsEditorContext?.register(
      (target) => this.visible && this.$refs.body?.closest('.el-dialog')?.contains(target)
    )
  },
  deactivated() {
    this.closeEditor()
  },
  beforeUnmount() {
    this.unregisterEditor?.()
  },
  methods: {
    openEditor() {
      if (this.isDisabled || this.visible) return
      this.initialValue = this.value
      this.draft = this.value
      this.visible = true
    },
    closeEditor() {
      this.visible = false
    },
    confirmEditor() {
      if (this.isDisabled) return
      // The page owns validation and persistence; confirming only updates its draft.
      if (this.hasChanges) this.$emit('input', this.draft)
      this.closeEditor()
    }
  }
}
</script>

<style scoped>
.settings-text-editor {
  min-width: 0;
}

.settings-text-editor__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
</style>
