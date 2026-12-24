<template>
  <el-popover
    :show-after="$tooltipShowDelay"
    v-bind="$attrs"
    trigger="hover"
    :trigger-keys="[]"
    :placement="placement"
    :offset="offset"
    :virtual-ref="virtualRef"
    :popper-class="['settings-dialog-help-panel', popperClass]"
    :popper-options="popperOptions"
    :popper-style="{ maxWidth: `min(${width}px, calc(100vw - 32px))` }"
    :persistent="false"
    :focus-on-show="false"
    :trapping="false"
    width="max-content"
    effect="light"
    role="tooltip"
    @before-enter="observe"
    @after-leave="disconnect"
  >
    <template #reference>
      <span ref="trigger" class="settings-dialog-tooltip-trigger" @pointerenter="measure">
        <slot />
      </span>
    </template>
    <div class="settings-dialog-help-panel__content" :style="{ maxHeight: contentMaxHeight }">
      <slot name="content">{{ content }}</slot>
    </div>
  </el-popover>
</template>

<script>
const inset = 16
const offset = 12
const panelPaddingAndBorder = 30

export default {
  name: 'SettingsDialogTooltip',
  inheritAttrs: false,
  props: {
    virtualRef: { type: Object, default: null },
    content: { type: String, default: '' },
    maxLines: { type: Number, default: 0 },
    popperClass: { type: String, default: '' },
    placement: { type: String, default: 'bottom-end' }
  },
  data() {
    return { offset, boundary: null, width: 420, height: 360, observer: null }
  },
  computed: {
    contentMaxHeight() {
      const available = `${this.height}px`
      return this.maxLines ? `min(${available}, ${this.maxLines}lh)` : available
    },
    popperOptions() {
      return {
        modifiers: [
          {
            name: 'flip',
            options: {
              boundary: this.boundary || 'clippingParents',
              padding: inset,
              altAxis: false
            }
          },
          {
            name: 'preventOverflow',
            options: {
              boundary: this.boundary || 'clippingParents',
              padding: inset,
              altAxis: true,
              tether: false
            }
          }
        ]
      }
    }
  },
  beforeUnmount() {
    this.disconnect()
  },
  methods: {
    measure() {
      const trigger = this.virtualRef || this.$refs.trigger
      if (!trigger) return
      this.boundary = trigger.closest('.el-dialog')
      const dialog = this.boundary?.getBoundingClientRect()
      if (!dialog) return
      const rect = trigger.getBoundingClientRect()
      // Let the full hint fit on either side before Popper decides whether to flip.
      const space = Math.max(
        rect.top - Math.max(0, dialog.top),
        Math.min(window.innerHeight, dialog.bottom) - rect.bottom
      )
      this.width = Math.max(0, Math.min(420, dialog.width - 2 * inset))
      this.height = Math.max(0, Math.min(360, space - inset - offset - panelPaddingAndBorder))
    },
    observe() {
      this.measure()
      if (!this.boundary || this.observer) return
      this.observer = new ResizeObserver(this.measure)
      this.observer.observe(this.boundary)
    },
    disconnect() {
      this.observer?.disconnect()
      this.observer = null
    }
  }
}
</script>

<style scoped>
.settings-dialog-tooltip-trigger {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  justify-self: start;
}
</style>
