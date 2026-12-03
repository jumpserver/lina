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
    <div
      ref="surface"
      class="template-preview__surface"
      :class="{ 'is-resizing': resizing }"
      :style="resizedHeight === null ? undefined : { height: `${resizedHeight}px` }"
    >
      <div class="template-preview__subject">
        <span>{{ $t('NotificationTemplates.PreviewSubject') }}</span>
        <p :title="preview?.subject || ''">{{ preview?.subject || '—' }}</p>
      </div>
      <div class="template-preview__body">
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
      </div>
      <button
        type="button"
        class="template-preview__resize"
        :aria-label="$t('NotificationTemplates.ResizePreview')"
        aria-keyshortcuts="ArrowUp ArrowDown"
        @pointerdown="startResize"
        @pointermove="moveResize"
        @pointerup="finishResize"
        @pointercancel="finishResize"
        @lostpointercapture="finishResize"
        @keydown="resizeWithKeyboard"
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 10 10 3M7 10l3-3" />
        </svg>
      </button>
    </div>
  </section>
</template>

<script>
import DOMPurify from 'dompurify'

export default {
  name: 'TemplatePreview',
  props: {
    preview: { type: Object, default: null },
    loading: Boolean,
    error: { type: String, default: '' }
  },
  emits: ['retry'],
  data() {
    return { resizedHeight: null, resizing: false }
  },
  created() {
    this.resizeSession = null
    this.resizeFrame = null
    this.pendingHeight = null
  },
  beforeUnmount() {
    this.stopResize(false)
  },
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
  },
  methods: {
    clampHeight(height) {
      return Math.min(Math.max(180, window.innerHeight * 0.8), Math.max(180, height))
    },
    startResize(event) {
      if (event.button !== 0 || event.isPrimary === false || this.resizeSession) return
      const surface = this.$refs.surface
      if (!surface) return
      event.preventDefault()
      const handle = event.currentTarget
      handle.setPointerCapture(event.pointerId)
      this.resizeSession = {
        handle,
        pointerId: event.pointerId,
        startY: event.clientY,
        startHeight: surface.getBoundingClientRect().height
      }
      this.resizing = true
    },
    moveResize(event) {
      const session = this.resizeSession
      if (!session || event.pointerId !== session.pointerId) return
      event.preventDefault()
      this.pendingHeight = this.clampHeight(session.startHeight + event.clientY - session.startY)
      if (this.resizeFrame !== null) return
      this.resizeFrame = requestAnimationFrame(() => {
        this.resizeFrame = null
        this.resizedHeight = this.pendingHeight
      })
    },
    finishResize(event) {
      if (!this.resizeSession || event.pointerId !== this.resizeSession.pointerId) return
      if (event.type === 'pointerup') this.moveResize(event)
      this.stopResize(true)
    },
    stopResize(applyPending) {
      if (this.resizeFrame !== null) cancelAnimationFrame(this.resizeFrame)
      this.resizeFrame = null
      if (applyPending && this.pendingHeight !== null) {
        this.resizedHeight = this.pendingHeight
      }
      const session = this.resizeSession
      this.resizeSession = null
      this.pendingHeight = null
      this.resizing = false
      if (session?.handle.hasPointerCapture(session.pointerId)) {
        session.handle.releasePointerCapture(session.pointerId)
      }
    },
    resizeWithKeyboard(event) {
      if (!['ArrowUp', 'ArrowDown'].includes(event.key) || this.resizeSession) return
      event.preventDefault()
      const direction = event.key === 'ArrowUp' ? -1 : 1
      const height = this.$refs.surface.getBoundingClientRect().height
      this.resizedHeight = this.clampHeight(height + direction * (event.shiftKey ? 50 : 10))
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
.template-preview__subject {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px 14px;
  border-bottom: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.6;
}
.template-preview__subject > span {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}
.template-preview__subject > p {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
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
.template-preview__surface {
  position: relative;
  display: flex;
  flex-direction: column;
  height: var(--template-preview-height, clamp(260px, 34dvh, 380px));
  min-height: 180px;
  max-height: max(180px, 80dvh);
  min-width: 0;
  overflow: hidden;
  padding-bottom: 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: #fff;
}
.template-preview__surface.is-resizing .template-preview__content {
  pointer-events: none;
}
.template-preview__resize {
  position: absolute;
  z-index: 1;
  inset: auto 0 0;
  display: flex;
  justify-content: flex-end;
  align-items: flex-end;
  height: 14px;
  padding: 0 2px 2px;
  border: 0;
  border-radius: 0 0 5px 5px;
  color: var(--el-text-color-secondary);
  background: transparent;
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
}
.template-preview__resize:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
.template-preview__resize svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1;
}
.template-preview__body {
  position: relative;
  flex: 1;
  min-height: 0;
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
