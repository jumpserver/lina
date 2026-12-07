<template>
  <SettingsBodyEditor
    ref="sourceEditor"
    :value="value"
    :format="format"
    :formatter="formatTemplateSource"
    @input="updateSource"
    @ready="emitHtml(value)"
  />
</template>

<script>
import { useTemplateRef } from 'vue'
import SettingsBodyEditor from '@/components/Settings/SettingsBodyEditor.vue'
import { renderTemplateHtml } from './templateFormat'
import { formatTemplateSource } from './templateSourceFormatter'

export default {
  name: 'TemplateBodyEditor',
  components: { SettingsBodyEditor },
  props: {
    value: { type: String, default: '' },
    format: { type: String, default: 'html' }
  },
  emits: ['input', 'htmlChange'],
  setup() {
    return { editor: useTemplateRef('sourceEditor'), formatTemplateSource }
  },
  computed: {
    editorView() {
      return this.editor?.editorView
    },
    formatting() {
      return this.editor?.formatting
    },
    formatError() {
      return this.editor?.formatError
    }
  },
  watch: {
    format() {
      this.emitHtml(this.value)
    }
  },
  methods: {
    emitHtml(value) {
      this.$emit('htmlChange', renderTemplateHtml(value, this.format))
    },
    updateSource(value) {
      this.$emit('input', value)
      this.emitHtml(value)
    },
    refresh() {
      this.editor?.refresh()
    },
    revealPosition(line, column) {
      this.editor?.revealPosition(line, column)
    },
    formatSource() {
      return this.editor?.formatSource()
    }
  }
}
</script>
