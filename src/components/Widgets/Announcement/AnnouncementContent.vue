<template>
  <div class="announcement-content">
    <MarkDown :value="content" class="markdown" breaks preserve-indent />
    <div v-if="moreLink" class="link-section">
      <el-link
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
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import MarkDown from '@/components/Widgets/MarkDown'

const props = defineProps({
  content: { type: String, default: '' },
  link: { type: String, default: '' }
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
</script>

<style lang="scss" scoped>
.announcement-content {
  padding: 6px 30px 20px;
  overflow-wrap: anywhere;
}

// Treat the link as the next line of the Markdown body, inside its 6px inset.
.markdown:has(+ .link-section) :deep(.source) {
  padding-bottom: 0;

  > :last-child {
    margin-bottom: 0;
  }
}

.link-section {
  display: flex;
  padding-inline-start: 6px;
  line-height: 1.8;
}

.link-more {
  font-weight: 400;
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
  stroke-width: 1.2;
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
    padding: 6px 12px 16px;
  }
}
</style>
