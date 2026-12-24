<template>
  <el-drawer
    v-bind="$attrs"
    ref="drawer"
    :model-value="visible"
    :append-to-body="true"
    :before-close="handleClose"
    :class="[
      'drawer',
      {
        'drawer__no-footer': !hasFooter,
        'drawer--custom-header': headerOwner,
        'drawer--detail': isDetail,
        'drawer--expanded': expanded,
        'is-dragging': !!touchResize
      }
    ]"
    :modal="modal"
    :resizable="resizable && !expanded"
    :size="drawerSize"
    :title="title"
    custom-class="drawer"
    destroy-on-close
    direction="rtl"
    @pointerdown="startTouchResize"
    @pointermove="moveTouchResize"
    @pointerup="finishTouchResize"
    @pointercancel="finishTouchResize"
    @lostpointercapture="finishTouchResize"
    @resize-end="handleResizeEnd"
    @update:model-value="handleUpdateModelValue"
  >
    <template #header="{ titleId, titleClass }">
      <span v-show="!headerOwner" :id="titleId" :class="titleClass" role="heading" aria-level="2">
        {{ title }}
        <span :id="helpTargetId" class="drawer__title-help" />
      </span>
      <div v-show="headerOwner" :id="headerTargetId" class="drawer__header-target" />
      <button
        v-if="isDetail && resizable"
        class="drawer__expand"
        type="button"
        v-button-tooltip="expandLabel"
        :aria-label="expandLabel"
        @click="expanded = !expanded"
      >
        <el-icon aria-hidden="true"
          ><ScaleToOriginal v-if="expanded" /><FullScreen v-else
        /></el-icon>
      </button>
    </template>
    <div class="drawer__content">
      <slot name="default">
        <component
          v-bind="componentProps"
          :is="resolvedComponent"
          :key="componentKey"
          v-if="resolvedComponent"
          ref="dynamicComponent"
          v-on="componentListeners"
        />
      </slot>
    </div>
    <div v-if="hasFooter" ref="drawerFooter" class="drawer__footer" />
  </el-drawer>
</template>

<script>
import { computed } from 'vue'
import {
  clampDrawerWidth,
  getStoredDrawerWidth,
  useDrawerResize
} from '@/composables/useDrawerResize'
import { resolveAsyncComponentCompat } from '@/utils/vue'
import {
  DRAWER_HEADER_CONTEXT,
  DRAWER_RUNTIME_CONTEXT,
  TAB_NAVIGATION_CONTEXT,
  TAB_NAVIGATION_SCOPE
} from './context'

// Start at the existing form width, with room to widen it on touch tablets.
const formSizing = {
  defaultSize: '80%',
  get maxWidthRatio() {
    return window.matchMedia('(min-width: 720px) and (any-pointer: coarse)').matches ? 0.96 : 0.8
  }
}

// A deliberately small form width should never be inherited by a table of related objects.
const detailSizing = {
  storageKey: 'detailDrawerWidth',
  minWidth: 480,
  maxWidthRatio: 0.96,
  defaultSize: 'min(90vw, 1280px)',
  largeScreenDefaultSize: 'min(90vw, 1280px)'
}

export default {
  provide() {
    return {
      [DRAWER_RUNTIME_CONTEXT]: computed(
        () => this.componentProps?.drawerContext || { isDrawer: true }
      ),
      [TAB_NAVIGATION_CONTEXT]: computed(
        () => this.tabNavigation || { scope: TAB_NAVIGATION_SCOPE.LOCAL }
      ),
      [DRAWER_HEADER_CONTEXT]: {
        targetId: this.headerTargetId,
        helpTargetId: this.helpTargetId,
        title: computed(() => this.title),
        claim: (owner) => {
          this.headerOwner = owner
        },
        release: (owner) => {
          if (this.headerOwner === owner) this.headerOwner = null
        }
      }
    }
  },
  props: {
    componentKey: { type: [String, Number], default: '' },
    tabNavigation: { type: Object, default: null },
    title: {
      type: String,
      default: ''
    },
    size: {
      type: [String, Number],
      default: null
    },
    resizable: {
      type: Boolean,
      default: true
    },
    component: {
      type: [String, Function, Object],
      default: ''
    },
    componentProps: {
      type: Object,
      default: () => ({})
    },
    componentListeners: {
      type: Object,
      default: () => ({})
    },
    visible: {
      type: Boolean,
      default: false
    },
    modal: {
      type: Boolean,
      default: true
    },
    hasFooter: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      expanded: false,
      touchResize: null,
      formSize: this.size ?? getStoredDrawerWidth(formSizing),
      detailSize: this.size ?? getStoredDrawerWidth(detailSizing),
      headerTargetId: `drawer-header-${this.$.uid}`,
      helpTargetId: `drawer-title-help-${this.$.uid}`,
      headerOwner: null,
      drawerResize: useDrawerResize(formSizing),
      detailResize: useDrawerResize(detailSizing),
      loading: false,
      formLabelWidth: '80px'
    }
  },
  computed: {
    isDetail() {
      return this.componentProps?.drawerContext?.action === 'detail'
    },
    drawerSize() {
      if (this.expanded) return '100%'
      if (this.touchResize?.width != null) return this.touchResize.width
      return this.isDetail ? this.detailSize : this.formSize
    },
    expandLabel() {
      return this.expanded ? this.$t('RestoreDrawerWidth') : this.$t('ExpandDrawer')
    },
    resolvedComponent() {
      if (!this.component) return null
      return resolveAsyncComponentCompat(this.component)
    }
  },
  watch: {
    size(val) {
      this.formSize = val ?? getStoredDrawerWidth(formSizing)
      this.detailSize = val ?? getStoredDrawerWidth(detailSizing)
    },
    isDetail() {
      this.touchResize = null
      this.expanded = false
    },
    visible(open) {
      this.touchResize = null
      if (open) this.expanded = false
    }
  },
  methods: {
    handleUpdateModelValue(val) {
      this.$emit('update:visible', val)
    },
    // Element Plus handles the mouse. Capture touch/pen only on its resize edge,
    // leaving scrolling, selection and controls inside the drawer untouched.
    startTouchResize(event) {
      const handle = event.target
      if (
        event.pointerType === 'mouse' ||
        !event.isPrimary ||
        event.button !== 0 ||
        this.touchResize ||
        !handle.classList.contains('el-drawer__dragger') ||
        handle.parentElement !== event.currentTarget
      ) {
        return
      }
      event.preventDefault()
      handle.setPointerCapture(event.pointerId)
      this.touchResize = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWidth: event.currentTarget.getBoundingClientRect().width,
        width: null
      }
    },
    moveTouchResize(event) {
      const drag = this.touchResize
      if (!drag || drag.pointerId !== event.pointerId) return
      const delta = drag.startX - event.clientX
      if (drag.width === null && Math.abs(delta) < 3) return
      drag.width = clampDrawerWidth(
        drag.startWidth + delta,
        this.isDetail ? detailSizing : formSizing
      )
    },
    finishTouchResize(event) {
      const drag = this.touchResize
      if (!drag || drag.pointerId !== event.pointerId) return
      if (event.type === 'pointerup') {
        this.moveTouchResize(event)
        if (drag.width !== null) this.handleResizeEnd(event, drag.width)
      }
      this.touchResize = null
    },
    handleResizeEnd(_event, size) {
      if (this.isDetail) this.detailSize = this.detailResize.persistDrawerWidth(size)
      else this.formSize = this.drawerResize.persistDrawerWidth(size)
    },
    async handleClose(done) {
      const dynamicComponent = this.$refs.dynamicComponent
      if (typeof dynamicComponent?.beforeDrawerClose === 'function') {
        const canClose = await dynamicComponent.beforeDrawerClose()
        if (canClose === false) {
          return
        }
      }
      this.$emit('close-drawer')
      done()
    }
  }
}
</script>

<style lang="scss">
.el-drawer.drawer.ltr,
.el-drawer.drawer.rtl {
  min-width: max(100px, 20vw);
  max-width: min(2000px, 80vw);

  > .el-drawer__dragger {
    touch-action: none;
  }

  @media (min-width: 720px) and (any-pointer: coarse) {
    max-width: min(2000px, 96vw);

    // Extend into the backdrop so the handle doesn't cover form controls.
    > .el-drawer__dragger {
      left: -14px;
      width: 24px;

      &::before {
        inset: 50% auto auto 14px;
        transform: translateY(-50%);
        height: 40px;
        border-radius: 2px;
        background-color: var(--el-border-color-darker);
      }
    }

    &.is-dragging > .el-drawer__dragger::before {
      background-color: var(--el-color-primary);
    }
  }

  &.drawer--detail {
    min-width: min(480px, 100vw);
    max-width: min(2000px, 96vw);

    &.drawer--expanded {
      max-width: 100%;
      border-radius: 0;
    }

    @media (max-width: 719px) {
      min-width: 100%;
      max-width: 100%;

      .drawer__expand,
      .el-drawer__dragger {
        display: none;
      }
    }
  }

  @media (max-width: 600px) {
    // A remembered desktop width must not squeeze a form into a phone-sized column.
    min-width: 100%;
    max-width: 100%;
    --page-inline-padding: 12px;
    --page-content-top-padding: 10px;
    --page-content-bottom-padding: 12px;
    --page-section-gap: 8px;

    > .el-drawer__dragger {
      display: none;
    }

    .el-drawer__header {
      padding-inline: var(--page-inline-padding);
    }

    .form-fields.el-form {
      margin-right: 0;
      padding-right: 0;
    }
  }
}

/*
 * el-drawer 使用 append-to-body（teleport 到 <body>），scoped :deep() 到不了它的内部，
 * 因此滚动/高度链必须写在非 scoped 块里，以 .el-drawer.drawer 为根匹配 teleport 后的节点。
 * 目标：__body 本身不滚；tab 详情页由内部 .tab-page-content 滚动、tabs 头固定；
 * 普通(非 tab)页面仍由 .drawer__content 整体滚动。
 */
.el-drawer.drawer {
  .el-drawer__title {
    min-width: 0;
    overflow-wrap: anywhere;
    line-height: 1.5;
  }

  .drawer__title-help:not(:empty) {
    display: inline-flex;
    vertical-align: middle;
  }

  .drawer__expand {
    flex: none;
    display: inline-grid;
    place-items: center;
    margin-inline: 8px 2px;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--el-text-color-regular);
    font-size: 16px;
    cursor: pointer;

    &:hover {
      background: var(--el-fill-color-light);
      color: var(--el-color-primary);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
    }
  }

  .el-drawer__close-btn {
    flex-shrink: 0;
  }

  .drawer__header-target {
    flex: 1 1 auto;
    min-width: 0;
  }

  // A page-provided header (icon, name, meta, actions) is taller than the plain title.
  &.drawer--custom-header .el-drawer__header {
    padding-block: 10px;
  }

  .el-drawer__body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
  }

  .form-fields.el-form {
    margin-right: 1px;
    padding-right: 15px;
    height: 100%;
  }

  .drawer__content {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
  }

  // 可调整宽度的抽屉中，表单及自定义字段可能带有固有宽度。逐级允许收缩，
  // 并限制控件不超过当前内容区，避免收窄时先被裁切、继续收窄后再横向溢出。
  .drawer__content > *,
  .drawer__content .el-form,
  .drawer__content .el-form-item,
  .drawer__content .el-form-item__content {
    min-width: 0;
    max-width: 100%;
  }

  .drawer__content .el-form-item__content > * {
    max-width: 100%;
  }

  // tab 详情页：整条链定高，滚动落在 .tab-page-content 上
  // 详情组件可能用一个 <div> 包住 TabPage 和附带的弹窗（如 AccountDetail），
  // 该 wrapper 须传递高度，否则 tab 页被内容撑高，滚动条退回 .drawer__content 并覆盖 tabs。
  .drawer__content > :has(> .page.tab-page) {
    height: 100%;
    min-height: 0;
  }

  .page.tab-page {
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .page.tab-page .page-content {
    height: 100%;
    min-height: 0;
    flex: 1 1 auto;
    overflow: hidden;
  }

  .page.tab-page .tab-page-wrapper {
    height: 100%;
    min-height: 0;
  }

  .page.tab-page .tab-page-content {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }
}
</style>

<style lang="scss" scoped>
.drawer__no-footer {
  :deep(.drawer) {
    // 仅普通(非 tab)页面沿用固定高 + 由 .drawer__content 整体滚动；
    // tab 页面改为内部 .tab-page-content 滚动(见下方 .page.tab-page 相关规则),
    // 不能再被这条固定高撑得比抽屉可视区更高,否则滚动条会贯穿到 tab 区域。
    .page:not(.tab-page) {
      height: calc(100vh - 55px);
    }
  }
}

.drawer {
  .drawer__content {
    flex: 1 1 auto;
    min-height: 0;
    background: var(--page-content-background-color, #f3f3f3);
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
  }

  :deep(.el-drawer__header) {
    min-height: 56px;
    margin-bottom: 0 !important;
    padding: 15px 20px;
    border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
    box-sizing: border-box;
    font-size: 16px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  :deep(.el-drawer__body) {
    display: flex;
    flex-direction: column;
    padding: 0;
    overflow: hidden;
  }

  :deep(.page.tab-page) {
    --tab-page-inline-padding: var(--page-inline-padding, 30px);

    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  :deep(.page.tab-page .page-content) {
    height: 100%;
    min-height: 0;
    flex: 1 1 auto;
    padding: 0 !important;
    overflow: hidden !important;
  }

  :deep(.page.tab-page .tab-page-wrapper) {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  :deep(.page.tab-page .tab-page-content) {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
    padding: 10px var(--page-inline-padding, 30px) var(--page-content-bottom-padding, 22px);
    box-sizing: border-box;
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--page-background-color, #fff);
  }

  :deep(.page.tab-page .tab-page-content .el-form),
  :deep(.page.tab-page .tab-page-content .form-fields),
  :deep(.page.tab-page .tab-page-content .el-card__body),
  :deep(.page.tab-page .tab-page-content .ibox),
  :deep(.page.tab-page .tab-page-content .page-content) {
    overflow: visible !important;
    max-height: none !important;
  }

  :deep(.el-form-item) {
    min-width: 565px;

    .el-card__body {
      padding-top: 10px;
      padding-bottom: 20px;
    }

    .form-buttons {
      margin-left: 13px;
    }

    .el-form {
      margin-right: 1px;
      padding-right: 15px;
      height: 100%;

      &.detail-card {
        padding-right: 0;
        margin-top: unset;
      }

      // Detail 中
      &.content {
        margin-right: 0;
      }

      .form-buttons {
        //position: absolute;
        // bottom: 13px;
        // margin-left: 20%;
        // margin-top: 0;
      }

      // Form 中的子 form
      .el-form {
        margin-left: 0;
        margin-top: 0;
        margin-bottom: 0;
      }

      .el-form-item {
        .el-form-item__label {
          padding-right: 20px;
        }

        .el-radio {
          line-height: 25px;
          margin-right: 13px;

          .el-radio__label {
            padding-left: 5px;
          }
        }
      }

      &.el-form--label-top {
        .el-radio-group {
          .el-radio {
            display: inline-flex;
            padding-bottom: 3px;
          }
        }

        .el-form-item {
          padding-left: 12px;

          .el-form-item__label {
            padding: 0 20px 0 0;
            line-height: 30px;
          }

          .sub-form {
            margin-left: -1px;

            .form-fields {
              max-height: unset;
            }
          }
        }

        &.form-fields {
          //overflow: auto;
          //max-height: calc(100vh - 180px);
        }

        .el-checkbox-group {
          .el-checkbox {
            display: block;
            padding-bottom: 3px;
          }
        }

        .el-form-item__content:has(.el-checkbox):not(:has(.el-checkbox-group)) {
          display: inline-block; /* 更改为 inline-block */
          //width: unset; /* 这个设置上去后，平台详情中， Automations 会有问题 */
          vertical-align: bottom;
        }

        .el-form-item__content {
          form {
            .el-form-item {
              padding-left: 0;
            }
          }
        }
      }

      .form-group-header {
        margin-left: 20px;
      }
    }

    .sql.container {
      display: none;
    }

    .page {
      .page-content {
        height: unset;
        padding-right: 10px;
        padding-left: 20px;

        & > div {
          margin-bottom: 1px;
        }
      }

      .ibox {
        margin-bottom: 10px;
        border: none;
      }
    }

    .drawer__content,
    .tab-page-content {
      height: 100%;
      background: var(--page-content-background-color, #f3f3f3);
    }

    .drawer__footer {
      border-top: solid 1px var(--el-border-color-lighter, #f3f3f3);
    }

    //.el-drawer__header {
    //  margin-bottom: 20px;
    //
    //  span {
    //    font-size: 16px;
    //    font-weight: 800;
    //    color: var(--color-text-primary);
    //  }
    //}
  }

  // DataForm 由自身容器宽度决定标签布局，不继承旧抽屉表单的固定最小宽度。
  :deep(.form-fields.el-form .el-form-item) {
    min-width: 0;
  }
}
</style>
