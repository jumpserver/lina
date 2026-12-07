<template>
  <SettingsDrawer
    :visible="visible"
    :title="title"
    :close-on-click-modal="!pending"
    :close-on-press-escape="!pending"
    :before-close="beforeClose"
    destroy-on-close
    @update:visible="handleVisibleChange"
  >
    <div class="template-editor">
      <p v-if="loading" class="template-editor__notice" role="status">{{ $t('Loading') }}</p>
      <div v-else-if="!loaded" class="template-editor__failure" role="alert">
        <span>{{ requestError }}</span>
        <el-button @click="load">{{ $t('Retry') }}</el-button>
      </div>
      <div v-else class="template-editor__workspace" :class="`template-editor--${viewMode}`">
        <SettingsEditorViewMode v-model="viewMode" />
        <p v-if="requestError" class="template-editor__error" role="alert">{{ requestError }}</p>
        <div
          v-if="canEditSubject"
          v-show="viewMode !== 'preview'"
          class="template-editor__subject jms-form-controls"
        >
          <div id="notification-template-subject-label" class="template-editor__subject-label">
            <span class="template-editor__required-mark" aria-hidden="true">*</span>
            {{ $t('NotificationTemplates.PreviewSubject') }}
            <SettingsFieldDirtyIndicator :dirty="Object.hasOwn(changes, 'subject')" />
          </div>
          <SettingsInput
            class="template-editor__subject-input"
            size="small"
            required
            :value="draft.subject"
            :disabled="pending || disabled"
            :invalid="!!fieldErrors.subject"
            :aria-invalid="!!fieldErrors.subject"
            :aria-describedby="
              fieldErrors.subject ? 'notification-template-subject-error' : undefined
            "
            :maxlength="1024"
            aria-labelledby="notification-template-subject-label"
            @input="updateField('subject', $event)"
          />
          <p
            v-if="fieldErrors.subject"
            id="notification-template-subject-error"
            class="template-editor__error"
            role="alert"
          >
            {{ fieldErrors.subject }}
          </p>
        </div>
        <TemplateSubjectPreview v-show="viewMode !== 'edit'" :subject="preview?.subject" />
        <section
          v-show="viewMode !== 'preview'"
          class="template-editor__fields"
          :aria-label="$t('NotificationTemplates.EditorBody')"
        >
          <div class="template-editor__section-heading">
            <h3>
              {{ $t('NotificationTemplates.EditorBody') }}
              <SettingsFieldDirtyIndicator :dirty="bodyChanged" />
            </h3>
            <SettingsSelect
              class="template-editor__format"
              :value="draft.format"
              :options="formatOptions"
              :disabled="pending || disabled"
              :aria-label="$t('NotificationTemplates.BodyFormat')"
              @input="changeFormat"
            />
          </div>
          <TemplateBodyEditor
            ref="bodyEditor"
            :value="draft.template_content"
            :format="draft.format"
            :disabled="pending || disabled"
            :validation-error="viewMode === 'preview' ? '' : fieldErrors.template_content"
            aria-required="true"
            height="clamp(240px, 32dvh, 360px)"
            @input="updateField('template_content', $event)"
          />
          <TemplateVariables
            class="template-editor__variables"
            :variables="metadata.contexts || []"
          />
        </section>
        <section
          v-show="viewMode !== 'edit'"
          class="template-editor__preview"
          :aria-label="$t('NotificationTemplates.Preview')"
          :aria-describedby="
            viewMode === 'preview' && fieldErrors.template_content
              ? 'notification-template-preview-body-error'
              : undefined
          "
        >
          <TemplatePreview
            :preview="preview"
            :loading="previewing"
            :error="previewError"
            @retry="refreshPreview"
          />
          <p
            v-if="viewMode === 'preview' && fieldErrors.template_content"
            id="notification-template-preview-body-error"
            ref="previewBodyError"
            class="template-editor__error template-editor__preview-body-error"
            role="alert"
          >
            {{ fieldErrors.template_content }}
          </p>
        </section>
      </div>

      <SettingsDrawerActions ref="actions">
        <el-button
          type="primary"
          size="small"
          :disabled="!loaded || !hasChanges || pending || disabled"
          :loading="saving"
          @click="save"
          >{{ $t('Submit') }}</el-button
        >
        <el-button
          size="small"
          class="dialog-cancel-action"
          :disabled="pending"
          @click="discardChanges"
          >{{ $t('Cancel') }}</el-button
        >
        <el-button
          class="settings-reset-action"
          size="small"
          :disabled="!loaded || !hasChanges || pending || disabled"
          @click="resetDraft"
          >{{ $t('SettingsForm.Reset') }}</el-button
        >
        <el-button
          v-if="canRestoreDefault"
          class="settings-reset-action"
          size="small"
          :disabled="pending || disabled"
          @click="restoreVisible = true"
          >{{ $t('RestoreDefault') }}</el-button
        >
      </SettingsDrawerActions>
    </div>

    <SettingsDialog
      :visible="restoreVisible"
      :title="
        $t(
          canEditSubject
            ? 'NotificationTemplates.RestoreUserCreatedConfirm'
            : 'NotificationTemplates.RestoreConfirm'
        )
      "
      :close-on-click-modal="!restoring"
      :close-on-press-escape="!restoring"
      :before-close="beforeCloseRestore"
      width="480px"
      @update:visible="restoreVisible = $event"
      @cancel="restoreVisible = false"
    >
      <p class="template-editor__notice">
        {{
          $t(
            canEditSubject
              ? 'NotificationTemplates.RestoreUserCreatedHelp'
              : 'NotificationTemplates.RestoreHelp',
            { subject: $t('NotificationTemplates.Created') }
          )
        }}
      </p>
      <p v-if="restoreError" class="template-editor__error" role="alert">{{ restoreError }}</p>
      <template #footer>
        <el-button
          class="dialog-cancel-action"
          :disabled="restoring"
          @click="restoreVisible = false"
          >{{ $t('Cancel') }}</el-button
        >
        <el-button
          type="primary"
          :loading="restoring"
          :disabled="restoring || disabled"
          @click="restoreDefault"
          >{{ $t('Confirm') }}</el-button
        >
      </template>
    </SettingsDialog>
  </SettingsDrawer>
</template>

<script>
import {
  SettingsDialog,
  SettingsDrawer,
  SettingsDrawerActions,
  SettingsEditorViewMode,
  SettingsFieldDirtyIndicator,
  SettingsInput,
  SettingsSelect
} from '@/components/Settings'
import TemplateBodyEditor from './TemplateBodyEditor.vue'
import TemplatePreview from './TemplatePreview.vue'
import TemplateSubjectPreview from './TemplateSubjectPreview.vue'
import TemplateVariables from './TemplateVariables.vue'
import { USER_CREATED_TEMPLATE, templateDraft, templateChanges, errorText } from './templateState'
import { convertTemplateFormat, renderTemplateHtml } from './templateFormat'
import { formatTemplateSource, validateTemplateSource } from './templateSourceFormatter'

function responseFieldErrors(error) {
  const detail = error?.response?.data
  const errors = {}
  if (!detail || typeof detail !== 'object') return errors
  for (const field of ['subject', 'template_content', 'render_html']) {
    const message = errorText(detail[field], '')
    if (message) errors[field === 'render_html' ? 'template_content' : field] = message
  }
  return errors
}

async function defaultBodySources(template, draft) {
  // Older servers only expose the built-in source for original templates.
  const html =
    template.default_content ??
    (template.source === 'original'
      ? template.is_customized
        ? template.template_content
        : draft.template_content
      : null)
  if (typeof html !== 'string') return null
  const sources = { html: new Set([html]), markdown: new Set() }
  await Promise.all(
    Object.entries(sources).map(async ([format, variants]) => {
      try {
        const source = convertTemplateFormat(html, 'html', format)
        variants.add(source)
        // Switching formats also formats the result before putting it in the editor.
        variants.add(await formatTemplateSource(source, format))
      } catch {
        // A legacy template may not support formatting. Its raw source is still comparable.
      }
    })
  )
  return sources
}

export default {
  name: 'TemplateEditorDrawer',
  components: {
    SettingsDialog,
    SettingsDrawer,
    SettingsDrawerActions,
    SettingsEditorViewMode,
    SettingsFieldDirtyIndicator,
    SettingsInput,
    SettingsSelect,
    TemplateBodyEditor,
    TemplatePreview,
    TemplateSubjectPreview,
    TemplateVariables
  },
  props: {
    visible: Boolean,
    template: { type: Object, required: true },
    title: { type: String, default: '' },
    disabled: Boolean
  },
  emits: ['update:visible', 'saved'],
  data() {
    return {
      loaded: false,
      loading: false,
      saving: false,
      previewing: false,
      restoring: false,
      convertingFormat: false,
      draft: {},
      baseline: {},
      defaultBodies: null,
      formatSources: {},
      metadata: {},
      viewMode: 'both',
      fieldErrors: {},
      requestError: '',
      restoreError: '',
      restoreVisible: false,
      preview: null,
      previewError: '',
      previewVersion: 0,
      requestVersion: 0
    }
  },
  computed: {
    formatOptions() {
      return [
        { value: 'html', label: this.$t('NotificationTemplates.HTMLFormat') },
        { value: 'markdown', label: this.$t('NotificationTemplates.MarkdownFormat') }
      ]
    },
    canEditSubject() {
      return this.template.template_name === USER_CREATED_TEMPLATE
    },
    canRestoreDefault() {
      if (!this.loaded) return false
      const defaultSubject =
        this.metadata.default_subject ??
        (this.metadata.source === 'original' && !this.metadata.is_customized
          ? this.baseline.subject
          : undefined)
      return (
        (this.canEditSubject && this.draft.subject !== defaultSubject) ||
        !this.defaultBodies?.[this.draft.format]?.has(this.draft.template_content)
      )
    },
    changes() {
      return templateChanges(this.draft, this.baseline)
    },
    subjectValidationError() {
      if (!this.canEditSubject || !Object.hasOwn(this.changes, 'subject')) return ''
      if (!this.draft.subject.trim()) return this.$t('Required')
      if (Array.from(this.draft.subject).length > 1024) {
        return this.$t('SettingsForm.MaxLength', { max: 1024 })
      }
      return ''
    },
    bodyValidationError() {
      return this.bodyChanged && !this.draft.template_content.trim() ? this.$t('Required') : ''
    },
    hasChanges() {
      return this.loaded && Object.keys(this.changes).length > 0
    },
    bodyChanged() {
      return (
        Object.hasOwn(this.changes, 'template_content') || Object.hasOwn(this.changes, 'format')
      )
    },
    pending() {
      return this.loading || this.saving || this.restoring || this.convertingFormat
    }
  },
  watch: {
    hasChanges(changed) {
      if (!changed) this.$refs.actions?.clearFeedback()
    },
    viewMode() {
      this.$nextTick(() => this.$refs.bodyEditor?.refresh())
    },
    visible: {
      immediate: true,
      handler(visible) {
        if (visible) this.load()
        else this.release()
      }
    },
    disabled(disabled) {
      if (disabled) {
        this.release()
        this.$emit('update:visible', false)
      }
    }
  },
  beforeUnmount() {
    this.release()
  },
  methods: {
    async load() {
      if (!this.visible || this.disabled || this.loading) return
      this.cancelPreview()
      const version = ++this.requestVersion
      this.loading = true
      this.loaded = false
      this.requestError = ''
      this.fieldErrors = {}
      this.preview = null
      this.previewError = ''
      try {
        const metadata = this.template
        if (version !== this.requestVersion || !this.visible) return
        if (metadata.content_error) throw new Error(metadata.content_error)
        if (typeof metadata.effective_content !== 'string') {
          throw new Error(this.$t('NotificationTemplates.LoadFailed'))
        }
        if (!(await this.initializeDraft(metadata, version))) return
        this.viewMode = 'both'
        this.loaded = true
      } catch (error) {
        if (version === this.requestVersion) {
          this.requestError = errorText(error, this.$t('NotificationTemplates.LoadFailed'))
        }
      } finally {
        if (version === this.requestVersion) {
          this.loading = false
          if (this.loaded) this.schedulePreview(0)
        }
      }
    },
    async initializeDraft(metadata, version) {
      const draft = templateDraft(metadata)
      const defaults = await defaultBodySources(metadata, draft)
      if (version !== this.requestVersion || !this.visible) return false
      this.metadata = { ...metadata }
      this.draft = draft
      this.baseline = { ...draft }
      this.formatSources = {}
      this.defaultBodies = defaults
      return true
    },
    updateField(name, value) {
      if (this.pending || this.disabled || typeof value !== 'string') return
      if (name !== 'template_content' && !(name === 'subject' && this.canEditSubject)) return
      this.draft[name] = value
      delete this.fieldErrors[name]
      this.requestError = ''
      this.schedulePreview()
    },
    async changeFormat(format) {
      if (
        !this.visible ||
        !this.loaded ||
        this.pending ||
        this.disabled ||
        !['html', 'markdown'].includes(format) ||
        format === this.draft.format
      ) {
        return
      }
      const version = this.requestVersion
      this.convertingFormat = true
      this.cancelPreview()
      let converted = false
      try {
        const source = this.draft.template_content
        const previousFormat = this.draft.format
        await validateTemplateSource(source, previousFormat)
        // Recover the cached representation to retain HTML-only details, then
        // normalize the target format before publishing either value to the UI.
        const targetSource =
          this.formatSources[previousFormat] === source &&
          typeof this.formatSources[format] === 'string'
            ? this.formatSources[format]
            : convertTemplateFormat(source, previousFormat, format)
        const content = await formatTemplateSource(targetSource, format)
        if (version !== this.requestVersion || !this.visible || this.disabled) return
        this.formatSources = { [previousFormat]: source, [format]: content }
        this.draft = { ...this.draft, format, template_content: content }
        delete this.fieldErrors.template_content
        this.requestError = ''
        converted = true
      } catch (error) {
        if (version === this.requestVersion) this.handleError(error)
      } finally {
        if (version === this.requestVersion) {
          this.convertingFormat = false
          if (converted) {
            this.schedulePreview()
            this.$nextTick(() => this.$refs.bodyEditor?.refresh())
          }
        }
      }
    },
    resetDraft() {
      if (!this.visible || this.disabled || this.pending || !this.hasChanges) return
      this.draft = { ...this.baseline }
      this.formatSources = {}
      this.fieldErrors = {}
      this.requestError = ''
      this.schedulePreview(0)
    },
    validate() {
      const errors = {}
      if (this.bodyValidationError) errors.template_content = this.bodyValidationError
      if (this.subjectValidationError) errors.subject = this.subjectValidationError
      this.fieldErrors = errors
      if (!Object.keys(errors).length) return true
      this.revealFieldErrors()
      return false
    },
    revealFieldErrors() {
      if (!this.fieldErrors.template_content) {
        this.viewMode = 'edit'
        return
      }
      this.$nextTick(() => {
        const error =
          this.viewMode === 'preview'
            ? this.$refs.previewBodyError
            : this.$refs.bodyEditor?.$el?.querySelector('[role="alert"]')
        error?.scrollIntoView({ block: 'nearest' })
      })
    },
    async save() {
      if (!this.visible || this.disabled || this.pending || !this.hasChanges || !this.validate()) {
        return
      }
      const version = this.requestVersion
      const draft = { ...this.draft }
      const changes = { ...this.changes }
      const bodyChanged = this.bodyChanged
      this.saving = true
      this.cancelPreview()
      this.requestError = ''
      try {
        if (bodyChanged) {
          await validateTemplateSource(draft.template_content, draft.format)
          if (version !== this.requestVersion) return
        }
        const renderedHtml = bodyChanged
          ? renderTemplateHtml(draft.template_content, draft.format)
          : null
        const response = await this.$axios.patch(
          '/api/v1/notifications/templates/edit/',
          {
            template_name: this.template.template_name,
            ...(Object.hasOwn(changes, 'subject') ? { subject: draft.subject } : {}),
            ...(bodyChanged
              ? {
                  template_content: draft.template_content,
                  render_html: renderedHtml,
                  format: draft.format
                }
              : {})
          },
          { disableFlashErrorMsg: true }
        )
        if (version !== this.requestVersion) return
        this.baseline = { ...draft }
        this.$emit('saved', {
          ...this.metadata,
          template_name: this.template.template_name,
          ...(this.canEditSubject
            ? { editable_subject: draft.subject, subject: draft.subject }
            : {}),
          ...(bodyChanged
            ? {
                content: draft.template_content,
                effective_content: renderedHtml,
                template_content: draft.template_content,
                editor_content: draft.template_content,
                editor_format: draft.format,
                source: 'data'
              }
            : {}),
          is_customized: response?.is_customized ?? true
        })
        this.$message.success(this.$t('UpdateSuccessMsg'))
        this.$emit('update:visible', false)
      } catch (error) {
        if (version === this.requestVersion) this.handleError(error)
      } finally {
        if (version === this.requestVersion) this.saving = false
      }
    },
    handleError(error) {
      if (error?.code === 'TEMPLATE_SOURCE_INVALID') {
        this.fieldErrors = {
          template_content: this.$t('TemplateEditor.InvalidSource', {
            line: error.line,
            column: error.column,
            reason: error.reasonKey ? this.$t(error.reasonKey, { tag: error.tag }) : error.reason
          })
        }
        this.requestError = ''
        if (this.viewMode === 'preview') this.revealFieldErrors()
        else this.$nextTick(() => this.$refs.bodyEditor?.revealPosition?.(error.line, error.column))
        return
      }
      this.fieldErrors = responseFieldErrors(error)
      if (Object.keys(this.fieldErrors).length) {
        this.revealFieldErrors()
        this.requestError = ''
      } else {
        this.requestError = errorText(error, this.$t('NotificationTemplates.OperationFailed'))
      }
    },
    cancelPreview() {
      clearTimeout(this.previewTimer)
      this.previewTimer = null
      this.previewVersion++
      this.previewController?.abort()
      this.previewController = null
      this.previewing = false
    },
    schedulePreview(delay = 400) {
      this.cancelPreview()
      if (!this.visible || !this.loaded || this.disabled || this.pending) return
      this.previewError = ''
      if (this.subjectValidationError) this.fieldErrors.subject = this.subjectValidationError
      if (this.bodyValidationError) this.fieldErrors.template_content = this.bodyValidationError
      if (this.subjectValidationError || this.bodyValidationError) return
      this.previewing = true
      this.previewTimer = setTimeout(() => this.refreshPreview(), delay)
    },
    async refreshPreview() {
      this.cancelPreview()
      if (
        !this.visible ||
        !this.loaded ||
        this.disabled ||
        this.pending ||
        this.subjectValidationError ||
        this.bodyValidationError
      ) {
        return
      }
      const version = this.previewVersion
      const controller = new AbortController()
      this.previewController = controller
      this.previewing = true
      this.previewError = ''
      try {
        const preview = await this.$axios.post(
          '/api/v1/notifications/templates/preview/',
          {
            template_name: this.template.template_name,
            // Preview exactly what is in the editor, including an untouched
            // draft, rather than switching between two sources after typing.
            template_content: renderTemplateHtml(this.draft.template_content, this.draft.format),
            ...(this.canEditSubject && Object.hasOwn(this.changes, 'subject')
              ? { subject: this.draft.subject }
              : {})
          },
          { disableFlashErrorMsg: true, signal: controller.signal }
        )
        if (version !== this.previewVersion || !this.visible) return
        this.preview = preview
      } catch (error) {
        if (version !== this.previewVersion || !this.visible) return
        const fieldErrors = responseFieldErrors(error)
        if (Object.keys(fieldErrors).length) {
          Object.assign(this.fieldErrors, fieldErrors)
        } else {
          this.previewError = errorText(error, this.$t('NotificationTemplates.PreviewFailed'))
        }
      } finally {
        if (version === this.previewVersion) {
          this.previewing = false
          this.previewController = null
        }
      }
    },
    async restoreDefault() {
      if (!this.visible || this.disabled || this.pending) return
      const version = this.requestVersion
      this.restoring = true
      this.cancelPreview()
      this.restoreError = ''
      try {
        await this.$axios.post(
          '/api/v1/notifications/templates/reset/',
          {
            template_name: this.template.template_name
          },
          { disableFlashErrorMsg: true }
        )
        const metadata = (
          await this.$axios.get('/api/v1/notifications/templates/', {
            disableFlashErrorMsg: true
          })
        ).find((item) => item.template_name === this.template.template_name)
        if (version !== this.requestVersion) return
        if (!metadata || metadata.content_error || typeof metadata.effective_content !== 'string') {
          throw new Error(metadata?.content_error || this.$t('NotificationTemplates.LoadFailed'))
        }
        if (!(await this.initializeDraft(metadata, version))) return
        this.restoreVisible = false
        this.fieldErrors = {}
        this.requestError = ''
        this.$emit('saved', { ...metadata, template_name: this.template.template_name })
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch (error) {
        if (version === this.requestVersion) {
          this.restoreError = errorText(error, this.$t('NotificationTemplates.OperationFailed'))
        }
      } finally {
        if (version === this.requestVersion) {
          this.restoring = false
          this.schedulePreview(0)
        }
      }
    },
    close() {
      if (this.pending) return
      if (this.hasChanges) this.warnUnsaved()
      else this.$emit('update:visible', false)
    },
    warnUnsaved() {
      this.$nextTick(() => this.$refs.actions?.highlight())
    },
    discardChanges() {
      if (this.pending) return
      this.$refs.actions?.clearFeedback()
      this.$emit('update:visible', false)
    },
    handleVisibleChange(visible) {
      if (!visible) this.close()
    },
    beforeClose(done) {
      if (this.pending) return
      if (this.hasChanges) this.warnUnsaved()
      else done()
    },
    beforeCloseRestore(done) {
      if (!this.restoring) done()
    },
    release() {
      this.requestVersion++
      this.cancelPreview()
      this.loading = this.saving = this.previewing = this.restoring = false
      this.convertingFormat = false
      this.loaded = false
      this.restoreVisible = false
      this.$refs.actions?.clearFeedback()
      this.formatSources = {}
      this.preview = null
      this.previewError = ''
    }
  }
}
</script>

<style scoped>
.template-editor,
.template-editor__fields,
.template-editor__preview {
  min-width: 0;
}
.template-editor__workspace {
  --template-subject-width: min(100%, 440px);
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.template-editor__variables {
  margin-top: 10px;
}
.template-editor__subject {
  min-width: 0;
}
.template-editor__subject-label {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.6;
}
.template-editor__subject-input {
  width: var(--template-subject-width);
}
.template-editor__required-mark {
  margin-inline-end: 4px;
  color: var(--el-color-danger);
}
.template-editor__subject-input :deep(.el-input__wrapper) {
  border: 1px solid var(--el-border-color);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color);
  box-shadow: none;
}
.template-editor__subject-input :deep(.el-input__wrapper.is-focus) {
  border-color: var(--el-color-primary);
  background: var(--el-bg-color);
}
.template-editor__subject-input.settings-input--invalid :deep(.el-input__wrapper) {
  border-color: var(--el-color-danger);
}
.template-editor__section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.template-editor__section-heading h3 {
  display: flex;
  align-items: center;
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.6;
}
.template-editor__notice {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.template-editor__error {
  margin: 8px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.template-editor__preview-body-error {
  margin-block-start: 4px;
}
.template-editor__failure {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--el-color-danger);
  font-size: 12px;
}
</style>
