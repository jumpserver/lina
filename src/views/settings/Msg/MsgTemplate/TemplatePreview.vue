<template>
  <section class="template-preview" :aria-busy="loading">
    <div class="template-preview__heading">
      <h3>{{ $t('NotificationTemplates.Preview') }}</h3>
      <span v-if="loading" class="template-preview__loading" role="status">
        <el-icon class="is-loading" aria-hidden="true"><Loading /></el-icon>
        {{ $t('NotificationTemplates.PreviewLoading') }}
      </span>
    </div>
    <p v-if="error" class="template-preview__error" role="alert">
      <span>{{ error }}</span>
      <button
        type="button"
        class="settings-dialog-link"
        :disabled="loading"
        @click="$emit('retry')"
      >
        {{ $t('Retry') }}
      </button>
    </p>
    <SettingsResizablePreview
      class="template-preview__surface"
      height="var(--template-preview-height, clamp(260px, 34dvh, 380px))"
    >
      <iframe
        v-if="preview"
        class="template-preview__content"
        :title="$t('NotificationTemplates.PreviewContent')"
        :srcdoc="document"
        sandbox=""
        referrerpolicy="no-referrer"
      />
      <p v-if="!preview && !loading && !error" class="template-preview__placeholder">
        {{ $t('NotificationTemplates.PreviewPlaceholder') }}
      </p>
    </SettingsResizablePreview>
  </section>
</template>

<script>
import DOMPurify from 'dompurify'
import SettingsResizablePreview from '@/components/Settings/SettingsResizablePreview.vue'

export default {
  name: 'TemplatePreview',
  components: { SettingsResizablePreview },
  props: {
    preview: { type: Object, default: null },
    loading: Boolean,
    error: { type: String, default: '' }
  },
  emits: ['retry'],
  computed: {
    document() {
      const body = DOMPurify.sanitize(this.preview?.message || '', {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['style', 'link', 'form', 'input', 'button', 'iframe', 'object', 'embed'],
        FORBID_ATTR: ['target']
      })
      // An email preview is inert: no scripts, external images, navigation or
      // form submission, even when a custom template contains active content.
      return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{font:14px/1.65 system-ui,sans-serif;color:#303133;padding:16px;margin:0;overflow-wrap:anywhere}a{color:#267fb4;pointer-events:none}img{max-width:100%}table{max-width:100%;border-collapse:collapse}</style></head><body>${body}</body></html>`
    }
  }
}
</script>

<style scoped>
.template-preview {
  min-width: 0;
}
.template-preview__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-bottom: 10px;
}
.template-preview__heading h3 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.6;
}
.template-preview__loading {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.template-preview__error {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: 0 0 8px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.template-preview__content {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
.template-preview__placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 24px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
  text-align: center;
  pointer-events: none;
}
</style>
