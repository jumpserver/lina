<template>
  <section class="template-subject-preview">
    <h3>{{ $t('NotificationTemplates.SubjectPreview') }}</h3>
    <p class="template-subject-preview__value" :aria-describedby="helpId">{{ subject || '—' }}</p>
    <p :id="helpId" class="template-subject-preview__help">
      {{
        $t('NotificationTemplates.SubjectPrefixLocation', { settings: $t('EmailSettings.General') })
      }}
    </p>
  </section>
</template>

<script setup>
import { useId } from 'vue'

defineProps({
  subject: { type: String, default: '' }
})
const helpId = useId()
</script>

<style scoped>
.template-subject-preview {
  min-width: 0;
  font-size: 13px;
  line-height: 1.6;
}
.template-subject-preview h3 {
  margin: 0 0 10px;
  color: var(--el-text-color-primary);
  font-size: inherit;
  font-weight: 500;
}
.template-subject-preview__value {
  box-sizing: border-box;
  width: var(--template-subject-width);
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  overflow-wrap: anywhere;
}
.template-subject-preview__help {
  margin: 6px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
