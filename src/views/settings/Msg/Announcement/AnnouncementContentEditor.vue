<template>
  <div class="announcement-editor">
    <SettingsEditorViewMode v-model="mode" />
    <div class="announcement-editor__panes">
      <div v-show="mode !== 'preview'" class="announcement-editor__pane">
        <div class="announcement-editor__edit-heading">
          <h4>{{ $t('NotificationTemplates.EditorBody') }}</h4>
          <span :title="$t('NotificationTemplates.BodyFormat')">
            {{ $t('NotificationTemplates.MarkdownFormat') }}
          </span>
        </div>
        <SettingsBodyEditor
          ref="editor"
          format="markdown"
          height="clamp(180px, 24dvh, 240px)"
          :value="text"
          :disabled="disabled"
          :aria-label="$t('NotificationTemplates.EditorBody')"
          :validation-error="mode === 'preview' ? '' : fieldError"
          :aria-required="!!draft.ANNOUNCEMENT_ENABLED"
          @input="updateText"
          @blur="finishEdit"
        />
      </div>
      <div v-show="mode !== 'edit'" class="announcement-editor__pane">
        <h4 v-if="mode === 'both'">{{ $t('NotificationTemplates.Preview') }}</h4>
        <SettingsResizablePreview
          class="announcement-editor__preview"
          :aria-describedby="mode === 'preview' && fieldError ? previewErrorId : undefined"
        >
          <template v-if="mode !== 'edit'">
            <AnnouncementTitle class="el-dialog__title" :subject="draft.SUBJECT" />
            <AnnouncementContent :content="text" :link="draft.LINK" />
          </template>
        </SettingsResizablePreview>
        <p
          v-if="mode === 'preview' && fieldError"
          :id="previewErrorId"
          class="announcement-editor__error"
          role="alert"
        >
          {{ fieldError }}
        </p>
      </div>
    </div>
  </div>
</template>

<script>
import { useId } from 'vue'
import { useFormItem } from 'element-plus'
import SettingsBodyEditor from '@/components/Settings/SettingsBodyEditor.vue'
import SettingsEditorViewMode from '@/components/Settings/SettingsEditorViewMode.vue'
import SettingsResizablePreview from '@/components/Settings/SettingsResizablePreview.vue'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import AnnouncementContent from '@/components/Widgets/Announcement/AnnouncementContent.vue'
import AnnouncementTitle from '@/components/Widgets/Announcement/AnnouncementTitle.vue'
import { sanitizeMarkdownContent } from '@/components/Widgets/MarkDown/sanitize'

export default {
  name: 'AnnouncementContentEditor',
  components: {
    AnnouncementContent,
    AnnouncementTitle,
    SettingsBodyEditor,
    SettingsEditorViewMode,
    SettingsResizablePreview
  },
  inheritAttrs: false,
  inject: { settingsEditor: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    value: { type: String, default: '' },
    disabled: Boolean
  },
  emits: ['input', 'change', 'blur'],
  setup() {
    return { formItem: useFormItem().formItem, previewErrorId: useId() }
  },
  data() {
    return { mode: 'both', text: sanitizeMarkdownContent(this.value) }
  },
  computed: {
    draft() {
      return this.settingsEditor?.getValues() || {}
    },
    fieldError() {
      return this.formItem?.validateState === 'error' ? this.formItem.validateMessage : ''
    }
  },
  watch: {
    value(value) {
      // Keep the selection while typing, but replace the draft on a form reset.
      if (value !== sanitizeMarkdownContent(this.text)) this.text = sanitizeMarkdownContent(value)
    },
    mode() {
      this.$nextTick(() => this.$refs.editor?.refresh())
    }
  },
  methods: {
    updateText(value) {
      this.text = value
      this.$emit('input', sanitizeMarkdownContent(value))
    },
    finishEdit(event) {
      this.text = sanitizeMarkdownContent(this.text)
      this.$emit('change', this.text)
      this.$emit('blur', event)
      this.$nextTick(() => this.formItem?.validate('blur', () => {}))
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/components/Widgets/Announcement/surface' as announcement;

.announcement-editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  min-width: 0;
  width: 100%;
}

.announcement-editor > .segmented-control {
  justify-self: start;
}

.announcement-editor__panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  width: announcement.$width;
}

.announcement-editor__pane {
  min-width: 0;
}

.announcement-editor .announcement-editor__preview {
  background-color: var(--el-bg-color);
}

.announcement-editor__error {
  margin: 6px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.announcement-editor__pane h4 {
  margin: 0 0 6px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 500;
}

.announcement-editor__edit-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-block-end: 6px;
}

.announcement-editor__edit-heading h4 {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}

.announcement-editor__edit-heading span {
  flex-shrink: 0;
  padding: 1px 7px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}
</style>
