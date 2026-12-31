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
    <template v-if="hasHelp || $slots.header || $slots['header-extra']" #header="scope">
      <div class="settings-dialog__heading">
        <div class="settings-dialog__title-content">
          <slot name="header" v-bind="scope">
            <span :id="scope.titleId" :class="scope.titleClass">{{ $attrs.title }}</span>
          </slot>
        </div>
        <SettingsDialogHelp
          v-if="hasHelp"
          :active="!!$attrs.visible"
          :description="description"
          :description-highlights="descriptionHighlights"
        >
          <template v-if="$slots.help" #default><slot name="help" /></template>
        </SettingsDialogHelp>
        <div v-if="$slots['header-extra']" class="settings-dialog__header-extra">
          <slot name="header-extra" />
        </div>
      </div>
    </template>
    <template v-for="name in forwardedSlots" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import SettingsDialogHelp from './SettingsDialogHelp.vue'
import inputModality from './inputModality'
import './controlStyles.scss'

export default {
  name: 'SettingsDialog',
  inheritAttrs: false,
  mixins: [inputModality],
  components: { Dialog, SettingsDialogHelp },
  props: {
    width: { type: String, default: '520px' },
    maxHeight: { type: String, default: '640px' },
    bodyScroll: { type: Boolean, default: true },
    description: { type: String, default: '' },
    descriptionHighlights: { type: Array, default: () => [] }
  },
  emits: ['update:visible', 'confirm', 'cancel'],
  computed: {
    hasHelp() {
      return !!(this.description || this.$slots.help)
    },
    forwardedSlots() {
      return Object.keys(this.$slots).filter(
        (name) => !['header', 'header-extra', 'help'].includes(name)
      )
    }
  }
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
  max-height: min(
    var(--settings-dialog-max-height, 640px),
    calc(var(--dialog-visible-height, 100dvh) - 32px)
  );
  overflow: hidden;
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

  .settings-dialog__heading {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .settings-dialog__title-content {
    flex: 0 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .settings-dialog__header-extra {
    flex: none;
    margin-inline-start: auto;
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

  .el-button.dialog-cancel-action {
    --settings-action-font-weight: 400;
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
