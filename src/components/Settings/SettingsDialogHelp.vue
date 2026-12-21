<template>
  <el-popover
    :visible="visible"
    :trigger="[]"
    :trigger-keys="[]"
    placement="bottom-start"
    :width="panelWidth"
    :popper-class="[
      'settings-dialog-help-panel',
      { 'settings-dialog-help-panel--pointer': pointerInteraction }
    ]"
    :popper-options="popperOptions"
    :persistent="false"
    :focus-on-show="false"
    :trapping="false"
    role="dialog"
    :aria-label="$t('Help')"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="settings-dialog-help-trigger"
        :class="{ 'settings-dialog-help-trigger--pointer': pointerInteraction }"
        :aria-label="$t('Help')"
        aria-haspopup="dialog"
        :aria-expanded="visible"
        :aria-controls="visible ? helpId : undefined"
        @pointerenter="enterReference"
        @pointerleave="leaveReference"
        @focus="focusReference"
        @blur="leaveFocus"
        @click="toggle"
        @keydown="referenceKeydown"
      >
        <el-icon aria-hidden="true"><InfoFilled /></el-icon>
      </button>
    </template>
    <div
      :id="helpId"
      ref="content"
      class="settings-dialog-help-panel__content"
      tabindex="-1"
      @pointerenter="enterContent"
      @pointerleave="leaveContent"
      @focusin="focusContent"
      @focusout="leaveFocus"
    >
      <slot>
        <p class="settings-dialog-help-panel__description">
          <SettingsDescription :text="description" :highlights="descriptionHighlights" />
        </p>
      </slot>
    </div>
  </el-popover>
</template>

<script>
import { useId } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import inputModality from './inputModality'
import SettingsDescription from './SettingsDescription.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsDialogHelp',
  components: { InfoFilled, SettingsDescription },
  mixins: [inputModality],
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    active: Boolean,
    description: { type: String, default: '' },
    descriptionHighlights: { type: Array, default: () => [] }
  },
  setup() {
    return { helpId: `settings-dialog-help-${useId()}` }
  },
  data() {
    return {
      visible: false,
      referenceHovered: false,
      contentHovered: false,
      focused: false,
      pinned: false,
      dismissed: false,
      panelWidth: 420,
      dialogBoundary: null,
      boundaryObserver: null,
      closeTimer: null,
      unregisterEditor: null
    }
  },
  computed: {
    popperOptions() {
      return {
        modifiers: [
          {
            name: 'preventOverflow',
            options: {
              boundary: this.dialogBoundary || 'clippingParents',
              padding: { left: 16, right: 16, top: 0, bottom: 0 },
              // For top/bottom placements Popper's main axis is horizontal.
              // Keep the help inside the dialog width without clipping its height.
              mainAxis: true,
              altAxis: false,
              tether: false
            }
          }
        ]
      }
    }
  },
  watch: {
    active(active) {
      this.dismissed = false
      if (!active) this.close()
    }
  },
  mounted() {
    // Rich help is teleported outside the dialog. Its examples and links must
    // remain usable while an underlying settings FormCard has pending edits.
    this.unregisterEditor = this.settingsEditorContext?.register(
      (target) => this.active && this.ownsTarget(target)
    )
    document.addEventListener('pointerdown', this.outsidePointer, true)
    window.addEventListener('keydown', this.escape, true)
  },
  deactivated() {
    this.close()
  },
  beforeUnmount() {
    this.close()
    this.unregisterEditor?.()
    document.removeEventListener('pointerdown', this.outsidePointer, true)
    window.removeEventListener('keydown', this.escape, true)
  },
  methods: {
    ownsTarget(target) {
      return !!(
        target &&
        (this.$refs.trigger?.contains(target) || this.$refs.content?.contains(target))
      )
    },
    open() {
      clearTimeout(this.closeTimer)
      this.closeTimer = null
      if (this.active && !this.dismissed && !this.visible) {
        this.observeBoundary()
        this.visible = true
      }
    },
    close() {
      clearTimeout(this.closeTimer)
      this.closeTimer = null
      this.visible = false
      this.referenceHovered = false
      this.contentHovered = false
      this.focused = false
      this.pinned = false
      this.stopObservingBoundary()
    },
    updateBoundary() {
      this.dialogBoundary = this.$refs.trigger?.closest('.el-dialog') || null
      const viewportWidth =
        window.visualViewport?.width || document.documentElement.clientWidth || window.innerWidth
      const dialogWidth = this.dialogBoundary?.getBoundingClientRect().width || viewportWidth
      this.panelWidth = Math.max(0, Math.min(420, dialogWidth - 32, viewportWidth - 32))
    },
    observeBoundary() {
      this.stopObservingBoundary()
      this.updateBoundary()
      if (this.dialogBoundary && typeof ResizeObserver !== 'undefined') {
        this.boundaryObserver = new ResizeObserver(this.updateBoundary)
        this.boundaryObserver.observe(this.dialogBoundary)
      }
      window.addEventListener('resize', this.updateBoundary)
      window.visualViewport?.addEventListener('resize', this.updateBoundary)
    },
    stopObservingBoundary() {
      this.boundaryObserver?.disconnect()
      this.boundaryObserver = null
      window.removeEventListener('resize', this.updateBoundary)
      window.visualViewport?.removeEventListener('resize', this.updateBoundary)
    },
    scheduleClose() {
      clearTimeout(this.closeTimer)
      this.closeTimer = setTimeout(() => {
        this.closeTimer = null
        if (!this.referenceHovered && !this.contentHovered && !this.focused && !this.pinned) {
          this.close()
        }
      }, 180)
    },
    enterReference(event) {
      if (event.pointerType === 'touch') return
      this.dismissed = false
      this.referenceHovered = true
      this.open()
    },
    leaveReference() {
      this.referenceHovered = false
      this.scheduleClose()
    },
    enterContent(event) {
      if (event.pointerType === 'touch') return
      this.contentHovered = true
      this.open()
    },
    leaveContent() {
      this.contentHovered = false
      this.scheduleClose()
    },
    focusReference() {
      if (this.dismissed || this.pointerInteraction) return
      this.focused = true
      this.open()
    },
    focusContent() {
      if (this.dismissed) return
      this.focused = true
      this.open()
    },
    leaveFocus(event) {
      if (this.ownsTarget(event.relatedTarget)) return
      this.focused = false
      this.pinned = false
      this.scheduleClose()
    },
    toggle() {
      if (this.pinned) {
        this.close()
      } else {
        this.dismissed = false
        this.pinned = true
        this.open()
      }
    },
    referenceKeydown(event) {
      if (event.key !== 'ArrowDown' && (event.key !== 'Tab' || event.shiftKey)) return
      const target = this.$refs.content?.querySelector(
        'button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]'
      )
      if (!this.visible || (!target && event.key === 'Tab')) return
      event.preventDefault()
      ;(target || this.$refs.content)?.focus({ preventScroll: true })
    },
    outsidePointer(event) {
      if (this.visible && !this.ownsTarget(event.target)) this.close()
    },
    escape(event) {
      if (event.key === 'Tab') {
        this.dismissed = false
        return
      }
      if (!this.visible || event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      const returnFocus = this.$refs.content?.contains(document.activeElement)
      // Popper/dialog focus restoration can happen after its leave transition.
      // Keep Escape dismissed until a new pointer, click or Tab interaction.
      this.dismissed = true
      this.close()
      if (returnFocus) {
        this.$refs.trigger?.focus({ preventScroll: true })
      }
    }
  }
}
</script>

<style lang="scss">
.settings-dialog-help-trigger {
  display: inline-flex;
  flex: 0 0 24px;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 15px;
  cursor: pointer;

  &:hover,
  &[aria-expanded='true'] {
    background: var(--el-fill-color-light);
    color: var(--el-text-color-regular);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }

  &.settings-dialog-help-trigger--pointer:focus {
    outline: none;
  }
}

.settings-dialog-help-panel.el-popover.el-popper {
  box-sizing: border-box;
  min-width: 0;
  max-width: calc(100vw - 32px);
  padding: 14px 16px;
  border-radius: var(--dialog-corner-radius, 4px);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.6;
  text-align: start;
  overflow-wrap: anywhere;

  .settings-dialog-help-panel__content {
    max-height: min(360px, calc(100vh - 112px));
    max-height: min(360px, calc(100dvh - 112px));
    overflow: auto;
    overscroll-behavior: contain;
  }

  .settings-dialog-help-panel__description {
    margin: 0;
    white-space: pre-line;
  }

  .settings-dialog-link {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-link, var(--el-color-primary));
    font: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  &.settings-dialog-help-panel--pointer :is(button, a, [role='button'], [role='link']):focus {
    outline: none;
  }
}
</style>
