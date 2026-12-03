<template>
  <div
    class="template-body-editor"
    :class="{ 'template-body-editor--markdown': format === 'markdown' }"
    :style="toolbarStyle"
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
          :title="action.label"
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
        :title="$t('TemplateEditor.Format')"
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
    <p v-if="formatError" class="template-body-editor__error" role="alert">{{ formatError }}</p>
  </div>
</template>

<script>
import { markRaw } from 'vue'
import { Codemirror } from 'vue-codemirror'
import { basicSetup, EditorView } from 'codemirror'
import { html } from '@codemirror/lang-html'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { renderTemplateHtml } from './templateFormat'
import { createMarkdownEdit } from './markdownToolbar'
import { createHtmlEdit } from './htmlToolbar'
import { formatTemplateSource } from './templateSourceFormatter'

export default {
  name: 'TemplateBodyEditor',
  components: { Codemirror },
  props: {
    value: { type: String, default: '' },
    format: {
      type: String,
      default: 'html',
      validator: (value) => ['html', 'markdown'].includes(value)
    },
    disabled: Boolean,
    height: { type: [String, Number], default: '' }
  },
  emits: ['input', 'htmlChange'],
  data() {
    const htmlLanguage = html({ autoCloseTags: true, matchClosingTags: false })
    return {
      editorView: null,
      formatting: false,
      formatError: '',
      formatRequest: 0,
      toolbarInset: null,
      toolbarObserver: null,
      // CodeMirror extensions rely on identity; Vue proxies can duplicate
      // history/gutters and must never wrap the EditorView or extensions.
      languageExtensions: markRaw({
        html: [basicSetup, htmlLanguage, EditorView.lineWrapping],
        markdown: [
          basicSetup,
          markdown({ base: markdownLanguage, htmlTagLanguage: htmlLanguage }),
          EditorView.lineWrapping
        ]
      })
    }
  },
  computed: {
    toolbarStyle() {
      return this.toolbarInset === null
        ? {}
        : { '--template-editor-content-inset': `${this.toolbarInset}px` }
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
      return this.languageExtensions[this.format]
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
      this.$emit('htmlChange', renderTemplateHtml(this.value, this.format))
    }
  },
  activated() {
    this.refresh()
  },
  beforeUnmount() {
    this.formatRequest++
    this.toolbarObserver?.disconnect()
    this.editorView = null
  },
  methods: {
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
        const formatted = await formatTemplateSource(source, format)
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
    measureToolbarInset() {
      const view = this.editorView
      if (!view?.dom) return
      view.requestMeasure({
        key: this,
        read: () => {
          const gutters = view.dom.querySelector('.cm-gutters')
          if (!gutters || !view.dom.getBoundingClientRect().width) return null
          return Math.max(
            0,
            gutters.getBoundingClientRect().right - this.$el.getBoundingClientRect().left - 1
          )
        },
        write: (inset) => {
          if (view === this.editorView && inset !== null) this.toolbarInset = inset
        }
      })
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
      // Keep the chosen source format intact. Rendering is separate from the
      // draft; only the preview surface sanitizes its rendered HTML.
      this.$emit('input', value)
      this.$emit('htmlChange', renderTemplateHtml(value, this.format))
    },
    handleReady({ view }) {
      this.editorView = markRaw(view)
      if (typeof ResizeObserver !== 'undefined' && view.dom) {
        this.toolbarObserver?.disconnect()
        this.toolbarObserver = markRaw(new ResizeObserver(() => this.measureToolbarInset()))
        this.toolbarObserver.observe(view.dom)
        const gutters = view.dom.querySelector('.cm-gutters')
        if (gutters) this.toolbarObserver.observe(gutters)
      }
      this.measureToolbarInset()
      this.$emit('htmlChange', renderTemplateHtml(this.value, this.format))
    },
    refresh() {
      this.editorView?.requestMeasure()
      this.measureToolbarInset()
    }
  }
}
</script>

<style scoped>
.template-body-editor {
  min-width: 0;
}
.template-body-editor__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 5px 7px;
  padding-inline-start: var(--template-editor-content-inset, 38px);
  border: 1px solid var(--el-border-color);
  border-bottom: 0;
  border-radius: 6px 6px 0 0;
  background: var(--el-fill-color-light);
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
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-regular);
  background: transparent;
  font-size: 13px;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.template-body-editor__tool:hover:not(:disabled) {
  background: var(--el-fill-color);
}
.template-body-editor__tool:active:not(:disabled) {
  background: var(--el-fill-color-darker);
}
.template-body-editor__tool:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}
.template-body-editor__tool:disabled {
  color: var(--el-disabled-text-color);
  cursor: not-allowed;
}
.template-body-editor__format {
  width: auto;
  margin-inline-start: auto;
  padding-inline: 8px;
  gap: 6px;
  font-weight: 400;
}
.template-body-editor__error {
  margin: 6px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.template-body-editor :deep(.cm-editor) {
  min-width: 0;
  min-height: 180px;
  max-height: max(180px, 80dvh);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  overflow: hidden;
  resize: vertical;
  background: var(--el-bg-color);
  font-size: 13px;
}
.template-body-editor :deep(.cm-editor.cm-focused) {
  outline: none;
  border-color: var(--el-color-primary);
}
.template-body-editor :deep(.cm-editor) {
  border-radius: 0 0 6px 6px;
}
.template-body-editor :deep(.cm-editor .cm-selectionBackground),
.template-body-editor
  :deep(.cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground) {
  background-color: color-mix(in srgb, var(--el-color-primary) 24%, transparent);
}
.template-body-editor :deep(.cm-selectionMatch) {
  background-color: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
}
.template-body-editor :deep(.cm-scroller) {
  overflow: auto;
  font-family: var(--el-font-family-monospace, ui-monospace, SFMono-Regular, Menlo, monospace);
  line-height: 1.6;
}
.template-body-editor :deep(.cm-content) {
  padding: 10px 0;
}
.template-body-editor :deep(.cm-gutters) {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  border-right: 1px solid var(--el-border-color-light);
}
.template-body-editor :deep(.cm-activeLine) {
  /* CodeMirror draws selections behind text. An opaque active-line surface
     would cover a selection contained in the current line. */
  background: transparent;
}
.template-body-editor :deep(.cm-activeLineGutter) {
  background: var(--el-fill-color-lighter);
}
</style>
