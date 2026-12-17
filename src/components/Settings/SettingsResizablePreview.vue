<template>
  <div
    ref="surface"
    class="settings-resizable-preview"
    :class="{ 'is-resizing': resizing }"
    :style="{ height: resizedHeight === null ? height : `${resizedHeight}px` }"
  >
    <div class="settings-resizable-preview__body"><slot /></div>
    <button
      type="button"
      class="settings-resizable-preview__handle"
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
</template>

<script>
export default {
  name: 'SettingsResizablePreview',
  props: {
    height: { type: String, default: 'clamp(180px, 24dvh, 240px)' }
  },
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
.settings-resizable-preview {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-height: 180px;
  max-height: max(180px, 80dvh);
  min-width: 0;
  overflow: hidden;
  padding-bottom: 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: #fff;
}
.settings-resizable-preview.is-resizing :deep(iframe) {
  pointer-events: none;
}
.settings-resizable-preview__handle {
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
.settings-resizable-preview__handle:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
.settings-resizable-preview__handle svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1;
}
.settings-resizable-preview__body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>
