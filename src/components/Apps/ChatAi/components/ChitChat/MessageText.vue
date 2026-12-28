<template>
  <div ref="root" class="message-text">
    <div v-sanitize="rendered" class="markdown-body" />
    <Teleport v-for="(header, index) in headers" :key="index" :to="header">
      <CopyButton
        class="ai-code-block__copy"
        :value="header.nextElementSibling?.textContent || ''"
        >{{ t('Copy') }}</CopyButton
      >
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import MarkdownIt from 'markdown-it'
import mdKatex from '@traptitech/markdown-it-katex'
import linkAttributes from 'markdown-it-link-attributes'
import hljs from 'highlight.js'
import 'highlight.js/styles/github-dark.css'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  content: {
    type: String,
    default: ''
  }
})

const { t } = useI18n()
const root = ref(null)
const headers = shallowRef([])

function codeBlock(source, info) {
  const language = String(info || '')
    .trim()
    .split(/\s+/u)[0]
  const lang = language && hljs.getLanguage(language) ? language : ''
  const highlighted = lang
    ? hljs.highlight(source, { language: lang }).value
    : hljs.highlightAuto(source).value
  const label = lang || t('ChatAICode')

  return `<div class="ai-code-block">
    <div class="ai-code-block__header">
      <span>${label}</span>
    </div>
    <pre><code class="hljs ${lang}">${highlighted}</code></pre>
  </div>\n`
}

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true
})

markdown.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index]
  return codeBlock(token.content, token.info)
}

markdown.use(linkAttributes, {
  attrs: {
    target: '_blank',
    rel: 'noopener noreferrer'
  }
})
markdown.use(mdKatex, {
  blockClass: 'katexmath-block',
  errorColor: '#d45a68'
})

const rendered = computed(() => markdown.render(props.content || ''))

// v-sanitize replaces the code headers in its mounted and updated hooks.
watch(
  rendered,
  async () => {
    await nextTick()
    headers.value = Array.from(root.value?.querySelectorAll('.ai-code-block__header') || [])
  },
  { immediate: true, flush: 'post' }
)
</script>

<style lang="scss" scoped>
.message-text {
  width: 100%;
  min-width: 0;
  color: inherit;
  font-size: 14px;
  line-height: 1.72;
  user-select: text;
}

.markdown-body {
  width: 100%;
  min-width: 0;
  color: inherit;
  background: transparent;

  &:deep(> :first-child) {
    margin-top: 0;
  }

  &:deep(> :last-child) {
    margin-bottom: 0;
  }

  &:deep(p) {
    margin: 0 0 9px;
    line-height: 1.72;
  }

  &:deep(h1),
  &:deep(h2),
  &:deep(h3),
  &:deep(h4) {
    margin: 17px 0 8px;
    color: #282c3d;
    font-weight: 720;
    line-height: 1.35;
  }

  &:deep(h1) {
    font-size: 18px;
  }

  &:deep(h2) {
    font-size: 16px;
  }

  &:deep(h3),
  &:deep(h4) {
    font-size: 14px;
  }

  &:deep(ul),
  &:deep(ol) {
    margin: 7px 0 10px;
    padding-left: 20px;
  }

  &:deep(li) {
    margin: 4px 0;
  }

  &:deep(a) {
    color: var(--el-color-info, #1c84c6);
    text-decoration: underline;
    text-decoration-color: var(--el-color-info-light-5, #8dc2df);
    text-underline-offset: 3px;

    &:hover {
      color: var(--ai-primary-dark, #148f76);
    }
  }

  &:deep(blockquote) {
    margin: 10px 0;
    padding: 8px 12px;
    border-left: 3px solid var(--ai-primary, #1ab394);
    border-radius: 0 8px 8px 0;
    color: #666b7f;
    background: var(--ai-primary-light, #e8f7f3);
  }

  &:deep(code:not(.hljs)) {
    padding: 2px 5px;
    border: 1px solid var(--ai-primary-light-2, #d1efe8);
    border-radius: 4px;
    color: var(--ai-primary-dark, #148f76);
    background: var(--ai-primary-light, #e8f7f3);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.88em;
  }

  &:deep(table) {
    display: block;
    width: 100%;
    margin: 11px 0;
    overflow: auto;
    border-spacing: 0;
    border-collapse: collapse;

    th,
    td {
      padding: 7px 9px;
      border: 1px solid #e5e7ee;
      text-align: left;
    }

    th {
      color: #555a6d;
      background: #f7f8fb;
    }
  }

  &:deep(.ai-code-block) {
    max-width: 100%;
    margin: 11px 0;
    overflow: hidden;
    border: 1px solid rgb(255 255 255 / 7%);
    border-radius: var(--ai-radius-md, 10px);
    background: #151722;
    box-shadow: 0 10px 25px rgb(20 22 34 / 13%);

    .ai-code-block__header {
      display: flex;
      min-height: 34px;
      align-items: center;
      justify-content: space-between;
      padding: 0 11px;
      border-bottom: 1px solid rgb(255 255 255 / 7%);
      color: #949aad;
      background: #1c1f2b;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      text-transform: lowercase;
    }

    .ai-code-block__copy {
      height: auto;
      padding: 3px 7px;
      border: 0;
      border-radius: 6px;
      color: #aeb4c5;
      background: rgb(255 255 255 / 6%);
      cursor: pointer;
      font-size: 10px;

      &:hover {
        color: #fff;
        background: rgb(255 255 255 / 10%);
      }

      &:focus-visible {
        outline: 2px solid rgb(255 255 255 / 42%);
        outline-offset: 2px;
      }
    }

    pre {
      margin: 0;
      padding: 0;
      overflow: auto;
      background: transparent;
    }

    code {
      display: block;
      box-sizing: border-box;
      width: max-content;
      min-width: 100%;
      padding: 12px 14px;
      background: transparent;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      line-height: 1.65;
    }
  }
}
</style>
