<template>
  <div class="settings-certificate-input">
    <div class="settings-certificate-input__editor">
      <header class="settings-certificate-input__header">
        <div
          v-if="editing"
          class="settings-certificate-input__modes"
          :class="{ 'is-unavailable': isDisabled }"
          role="group"
          :aria-label="$t('SettingsCertificate.InputMethod')"
        >
          <el-button
            :class="{ 'is-selected': mode === 'upload' }"
            :aria-pressed="mode === 'upload'"
            :disabled="isDisabled || mode === 'upload'"
            @click="switchMode('upload')"
            >{{ $t('SettingsCertificate.Upload') }}</el-button
          >
          <el-button
            :class="{ 'is-selected': mode === 'paste' }"
            :aria-pressed="mode === 'paste'"
            :disabled="isDisabled || mode === 'paste'"
            @click="switchMode('paste')"
            >{{ $t('SettingsCertificate.Paste') }}</el-button
          >
        </div>
        <span v-else class="settings-certificate-input__title">{{ savedTitle }}</span>
        <div
          v-if="headerStatus || !editing || savedSummary"
          class="settings-certificate-input__header-end"
        >
          <span v-if="headerStatus" class="settings-certificate-input__status" role="status">{{
            headerStatus
          }}</span>
          <div v-if="!editing || savedSummary" class="settings-certificate-input__actions">
            <el-button
              v-if="editing"
              class="settings-certificate-input__text-action"
              text
              :disabled="isDisabled"
              @click="cancelReplacement"
              >{{ $t('SettingsCertificate.CancelReplace') }}</el-button
            >
            <template v-else>
              <el-button
                class="settings-certificate-input__text-action"
                text
                :disabled="isDisabled"
                @click="replace"
                >{{ $t('SettingsCertificate.Replace') }}</el-button
              >
              <el-button
                v-if="clearCertificate"
                text
                type="danger"
                :disabled="isDisabled"
                @click="openClear"
                >{{ $t('SettingsCertificate.Clear') }}</el-button
              >
            </template>
          </div>
        </div>
      </header>
      <div class="settings-certificate-input__body">
        <input
          v-if="editing && mode === 'upload'"
          ref="file"
          type="file"
          :accept="accept"
          :aria-required="isRequired"
          hidden
          :disabled="isDisabled"
          @change="readFile"
        />
        <div
          v-if="editing && mode === 'upload' && !hasPreview"
          class="settings-certificate-input__upload"
          :aria-busy="reading || checking"
        >
          <p v-if="reading || checking" role="status" class="settings-certificate-input__progress">
            {{ $t('SettingsCertificate.Checking') }}
          </p>
          <template v-else>
            <el-icon class="settings-certificate-input__upload-icon"><DocumentAdd /></el-icon>
            <el-button :disabled="isDisabled" @click="$refs.file.click()">{{
              $t(value.filename ? 'SettingsCertificate.Reselect' : 'SettingsCertificate.Choose')
            }}</el-button>
            <p class="settings-certificate-input__help">
              {{ $t('SettingsCertificate.UploadHelp') }}
            </p>
          </template>
        </div>
        <SettingsInput
          v-if="editing && mode === 'paste'"
          class="settings-certificate-input__paste"
          :value="value.content || ''"
          :disabled="isDisabled"
          :aria-label="label"
          :aria-required="isRequired"
          type="textarea"
          :autosize="{ minRows: 5, maxRows: 8 }"
          placeholder="-----BEGIN CERTIFICATE-----"
          @input="setContent($event, '')"
        />
        <p
          v-if="editing && value.filename && !value.summary && !reading && !checking"
          class="settings-certificate-input__filename"
        >
          {{ value.filename }}
        </p>
        <p
          v-if="editing && mode === 'paste' && (reading || checking)"
          role="status"
          class="settings-certificate-input__progress"
        >
          {{ $t('SettingsCertificate.Checking') }}
        </p>
        <p v-if="error" role="alert" class="settings-certificate-input__error">{{ error }}</p>
        <SettingsCertificateSummary
          v-if="shownSummary"
          :class="{
            'settings-certificate-input__summary--separated':
              editing && (mode === 'paste' || !hasPreview)
          }"
          :summary="shownSummary"
          :status="editing && !hasPreview ? $t('SettingsCertificate.Current') : ''"
          embedded
        >
          <template v-if="editing && mode === 'upload' && hasPreview" #actions>
            <el-button
              class="settings-certificate-input__text-action"
              text
              :disabled="isDisabled"
              @click="$refs.file.click()"
              >{{ $t('SettingsCertificate.Reselect') }}</el-button
            >
          </template>
        </SettingsCertificateSummary>
      </div>
      <footer v-if="editing || footerDescription" class="settings-certificate-input__footer">
        <div class="settings-certificate-input__footer-help">
          <span v-if="editing">{{
            mode === 'paste'
              ? $t('SettingsCertificate.PasteHelp')
              : $t('SettingsCertificate.Format', { size: Math.ceil(maxBytes / 1024) })
          }}</span>
          <span v-if="footerDescription">{{ footerDescription }}</span>
        </div>
      </footer>
    </div>
    <SettingsDialog
      :visible="clearVisible"
      :title="$t('SettingsCertificate.ClearTitle')"
      width="440px"
      :show-close="!clearing"
      :close-on-click-modal="!clearing"
      :close-on-press-escape="!clearing"
      :before-close="beforeClearClose"
      @update:visible="setClearVisible"
      @cancel="setClearVisible(false)"
    >
      <div ref="clearBody" class="settings-certificate-input__clear-body">
        <p>{{ $t('SettingsCertificate.ClearHelp') }}</p>
        <p v-if="resolvedClearDescription" class="settings-certificate-input__help">
          {{ resolvedClearDescription }}
        </p>
        <p v-if="clearError" role="alert" class="settings-certificate-input__error">
          {{ clearError }}
        </p>
      </div>
      <template #footer>
        <el-button
          class="dialog-cancel-action"
          :disabled="clearing"
          @click="setClearVisible(false)"
          >{{ $t('Cancel') }}</el-button
        >
        <el-button type="danger" :loading="clearing" :disabled="isDisabled" @click="confirmClear">{{
          resolvedClearConfirmText
        }}</el-button>
      </template>
    </SettingsDialog>
  </div>
</template>
<script>
import isEqual from 'lodash/isEqual'
import SettingsInput from './SettingsInput.vue'
import SettingsCertificateSummary from './SettingsCertificateSummary.vue'
import SettingsDialog from './SettingsDialog.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsCertificateInput',
  inheritAttrs: false,
  components: { SettingsInput, SettingsCertificateSummary, SettingsDialog },
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    value: { type: Object, default: () => ({ content: '', filename: '', summary: null }) },
    field: { type: String, default: '' },
    label: { type: String, default: '' },
    disabled: Boolean,
    preview: { type: Function, required: true },
    maxBytes: { type: Number, default: 1024 * 1024 },
    accept: { type: String, default: '.pem,.crt,.cer' },
    description: { type: String, default: '' },
    savedDescription: { type: String, default: '' },
    inactive: { type: [Boolean, Function], default: false },
    required: { type: [Boolean, Function], default: false },
    clearCertificate: { type: Function, default: null },
    clearDescription: { type: [String, Function], default: '' },
    clearConfirmText: { type: [String, Function], default: '' }
  },
  emits: ['input'],
  data() {
    return {
      mode: 'upload',
      editing: true,
      savedSummary: null,
      reading: false,
      checking: false,
      error: '',
      version: 0,
      timer: null,
      lastEmitted: null,
      clearVisible: false,
      clearing: false,
      clearError: '',
      clearVersion: 0,
      unregisterEditor: null
    }
  },
  computed: {
    isDisabled() {
      return (
        this.disabled ||
        this.clearing ||
        this.settingsEditorContext?.isSubmitting() ||
        this.settingsEditorContext?.canSubmit() === false
      )
    },
    shownSummary() {
      return this.value.content ? this.value.summary || this.savedSummary : this.savedSummary
    },
    hasPreview() {
      return !!(
        this.value.content &&
        !this.value.invalid &&
        !this.value.summary?.invalid &&
        this.value.summary?.certificates?.length
      )
    },
    isRequired() {
      return !!this.resolveProp(this.required)
    },
    isInactive() {
      return !!this.resolveProp(this.inactive)
    },
    savedTitle() {
      const title = this.$t('SettingsCertificate.SavedTitle')
      if (!this.isInactive) return title
      const status = this.$t('SettingsCertificate.Inactive')
      return /^zh(?:[-_]|$)/i.test(String(this.$i18n.locale))
        ? `${title}（${status}）`
        : `${title} (${status})`
    },
    headerStatus() {
      if (!this.editing) return ''
      if (this.value.content) return this.$t('SettingsCertificate.Pending')
      if (this.isInactive) return this.$t('SettingsCertificate.Inactive')
      return ''
    },
    footerDescription() {
      return !this.editing && this.savedDescription ? this.savedDescription : this.description
    },
    resolvedClearDescription() {
      return this.resolveProp(this.clearDescription)
    },
    resolvedClearConfirmText() {
      return this.resolveProp(this.clearConfirmText) || this.$t('SettingsCertificate.ClearConfirm')
    }
  },
  watch: {
    value: {
      immediate: true,
      handler(value) {
        if (isEqual(value, this.lastEmitted)) return
        this.cancelPending()
        this.lastEmitted = null
        if (!value.content) {
          this.savedSummary = value.summary || null
          this.editing = !this.savedSummary
          this.mode = 'upload'
          this.error = ''
        } else {
          this.savedSummary =
            this.settingsEditorContext?.getSavedValues()?.[this.field]?.summary || this.savedSummary
          this.mode = value.filename ? 'upload' : 'paste'
          this.editing = true
          if (!value.summary) this.schedulePreview(value.content, value.filename || '')
        }
      }
    }
  },
  mounted() {
    this.unregisterEditor = this.settingsEditorContext?.register(
      (target) => this.clearVisible && this.$refs.clearBody?.closest('.el-dialog')?.contains(target)
    )
  },
  deactivated() {
    this.cancelPending()
    this.clearVersion++
    this.clearVisible = false
  },
  activated() {
    if (this.value.content && !this.value.summary) {
      this.schedulePreview(this.value.content, this.value.filename || '')
    }
  },
  beforeUnmount() {
    this.cancelPending()
    this.clearVersion++
    this.unregisterEditor?.()
  },
  methods: {
    resolveProp(value) {
      return typeof value === 'function' ? value(this.settingsEditorContext) : value
    },
    emitValue(value) {
      this.lastEmitted = value
      this.$emit('input', value)
    },
    cancelPending() {
      this.version++
      clearTimeout(this.timer)
      this.reading = false
      this.checking = false
    },
    replace() {
      if (!this.isDisabled) {
        this.editing = true
        this.mode = 'upload'
        this.error = ''
      }
    },
    cancelReplacement() {
      if (this.isDisabled) return
      this.cancelPending()
      this.error = ''
      this.mode = 'upload'
      this.editing = !this.savedSummary
      this.emitValue({ content: '', filename: '', summary: this.savedSummary })
    },
    openClear() {
      if (this.isDisabled || !this.savedSummary || !this.clearCertificate) return
      this.clearError = ''
      this.clearVisible = true
    },
    setClearVisible(visible) {
      if (!this.clearing) this.clearVisible = visible
    },
    beforeClearClose(done) {
      if (!this.clearing) done()
    },
    async confirmClear() {
      if (this.isDisabled || !this.clearVisible || !this.clearCertificate) return
      const version = ++this.clearVersion
      this.cancelPending()
      this.clearing = true
      this.clearError = ''
      try {
        // The caller owns persistence and saved-field reconciliation. Clearing
        // must never become an empty upload draft or erase unrelated edits.
        await this.clearCertificate(this.settingsEditorContext)
        if (version !== this.clearVersion) return
        this.savedSummary =
          this.settingsEditorContext?.getSavedValues()?.[this.field]?.summary || null
        this.clearVisible = false
      } catch (error) {
        if (version !== this.clearVersion) return
        const detail = error.response?.data?.detail
        this.clearError =
          typeof detail === 'string' ? detail : this.$t('SettingsCertificate.ClearFailed')
      } finally {
        this.clearing = false
      }
    },
    switchMode(mode) {
      if (this.isDisabled || mode === this.mode) return
      this.cancelPending()
      this.mode = mode
      this.error = ''
      this.emitValue({ content: '', filename: '', summary: this.savedSummary })
    },
    setContent(content, filename) {
      if (this.isDisabled) return
      this.cancelPending()
      this.error = ''
      if (!content.trim()) {
        this.emitValue({ content: '', filename: '', summary: this.savedSummary })
        return
      }
      this.emitValue({ content, filename, summary: null })
      this.schedulePreview(content, filename)
    },
    schedulePreview(content, filename) {
      const version = ++this.version
      clearTimeout(this.timer)
      if (new TextEncoder().encode(content).length > this.maxBytes) {
        this.error = this.$t('SettingsForm.FileSizeLimit', {
          size: Math.ceil(this.maxBytes / 1024)
        })
        return
      }
      this.checking = true
      this.timer = setTimeout(async () => {
        try {
          const summary = await this.preview(content, filename)
          if (version !== this.version) return
          if (!summary?.certificates?.length) throw new Error('Invalid certificate summary')
          this.emitValue({ content, filename, summary })
        } catch (error) {
          if (version !== this.version) return
          const detail = error.response?.data?.content
          this.error = Array.isArray(detail)
            ? detail.join(' ')
            : typeof detail === 'string'
              ? detail
              : this.$t('SettingsCertificate.PreviewFailed')
        } finally {
          if (version === this.version) this.checking = false
        }
      }, 350)
    },
    async readFile(event) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file || this.isDisabled || this.reading) return
      this.cancelPending()
      this.error = ''
      // Do not leave an older valid candidate selectable after a failed upload.
      this.emitValue({ content: '', filename: file.name, summary: null, invalid: true })
      if (file.size > this.maxBytes) {
        this.error = this.$t('SettingsForm.FileSizeLimit', {
          size: Math.ceil(this.maxBytes / 1024)
        })
        return
      }
      const version = ++this.version
      this.reading = true
      try {
        const content = await file.text()
        if (version !== this.version || this.isDisabled) return
        if (!content.trim()) {
          this.error = this.$t('SettingsCertificate.PreviewFailed')
          return
        }
        this.setContent(content, file.name)
      } catch {
        if (version === this.version) this.error = this.$t('SettingsForm.FileReadFailed')
      } finally {
        if (version === this.version) this.reading = false
      }
    }
  }
}
</script>
<style scoped>
.settings-certificate-input {
  min-width: 0;
}
.settings-certificate-input__editor {
  --settings-action-font-weight: 400;
  container: certificate-editor / inline-size;
  overflow: clip;
  min-width: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-bg-color);
}
.settings-certificate-input__header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0 8px;
  min-height: 40px;
  border-bottom: 1px solid var(--el-border-color);
  background: var(--el-fill-color-light);
}
.settings-certificate-input__modes {
  display: flex;
  align-self: stretch;
  max-width: 100%;
}
.settings-certificate-input__modes .el-button {
  margin: 0;
  border: 0;
  border-inline: 1px solid transparent;
  background-color: transparent;
  border-radius: 0;
  padding: 10px 16px;
  height: auto;
  min-height: 40px;
  font-size: 12px;
  line-height: 18px;
}
.settings-certificate-input__modes .el-button:first-child {
  border-inline-start: 0;
}
.settings-certificate-input__modes .el-button:not(.is-disabled):hover {
  background-color: var(--el-fill-color);
}
.settings-certificate-input__modes .el-button.is-selected {
  border-inline-color: var(--el-border-color);
  background-color: var(--el-bg-color);
  box-shadow: 0 1px var(--el-bg-color);
}
.settings-certificate-input__modes:not(.is-unavailable) .el-button.is-selected {
  --el-button-disabled-text-color: var(--el-text-color-regular);
  color: var(--el-text-color-regular);
  cursor: default;
}
.settings-certificate-input__title {
  padding: 10px 16px;
  font-size: 12px;
}
.settings-certificate-input__header-end {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  max-width: 100%;
  margin-inline-start: auto;
}
.settings-certificate-input__status {
  padding: 6px 8px;
  font-size: 12px;
  color: var(--color-text-secondary);
}
.settings-certificate-input__actions {
  display: flex;
  align-items: center;
  padding: 5px 8px;
}
.settings-certificate-input__actions .el-button + .el-button {
  margin-inline-start: 4px;
}
.settings-certificate-input__actions .el-button,
.settings-certificate-input__body :deep(.el-button) {
  border-radius: var(--list-corner-radius, 4px);
  font-size: 12px;
}
.settings-certificate-input__text-action {
  transition:
    background-color 150ms ease,
    color 150ms ease;
}
.settings-certificate-input__text-action:not(.is-disabled):hover {
  background-color: var(--el-fill-color);
}
.settings-certificate-input__text-action:not(.is-disabled):active {
  background-color: var(--el-fill-color-dark);
}
.settings-certificate-input__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 18px 16px;
}
.settings-certificate-input__upload {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-height: 132px;
  gap: 10px;
  text-align: center;
}
.settings-certificate-input__upload-icon {
  font-size: 24px;
  color: var(--color-text-secondary);
}
.settings-certificate-input__paste.settings-input.el-textarea :deep(.el-textarea__inner) {
  border: 1px solid var(--el-border-color);
  padding: 8px 10px;
  background: var(--el-bg-color);
  box-shadow: none;
  font-size: 12px;
  line-height: 1.9;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}
.settings-certificate-input__paste.settings-input.el-textarea:not(.is-disabled)
  :deep(.el-textarea__inner:focus) {
  border-color: var(--el-color-primary);
}
.settings-certificate-input__body .settings-certificate-input__summary--separated {
  padding-top: 14px;
  border-top: 1px solid var(--el-border-color-light);
}
.settings-certificate-input__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 9px 16px;
  border-top: 1px solid var(--el-border-color);
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}
.settings-certificate-input__footer-help {
  flex: 1;
  min-width: min(100%, 160px);
  word-break: normal;
  overflow-wrap: anywhere;
}
.settings-certificate-input__footer-help span + span::before {
  content: ' · ';
}
.settings-certificate-input__help,
.settings-certificate-input__progress,
.settings-certificate-input__error,
.settings-certificate-input__filename {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  word-break: normal;
  overflow-wrap: anywhere;
}
.settings-certificate-input__help,
.settings-certificate-input__progress {
  color: var(--color-text-secondary);
}
.settings-certificate-input__progress {
  text-align: center;
}
.settings-certificate-input__error {
  color: var(--el-color-danger);
}
.settings-certificate-input__clear-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  word-break: normal;
  overflow-wrap: anywhere;
}
.settings-certificate-input__clear-body p {
  margin: 0;
}
@container certificate-editor (max-width: 360px) {
  .settings-certificate-input__modes .el-button {
    padding-inline: 12px;
  }
  .settings-certificate-input__body,
  .settings-certificate-input__footer {
    padding-inline: 12px;
  }
  .settings-certificate-input__status {
    padding-inline: 12px;
  }
}
@media (pointer: coarse) {
  .settings-certificate-input__modes .el-button {
    min-height: 44px;
  }
  .settings-certificate-input__paste.settings-input.el-textarea :deep(.el-textarea__inner) {
    font-size: 16px;
  }
}
</style>
