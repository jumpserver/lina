<template>
  <div v-html="renderedHtml" />
</template>

<script>
import MarkdownIt from 'markdown-it'
import preserveParagraphIndent from './preserveParagraphIndent'

const options = {
  html: false,
  linkify: true,
  typographer: true
}
const md = new MarkdownIt(options)
const indented = new MarkdownIt(options).use(preserveParagraphIndent)

export default {
  name: 'VueMarkdown',
  props: {
    breaks: Boolean,
    preserveIndent: Boolean,
    source: {
      type: String,
      default: ''
    },
    html: {
      type: Boolean,
      default: false
    },
    show: {
      type: Boolean,
      default: true
    }
  },
  computed: {
    renderedHtml() {
      if (!this.show) return ''
      const parser = this.preserveIndent ? indented : md
      parser.set({ html: this.html, breaks: this.breaks })
      return parser.render(this.source || '')
    }
  }
}
</script>

<style scoped>
:deep(.markdown-paragraph-indent) {
  display: inline-block;
  inline-size: calc(var(--indent-width) * 1em);
  inline-size: calc(var(--indent-width) * 1ic);
  white-space: pre;
  tab-size: 2;
}

:deep(pre.markdown-indented-code) {
  padding-inline-start: 0;
  font-size: inherit;
}
</style>
