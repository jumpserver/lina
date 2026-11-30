<template>
  <Dialog
    v-bind="$attrs"
    class="settings-dialog"
    :class="{
      'settings-dialog--contained': !bodyScroll,
      'settings-dialog--pointer': pointerInteraction
    }"
    :width="width"
    :max-width="width"
    :style="{ '--settings-dialog-max-height': maxHeight }"
    @update:visible="$emit('update:visible', $event)"
    @confirm="$emit('confirm')"
    @cancel="$emit('cancel')"
  >
    <template v-for="(_, name) in $slots" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import inputModality from './inputModality'

export default {
  name: 'SettingsDialog',
  inheritAttrs: false,
  mixins: [inputModality],
  components: { Dialog },
  props: {
    width: { type: String, default: '520px' },
    maxHeight: { type: String, default: '640px' },
    bodyScroll: { type: Boolean, default: true }
  },
  emits: ['update:visible', 'confirm', 'cancel']
}
</script>

<style lang="scss">
// Dialog is teleported to body; scope these rules with an opt-in class instead
// of changing ordinary dialogs or create/update drawers throughout the app.
.el-dialog.dialog.settings-dialog {
  --settings-dialog-inline-padding: 24px;
  display: flex;
  flex-direction: column;
  max-height: min(var(--settings-dialog-max-height, 640px), calc(100vh - 32px));
  max-height: min(var(--settings-dialog-max-height, 640px), calc(100dvh - 32px));
  overflow: hidden;
  border-radius: 8px;
  box-shadow: var(--el-box-shadow-light);

  > .el-dialog__header {
    padding: 20px 56px 18px 24px !important;
    border-bottom-color: var(--el-border-color-lighter);
  }

  .el-dialog__title {
    font-size: 17px;
    font-weight: 500;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .el-dialog__headerbtn {
    border-radius: var(--list-corner-radius, 4px);
  }

  > .el-dialog__header,
  > .el-dialog__footer {
    flex: 0 0 auto;
  }

  > .el-dialog__body {
    flex: 0 1 auto;
    min-height: 0;
    padding: 20px var(--settings-dialog-inline-padding);
    overflow: auto;
    overscroll-behavior: contain;
  }

  > .el-dialog__footer {
    padding: 16px var(--settings-dialog-inline-padding) !important;
    overflow: hidden;
  }

  // Match the body and footer's usable right edge even with classic scrollbars.
  &:not(.settings-dialog--contained) {
    > .el-dialog__body,
    > .el-dialog__footer {
      scrollbar-gutter: stable;
    }
  }

  .el-button {
    border-radius: var(--list-corner-radius, 4px);
  }

  .settings-dialog-link {
    padding: 0;
    border: 0;
    color: var(--color-link, var(--el-color-primary));
    background: transparent;
    font: inherit;
    font-size: 12px;
    line-height: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 2px;
    cursor: pointer;

    &.settings-dialog-link--danger {
      color: var(--el-color-danger);
    }

    &:hover,
    &:active {
      border: 0;
      background: transparent;
      text-decoration-thickness: 1px;
    }

    &:disabled,
    &[aria-disabled='true'] {
      color: var(--el-disabled-text-color);
      cursor: not-allowed;
    }
  }

  .el-alert {
    border-radius: var(--list-corner-radius, 4px);

    .el-alert__title,
    .el-alert__description {
      font-size: 12px;
      font-weight: 400;
      line-height: 20px;
    }
  }

  // Opt in when a child keeps its toolbar fixed and scrolls its own content.
  &.settings-dialog--contained > .el-dialog__body {
    display: flex;
    flex-direction: column;
    overflow: hidden;

    > div {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }
  }
}

@media (max-width: 480px), (max-height: 480px) {
  .el-dialog.dialog.settings-dialog {
    --settings-dialog-inline-padding: 20px;

    > .el-dialog__header {
      padding: 16px 50px 14px 18px !important;
    }

    > .el-dialog__body {
      padding: 16px var(--settings-dialog-inline-padding);
    }
  }
}
</style>
