<template>
  <div
    class="template-body-editor"
    :class="{ 'template-body-editor--markdown': format === 'markdown' }"
  >
    <div
      class="template-body-editor__toolbar"
      role="group"
      :aria-label="$t('TemplateEditor.Formatting')"
    >
      <div
        v-for="(group, index) in toolbarGroups"
        :key="index"
        class="template-body-editor__tool-group"
      >
        <button
          v-for="action in group"
          :key="action.command"
          type="button"
          class="template-body-editor__tool"
          v-button-tooltip="action.label"
          :aria-label="action.label"
          :disabled="disabled"
          @mousedown.prevent
          @click="formatSelection(action.command)"
        >
          <i :class="['fa-solid', action.icon]" aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        class="template-body-editor__tool template-body-editor__format"
        v-button-tooltip="$t('TemplateEditor.Format')"
        :aria-label="$t('TemplateEditor.Format')"
        :aria-busy="formatting"
        :disabled="disabled || formatting"
        @mousedown.prevent
        @click="formatSource"
      >
        <i
          :class="formatting ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-align-left'"
          aria-hidden="true"
        />
        <span>{{ $t('TemplateEditor.Format') }}</span>
      </button>
    </div>
    <div class="template-body-editor__source" :class="{ 'has-count': showCount }">
      <Codemirror
        :model-value="value"
        :disabled="disabled"
        :extensions="extensions"
        :style="editorStyle"
        :tab-size="2"
        :indent-with-tab="true"
        @update:model-value="handleInput"
        @ready="handleReady"
      />
      <span v-if="showCount" class="template-body-editor__count">
        <span :class="{ 'is-over-limit': maxlength != null && characterCount > maxlength }">{{
          characterCount
        }}</span>
        <span>/{{ maxlength ?? '∞' }}</span>
      </span>
    </div>
    <p v-if="editorError" :id="errorId" class="template-body-editor__error" role="alert">
      {{ editorError }}
    </p>
  </div>
</template>

<script>
import { markRaw, useId } from 'vue'
import { Codemirror } from 'vue-codemirror'
import { basicSetup, EditorView } from 'codemirror'
import { html } from '@codemirror/lang-html'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { createMarkdownEdit } from './bodyEditor/markdownToolbar'
import { createHtmlEdit } from './bodyEditor/htmlToolbar'
import { formatBodySource } from './bodyEditor/formatSource'
import { foldMarkers } from './bodyEditor/foldMarkers'
import { observeGutterWidth } from './bodyEditor/gutterWidth'

export default {
  name: 'SettingsBodyEditor',
  components: { Codemirror },
  props: {
    value: { type: String, default: '' },
    format: {
      type: String,
      default: 'html',
      validator: (value) => ['html', 'markdown'].includes(value)
    },
    formatter: { type: Function, default: formatBodySource },
    id: { type: String, default: undefined },
    ariaLabel: { type: String, default: '' },
    ariaLabelledby: { type: String, default: undefined },
    ariaDescribedby: { type: String, default: undefined },
    validationError: { type: String, default: '' },
    ariaInvalid: { type: [Boolean, String], default: undefined },
    ariaRequired: { type: [Boolean, String], default: undefined },
    disabled: Boolean,
    showCount: Boolean,
    maxlength: { type: Number, default: undefined },
    height: { type: [String, Number], default: '' }
  },
  emits: ['input', 'focus', 'blur', 'ready'],
  setup() {
    return { errorId: useId() }
  },
  data() {
    const htmlLanguage = html({ autoCloseTags: true, matchClosingTags: false })
    return {
      editorView: null,
      formatting: false,
      formatError: '',
      formatRequest: 0,
      // CodeMirror extensions rely on identity; Vue proxies can duplicate
      // history/gutters and must never wrap the EditorView or extensions.
      languageExtensions: markRaw({
        html: [basicSetup, foldMarkers, htmlLanguage, EditorView.lineWrapping],
        markdown: [
          basicSetup,
          foldMarkers,
          markdown({ base: markdownLanguage, htmlTagLanguage: htmlLanguage }),
          EditorView.lineWrapping
        ]
      })
    }
  },
  computed: {
    characterCount() {
      return Array.from(this.value).length
    },
    editorError() {
      return this.validationError || this.formatError
    },
    toolbarGroups() {
      return [
        [
          ...(this.format === 'html'
            ? [
                {
                  command: 'paragraph',
                  icon: 'fa-paragraph',
                  label: this.$t('TemplateEditor.Paragraph')
                }
              ]
            : []),
          { command: 'heading', icon: 'fa-heading', label: this.$t('TemplateEditor.Heading') },
          { command: 'bold', icon: 'fa-bold', label: this.$t('TemplateEditor.Bold') },
          { command: 'italic', icon: 'fa-italic', label: this.$t('TemplateEditor.Italic') }
        ],
        [
          {
            command: 'unorderedList',
            icon: 'fa-list-ul',
            label: this.$t('TemplateEditor.BulletedList')
          },
          {
            command: 'orderedList',
            icon: 'fa-list-ol',
            label: this.$t('TemplateEditor.NumberedList')
          },
          { command: 'quote', icon: 'fa-quote-left', label: this.$t('TemplateEditor.Quote') }
        ],
        [
          { command: 'link', icon: 'fa-link', label: this.$t('TemplateEditor.Link') },
          { command: 'code', icon: 'fa-code', label: this.$t('TemplateEditor.Code') }
        ]
      ]
    },
    extensions() {
      const attributes = {
        'aria-label': this.ariaLabel || this.$t('NotificationTemplates.EditorBody'),
        'aria-multiline': 'true',
        id: this.id,
        'aria-labelledby': this.ariaLabelledby,
        'aria-describedby':
          [this.ariaDescribedby, this.editorError && this.errorId].filter(Boolean).join(' ') ||
          undefined,
        'aria-invalid': this.editorError ? true : this.ariaInvalid,
        'aria-required': this.ariaRequired,
        'aria-disabled': this.disabled || undefined
      }
      for (const name of Object.keys(attributes)) {
        if (attributes[name] == null) delete attributes[name]
        else attributes[name] = String(attributes[name])
      }
      return markRaw([
        ...this.languageExtensions[this.format],
        EditorView.contentAttributes.of(attributes),
        EditorView.domEventHandlers({
          focus: (event) => this.$emit('focus', event),
          blur: (event) => this.$emit('blur', event)
        })
      ])
    },
    editorStyle() {
      return {
        height:
          typeof this.height === 'number'
            ? `${this.height}px`
            : this.height || 'var(--template-body-editor-height, 400px)'
      }
    }
  },
  watch: {
    format() {
      this.formatRequest++
      this.formatting = false
      this.formatError = ''
    }
  },
  activated() {
    this.refresh()
  },
  beforeUnmount() {
    this.formatRequest++
    this.gutterObserver?.disconnect()
    this.editorView = null
  },
  methods: {
    focus() {
      if (!this.disabled) this.editorView?.focus()
    },
    revealPosition(line, column = 1) {
      const view = this.editorView
      if (!view) return
      const lineNumber = Math.min(view.state.doc.lines, Math.max(1, Math.trunc(Number(line)) || 1))
      const target = view.state.doc.line(lineNumber)
      const position = Math.min(
        target.to,
        target.from + Math.max(0, (Math.trunc(Number(column)) || 1) - 1)
      )
      view.dispatch({ selection: { anchor: position }, scrollIntoView: true })
      view.focus()
    },
    async formatSource() {
      const view = this.editorView
      if (!view || this.disabled || this.formatting || view.state.readOnly) return
      const source = view.state.doc.toString()
      const format = this.format
      const request = ++this.formatRequest
      const current = () =>
        request === this.formatRequest &&
        view === this.editorView &&
        format === this.format &&
        !this.disabled &&
        view.state.doc.toString() === source
      this.formatting = true
      this.formatError = ''
      try {
        const formatted = await this.formatter(source, format)
        if (!current()) return
        if (typeof formatted !== 'string') throw new TypeError('Invalid formatted source')
        if (formatted !== source) {
          const range = view.state.selection.main
          view.dispatch({
            changes: { from: 0, to: source.length, insert: formatted },
            selection: {
              anchor: Math.min(range.anchor, formatted.length),
              head: Math.min(range.head, formatted.length)
            },
            userEvent: 'input.format'
          })
        }
        view.focus()
      } catch (error) {
        if (current()) {
          const reason = error.reasonKey
            ? this.$t(error.reasonKey, { tag: error.tag })
            : error.reason
          this.formatError =
            error.code === 'TEMPLATE_SOURCE_INVALID' && error.line && error.column
              ? this.$t('TemplateEditor.InvalidSource', {
                  line: error.line,
                  column: error.column,
                  reason
                })
              : this.$t('TemplateEditor.FormatFailed')
          if (error.line) this.revealPosition(error.line, error.column)
        }
      } finally {
        if (request === this.formatRequest) this.formatting = false
      }
    },
    formatSelection(command) {
      const view = this.editorView
      if (!view || this.disabled || view.state.readOnly) return
      const createEdit = this.format === 'markdown' ? createMarkdownEdit : createHtmlEdit
      const edit = createEdit(view.state.doc.toString(), view.state.selection.main, command, {
        linkText: this.$t('TemplateEditor.LinkText')
      })
      if (!edit) return
      view.dispatch({ ...edit, scrollIntoView: true, userEvent: 'input.format' })
      view.focus()
    },
    handleInput(value) {
      if (this.disabled || typeof value !== 'string' || value === this.value) return
      this.formatError = ''
      this.$emit('input', value)
    },
    handleReady({ view }) {
      this.editorView = markRaw(view)
      this.gutterObserver?.disconnect()
      this.gutterObserver = observeGutterWidth(view, this.$el)
      this.$emit('ready', view)
    },
    refresh() {
      this.editorView?.requestMeasure()
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/components/Settings/codeEditor' as editor;

.template-body-editor {
  @include editor.surface;
}

.template-body-editor__toolbar {
  @include editor.toolbar;
  padding-inline-start: var(--settings-editor-gutter-width, 38px);
}

.template-body-editor__tool-group {
  display: flex;
  align-items: center;
  gap: 2px;
}
.template-body-editor__tool-group + .template-body-editor__tool-group {
  padding-inline-start: 5px;
  border-inline-start: 1px solid var(--el-border-color-light);
}

.template-body-editor__tool {
  @include editor.tool;
}

.template-body-editor__format {
  @include editor.format-action;
}

.template-body-editor__source.has-count {
  position: relative;

  // Reserve the last line so the counter never covers text or shifts it on focus.
  :deep(.cm-editor) {
    padding-bottom: 22px;
    background: linear-gradient(
      to right,
      var(--el-fill-color-light) var(--settings-editor-gutter-width, 0px),
      var(--el-bg-color) 0
    );
  }

  &:has(.cm-content:focus) .template-body-editor__count {
    display: inline-flex;
  }
}

.template-body-editor__count {
  position: absolute;
  inset-inline-end: 16px;
  bottom: 4px;
  display: none;
  gap: 2px;
  color: var(--color-text-secondary);
  font-size: 11px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  pointer-events: none;

  .is-over-limit {
    color: var(--el-color-danger);
  }
}

.template-body-editor__error {
  margin: 6px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
</style>
