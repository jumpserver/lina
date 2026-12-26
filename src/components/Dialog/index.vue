<template>
  <el-dialog
    v-bind="dialogAttrs"
    :append-to-body="true"
    :class="dialogClass"
    :model-value="dialogVisible"
    :style="[dialogStyle, dialogCssVariables]"
    :title="title"
    :top="top"
    :width="width"
    @update:model-value="handleVisibleChange"
  >
    <template v-if="$slots.header" #header="headerProps">
      <slot name="header" v-bind="headerProps" />
    </template>

    <div ref="body" v-loading="disabledStatus">
      <slot />
    </div>

    <template v-if="shouldRenderFooter" #footer>
      <div class="dialog-footer">
        <slot name="footer">
          <el-button
            v-if="showCancel && showButtons"
            class="dialog-cancel-action"
            @click="onCancel"
          >
            <slot name="cancel-label">{{ $t(cancelTitle) }}</slot>
          </el-button>
          <el-button
            v-if="showConfirm && showButtons"
            :disabled="disabledStatus"
            :type="confirmType"
            @click="onConfirm"
          >
            {{ $t(confirmTitle) }}
          </el-button>
        </slot>
      </div>
    </template>
  </el-dialog>
</template>

<script>
import { ref, watchEffect } from 'vue'

export default {
  name: 'DialogComponent',
  inheritAttrs: false,
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    title: {
      type: String,
      default: 'Title'
    },
    top: {
      type: String,
      default: '3vh'
    },
    width: {
      type: String,
      default: '800px'
    },
    showConfirm: {
      type: Boolean,
      default: true
    },
    confirmTitle: {
      type: String,
      default() {
        return 'Confirm'
      }
    },
    confirmType: {
      type: String,
      default: 'primary'
    },
    showCancel: {
      type: Boolean,
      default: true
    },
    cancelTitle: {
      type: String,
      default() {
        return 'Cancel'
      }
    },
    showButtons: {
      type: Boolean,
      default: true
    },
    disabledStatus: {
      type: Boolean,
      default: false
    },
    maxWidth: {
      type: String,
      default: '1200px'
    },
    minWidth: {
      type: String,
      default: ''
    },
    shadow: {
      type: Boolean,
      default: true
    }
  },
  emits: ['cancel', 'confirm', 'update:visible', 'update:modelValue'],
  setup(props) {
    const body = ref(null)
    watchEffect((onCleanup) => {
      if (!props.visible || !body.value) return
      const overlay = body.value.closest('.el-overlay-dialog')
      const viewport = window.visualViewport
      if (!overlay || !viewport) return

      // On iPad the keyboard may cover the bottom of the layout viewport.
      // Keep the overlay in the visible area without following pinch zoom.
      const update = () => {
        const covered =
          viewport.scale === 1 && viewport.height < document.documentElement.clientHeight - 1
        overlay.style.setProperty('--dialog-visible-height', covered ? `${viewport.height}px` : '')
        overlay.style.setProperty('--dialog-visible-top', covered ? `${viewport.offsetTop}px` : '')
      }
      update()
      viewport.addEventListener('resize', update)
      viewport.addEventListener('scroll', update)
      onCleanup(() => {
        viewport.removeEventListener('resize', update)
        viewport.removeEventListener('scroll', update)
        overlay.style.removeProperty('--dialog-visible-height')
        overlay.style.removeProperty('--dialog-visible-top')
      })
    })
    return { body }
  },
  computed: {
    dialogAttrs() {
      const attrs = { ...this.$attrs }
      delete attrs.class
      delete attrs.style
      delete attrs['custom-class']
      return attrs
    },
    dialogVisible() {
      return this.visible
    },
    shouldRenderFooter() {
      return this.showButtons && (this.showCancel || this.showConfirm || !!this.$slots.footer)
    },
    dialogClass() {
      return [
        'dialog',
        { shadow: this.shadow, 'dialog--relative-width': /(?:%|vw)$/.test(this.width) },
        this.$attrs.class,
        this.$attrs['custom-class']
      ]
    },
    dialogStyle() {
      return this.$attrs.style
    },
    dialogCssVariables() {
      const variables = { '--dialog-max-width': this.maxWidth }
      if (this.minWidth) {
        variables['--dialog-min-width'] = this.minWidth
      }
      return variables
    }
  },
  methods: {
    handleVisibleChange(val) {
      this.$emit('update:visible', val)
      this.$emit('update:modelValue', val)
    },
    onCancel() {
      this.$emit('cancel')
    },
    onConfirm() {
      this.$emit('confirm')
    }
  }
}
</script>

<style lang="scss">
.el-overlay-dialog:has(> .el-dialog.dialog) {
  top: var(--dialog-visible-top, 0);
  height: var(--dialog-visible-height, auto);
}

.el-dialog.dialog {
  --el-dialog-padding-primary: 0;
  padding: 0 !important;
  max-width: min(calc(100vw - 32px), var(--dialog-max-width));
  min-width: min(var(--dialog-min-width, 0px), calc(100vw - 32px));

  &.shadow {
    box-shadow: 1px 2px 12px 0 rgba(0, 0, 0, 0.6);
  }

  .el-dialog__header {
    position: relative;
    box-sizing: border-box;
    padding: 15px 22px !important;
    border-bottom: 1px solid var(--el-border-color-lighter, #dee2e6);
  }

  .el-dialog__title {
    color: var(--color-text-primary);
  }

  // 关闭按钮在标题栏内垂直居中(默认 top:0 + --el-dialog-padding-primary:0 会贴到顶部)
  .el-dialog__headerbtn {
    top: 50%;
    right: 14px;
    width: 32px;
    height: 32px;
    margin: 0;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .el-dialog__body {
    padding: 20px 30px;
    font-size: 13px;
  }

  .el-dialog__footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    border-top: 1px solid var(--el-border-color-lighter, #dee2e6);
    padding: 16px 25px !important;
  }
}

// The on-screen keyboard can change the orientation media query without
// changing the available width. Only widen proportional dialogs on phones.
@media (width < 720px) {
  .el-dialog.dialog--relative-width {
    width: 100%;
  }
}

.dialog-fade-leave-active {
  pointer-events: none;
}
</style>
