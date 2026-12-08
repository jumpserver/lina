<template>
  <SettingsBodyEditor
    v-bind="$attrs"
    :value="value"
    format="markdown"
    show-count
    height="clamp(180px, 24dvh, 220px)"
  />
  <section class="markdown-preview">
    <h4>{{ $t('NotificationTemplates.Preview') }}</h4>
    <VueMarkdown
      class="markdown-preview__content"
      :source="value.trim()"
      :html="false"
      breaks
      @click.prevent
    />
  </section>
</template>

<script setup>
import VueMarkdown from '@/components/Widgets/VueMarkdown/index.vue'
import SettingsBodyEditor from './SettingsBodyEditor.vue'

defineOptions({ inheritAttrs: false })
defineProps({ value: { type: String, default: '' } })
</script>

<style scoped>
.markdown-preview h4 {
  margin: 0 0 6px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 500;
}

.markdown-preview__content {
  min-height: 48px;
  max-height: 160px;
  padding: 12px 16px;
  overflow: auto;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  text-align: center;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.markdown-preview__content :deep(p) {
  margin: 0;
}

.markdown-preview__content :deep(img) {
  max-width: 100%;
}
</style>
