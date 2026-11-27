<template>
  <Dialog
    v-bind="$attrs"
    class="settings-dialog"
    :class="{ 'settings-dialog--contained': !bodyScroll }"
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

export default {
  name: 'SettingsDialog',
  inheritAttrs: false,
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

    > .el-dialog__body {
      padding: 16px var(--settings-dialog-inline-padding);
    }
  }
}
</style>
