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
      :visible="visible"
      class="settings-text-editor-dialog"
      :title="title"
      :description="description"
      :description-highlights="descriptionHighlights"
      :width="markdown ? '660px' : undefined"
      :max-height="markdown ? '640px' : '560px'"
      :close-on-click-modal="!hasChanges && !pending"
      :close-on-press-escape="!hasChanges && !pending"
      :before-close="beforeClose"
      destroy-on-close
      @update:visible="handleVisibleChange"
      @cancel="closeEditor"
      @confirm="confirmEditor"
    >
      <template v-if="markdown" #header-extra>
        <span class="settings-text-editor__format" :title="$t('NotificationTemplates.BodyFormat')">
          {{ $t('NotificationTemplates.MarkdownFormat') }}
        </span>
      </template>
      <div ref="body" class="settings-text-editor__body">
        <SettingsMarkdownEditor
          v-if="markdown"
          :value="draft"
          :maxlength="maxlength"
          :disabled="isDisabled || saving"
          :aria-label="title"
          :validation-error="requestError"
          @input="updateDraft"
        />
        <SettingsVariableInput
          v-else
          :value="draft"
          :disabled="isDisabled || saving"
          :label="title"
          :variables="variables"
          :autosize="{ minRows: 4, maxRows: 8 }"
          @input="updateDraft"
        />
        <p v-if="!markdown && requestError" class="settings-text-editor__error" role="alert">
          {{ requestError }}
        </p>
      </div>
      <template #footer>
        <el-button class="dialog-cancel-action" :disabled="pending" @click="closeEditor">{{
          $t('Cancel')
        }}</el-button>
        <el-button
          type="primary"
          :loading="saving"
          :disabled="isDisabled || pending"
          @click="confirmEditor"
          >{{ $t('Confirm') }}</el-button
        >
      </template>
    </SettingsDialog>
  </div>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import SettingsDialog from './SettingsDialog.vue'
import SettingsVariableInput from './SettingsVariableInput.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsTextEditor',
  inheritAttrs: false,
  components: {
    SettingsDialog,
    SettingsVariableInput,
    SettingsMarkdownEditor: defineAsyncComponent(() => import('./SettingsMarkdownEditor.vue'))
  },
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    value: { type: String, default: '' },
    field: { type: String, required: true },
    markdown: Boolean,
    maxlength: { type: Number, default: undefined },
    disabled: Boolean,
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    descriptionHighlights: { type: Array, default: () => [] },
    variables: { type: Array, default: () => [] }
  },
  data() {
    return {
      visible: false,
      draft: '',
      initialValue: '',
      saving: false,
      requestError: '',
      requestVersion: 0,
      unregisterEditor: null,
      unregisterFieldDraft: null
    }
  },
  computed: {
    isDisabled() {
      return this.disabled || this.settingsEditorContext?.canSubmit() === false
    },
    hasChanges() {
      return this.draft !== this.initialValue
    },
    pending() {
      return this.saving || !!this.settingsEditorContext?.isSubmitting?.()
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
    this.unregisterFieldDraft = this.settingsEditorContext?.registerFieldDraft?.(
      this.field,
      () => this.visible && this.hasChanges
    )
  },
  deactivated() {
    this.releaseDraft()
  },
  beforeUnmount() {
    this.releaseDraft()
    this.unregisterEditor?.()
    this.unregisterFieldDraft?.()
  },
  methods: {
    openEditor() {
      if (this.isDisabled || this.pending || this.visible) return
      this.initialValue = this.value
      this.draft = this.value
      this.requestError = ''
      this.visible = true
    },
    closeEditor() {
      if (this.pending) return
      this.releaseDraft()
    },
    handleVisibleChange(visible) {
      if (!visible) this.closeEditor()
    },
    beforeClose(done) {
      if (!this.pending) done()
    },
    updateDraft(value) {
      if (this.isDisabled || this.saving) return
      this.draft = value
      this.requestError = ''
    },
    releaseDraft() {
      this.requestVersion++
      this.visible = false
      this.draft = ''
      this.initialValue = ''
      this.requestError = ''
      this.saving = false
    },
    async confirmEditor() {
      if (this.isDisabled || this.pending || !this.visible) return
      if (!this.hasChanges) {
        this.closeEditor()
        return
      }
      const submitted = this.draft
      const version = ++this.requestVersion
      this.saving = true
      this.requestError = ''
      try {
        if (!this.field || !this.settingsEditorContext?.saveFields) {
          throw new Error(this.$t('SetFailed'))
        }
        // Dialog drafts stay local until this independent field save succeeds.
        // The shared context reconciles confirmed values and shows the toast.
        await this.settingsEditorContext.saveFields({ [this.field]: submitted })
        if (version !== this.requestVersion) return
        this.releaseDraft()
      } catch (error) {
        if (version !== this.requestVersion) return
        const data = error?.response?.data
        const detail = data?.[this.field] || data?.non_field_errors || data?.detail
        this.requestError = Array.isArray(detail)
          ? detail.filter((item) => typeof item === 'string').join(' ') || this.$t('SetFailed')
          : typeof detail === 'string'
            ? detail
            : this.$t('SetFailed')
      } finally {
        if (version === this.requestVersion) this.saving = false
      }
    }
  }
}
</script>

<style scoped>
.settings-text-editor {
  min-width: 0;
}

.settings-text-editor__format {
  display: inline-block;
  padding: 1px 7px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 16px;
}

.settings-text-editor__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.settings-text-editor__error {
  margin: 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
</style>
