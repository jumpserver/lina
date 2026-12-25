<template>
  <span class="announcement-title" role="heading" aria-level="2">
    <svg-icon icon-class="page-announcement" />
    <span
      ref="text"
      v-button-tooltip.verbatim="{ content: truncatedTitle }"
      class="announcement-title__text"
    >
      {{
        titleSubject
          ? $t('AnnouncementSettings.SubjectTitle', {
              subject: titleSubject,
              type: $t('Announcement')
            })
          : $t('Announcement')
      }}
    </span>
  </span>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ subject: { type: String, default: '' } })
const titleSubject = computed(() => props.subject?.trim())
const text = ref(null)

function truncatedTitle() {
  const el = text.value
  return el && el.scrollHeight > el.clientHeight ? el.textContent : ''
}
</script>

<style lang="scss" scoped>
@use './surface' as announcement;

.announcement-title {
  overflow-wrap: anywhere;

  .svg-icon {
    @include announcement.icon;
  }
}

.announcement-title.el-dialog__title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--el-border-color-light);
  color: black;
  font-size: var(--el-font-size-large);
  line-height: 28px;
  text-align: center;
}

// Keep even a very long subject from pushing the body and actions out of the viewport.
.announcement-dialog .announcement-title__text {
  min-width: 0;
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;

  @media (max-height: 520px) {
    -webkit-line-clamp: 2;
  }
}

html.dark .announcement-title {
  color: var(--el-text-color-primary);
}
</style>
