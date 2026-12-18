<template>
  <div class="announcement-content" :class="{ 'announcement-content--compact': compact }">
    <div ref="bodyViewport" class="content-wrapper">
      <MarkDown :value="content" class="markdown" breaks preserve-indent />
    </div>
    <div
      v-if="compact && truncated"
      ref="ellipsis"
      class="announcement-ellipsis"
      aria-hidden="true"
    >
      ...
    </div>
    <div v-if="moreLink || $slots.actions" class="link-section">
      <el-link
        v-if="moreLink"
        :href="moreLink"
        class="link-more"
        underline="never"
        target="_blank"
        rel="noopener noreferrer"
        type="info"
      >
        <span class="link-more__label">{{ $t('ViewMore') }}</span>
        <svg class="link-more__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M7 2.5H4a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 4 13.5h8a1.5 1.5 0 0 0 1.5-1.5V9M9 2.5h4.5V7M13.5 2.5 7.5 8.5"
          />
        </svg>
      </el-link>
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MarkDown from '@/components/Widgets/MarkDown'

const props = defineProps({
  content: { type: String, default: '' },
  link: { type: String, default: '' },
  compact: Boolean
})

const moreLink = computed(() => {
  const link = props.link?.trim()
  // The editor can preview a draft before Core's URLField has validated it.
  if (!/^(?:https?|ftps?):\/\//i.test(link) || /[\s\\]/.test(link)) return ''
  try {
    return new URL(link).hostname ? link : ''
  } catch {
    return ''
  }
})

const bodyViewport = ref(null)
const ellipsis = ref(null)
const truncated = ref(false)
let observer

// Inline emphasis and links can produce several rectangles on the same line.
// Keep the cut outside every fragment, including complete table rows and images.
function completeLineBottom(body, viewport) {
  const range = document.createRange()
  const fragments = []
  function collect(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        if (rect.top >= viewport.bottom) break
        if (rect.bottom > viewport.top) fragments.push(rect)
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const rect = node.getBoundingClientRect()
      if (rect.top >= viewport.bottom || rect.bottom <= viewport.top) return
      if (node.matches('img, br, hr, tr')) {
        fragments.push(rect)
        return
      }
      node.childNodes.forEach(collect)
    }
  }
  collect(body)
  let bottom = viewport.bottom
  for (const rect of fragments.sort((a, b) => b.bottom - a.bottom)) {
    if (rect.bottom <= bottom) break
    bottom = Math.min(bottom, rect.top)
  }
  return Math.max(viewport.top, bottom)
}

function measurePreview() {
  const viewport = bodyViewport.value
  if (!props.compact || !viewport) return
  const body = viewport.firstElementChild
  const bounds = viewport.getBoundingClientRect()
  // Compare against the space the body would have without the ellipsis row.
  const available = bounds.height + (ellipsis.value?.offsetHeight || 0)
  truncated.value = body.getBoundingClientRect().height > available + 0.5
  const bottom = truncated.value ? completeLineBottom(body, bounds) : bounds.bottom
  viewport.style.setProperty('--announcement-clip-bottom', `${bounds.bottom - bottom}px`)
  for (const link of body.querySelectorAll('a[href]')) {
    link.inert = truncated.value && link.getBoundingClientRect().bottom > bottom
  }
}

onMounted(() => {
  if (!props.compact) return
  observer = new ResizeObserver(measurePreview)
  observer.observe(bodyViewport.value)
  observer.observe(bodyViewport.value.firstElementChild)
  measurePreview()
})
watch(() => props.content, measurePreview, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
</script>

<style lang="scss" scoped>
.announcement-content {
  padding: 25px 30px 20px;
  overflow-wrap: anywhere;
}

.link-section {
  margin-top: 20px;
  padding-top: 15px;
  border-top: 1px solid var(--el-border-color-light);
  text-align: center;
}

.link-more:hover .link-more__label {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.link-more__icon {
  width: 1em;
  height: 1em;
  flex: none;
  margin-inline-start: 4px;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.markdown {
  background-color: transparent;
  color-scheme: inherit;
  color: var(--el-text-color-regular);
  font-size: 14px;
  line-height: 1.8;
}

// The shared Markdown renderer sets a light theme and a fixed color on every descendant.
html.dark .markdown :deep(.source) {
  &,
  * {
    color: inherit;
  }

  a {
    color: var(--color-link);
  }

  blockquote,
  h6 {
    color: var(--el-text-color-secondary);
  }

  h1,
  h2,
  blockquote,
  tr,
  th,
  td {
    border-color: var(--el-border-color);
  }

  hr {
    background-color: var(--el-border-color);
  }

  tr {
    background-color: transparent;
  }

  pre,
  th,
  tr:nth-child(2n) {
    background-color: var(--el-fill-color-light);
  }
}

@media (max-width: 768px) {
  .announcement-content {
    padding: 16px 12px;
  }
}

.announcement-content--compact,
.announcement-content--compact .content-wrapper {
  padding: 0;
  min-height: 0;
}

.announcement-content--compact {
  display: flex;
  flex-direction: column;
}

.announcement-content--compact .content-wrapper {
  overflow: clip;
  clip-path: inset(0 0 var(--announcement-clip-bottom, 0px));
}

.announcement-ellipsis {
  flex: none;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.announcement-content--compact .link-section {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  margin: 6px 0 0;
  padding: 0;
  border: 0;
  text-align: start;
}
</style>
