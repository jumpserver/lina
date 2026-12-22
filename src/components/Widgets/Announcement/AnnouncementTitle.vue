<template>
  <span class="announcement-title" role="heading" aria-level="2">
    {{
      titleSubject
        ? $t('AnnouncementSettings.SubjectTitle', {
            subject: titleSubject,
            type: $t('Announcement')
          })
        : $t('Announcement')
    }}
  </span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ subject: { type: String, default: '' } })
const titleSubject = computed(() => props.subject?.trim())
</script>

<style scoped>
.announcement-title {
  overflow-wrap: anywhere;
}

.announcement-title.el-dialog__title {
  display: block;
  padding: 10px 20px;
  border-bottom: 1px solid var(--el-border-color-light);
  color: black;
  font-size: var(--el-font-size-large);
  line-height: var(--el-font-line-height-primary);
  text-align: center;
}

html.dark .announcement-title {
  color: var(--el-text-color-primary);
}
</style>
