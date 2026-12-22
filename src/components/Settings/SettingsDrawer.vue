<template>
  <el-drawer
    v-bind="$attrs"
    class="settings-drawer settings-data-form"
    :class="{ 'settings-data-form--pointer': pointerInteraction }"
    :model-value="visible"
    :size="drawerWidth"
    :resizable="resizable"
    append-to-body
    direction="rtl"
    @update:model-value="$emit('update:visible', $event)"
    @resize-end="handleResizeEnd"
  >
    <IBox class="settings-drawer__content"><slot /></IBox>
    <template
      v-for="name in Object.keys($slots).filter((name) => name !== 'default')"
      :key="name"
      #[name]="scope"
    >
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </el-drawer>
</template>

<script>
import IBox from '@/components/Common/IBox'
import { clampDrawerWidth } from '@/composables/useDrawerResize'
import inputModality from './inputModality'
import './controlStyles.scss'

export default {
  name: 'SettingsDrawer',
  components: { IBox },
  inheritAttrs: false,
  mixins: [inputModality],
  props: {
    visible: Boolean,
    width: { type: [String, Number], default: 'min(920px, 100vw)' },
    resizable: { type: Boolean, default: true }
  },
  emits: ['update:visible', 'resize-end'],
  data() {
    return { drawerWidth: this.width }
  },
  watch: {
    width(value) {
      this.drawerWidth = value
    }
  },
  methods: {
    handleResizeEnd(event, width) {
      this.drawerWidth = clampDrawerWidth(width) ?? this.drawerWidth
      this.$emit('resize-end', event, this.drawerWidth)
    }
  }
}
</script>

<style lang="scss">
.el-drawer.settings-drawer {
  --settings-drawer-padding: 20px;
  min-width: max(100px, 20vw);
  max-width: min(2000px, 80vw);
  color: var(--el-text-color-primary);

  > .el-drawer__header {
    flex-shrink: 0;
    gap: 16px;
    margin: 0;
    min-height: 56px;
    padding: 15px var(--settings-drawer-padding);
    border-bottom: 1px solid var(--el-border-color-light);
  }

  .el-drawer__title {
    min-width: 0;
    font-size: 16px;
    font-weight: 500;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  > .el-drawer__body {
    min-width: 0;
    min-height: 0;
    padding: 20px var(--settings-drawer-padding);
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--page-content-background-color, #f3f3f3);
  }

  .settings-drawer__content > .el-card__body {
    padding: var(--settings-drawer-padding);
  }

  > .el-drawer__footer {
    flex-shrink: 0;
    padding: 14px var(--settings-drawer-padding);
    border-top: 1px solid var(--el-border-color-light);
    background: var(--el-bg-color);
  }

  .el-button {
    border-radius: var(--list-corner-radius, 4px);
  }

  .el-button.dialog-cancel-action {
    --settings-action-font-weight: 400;
  }
}

@media (max-width: 600px) {
  .el-drawer.settings-drawer {
    --settings-drawer-padding: 12px;
  }
}
</style>
