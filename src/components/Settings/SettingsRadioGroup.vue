<template>
  <el-radio-group
    class="settings-radio-group"
    :model-value="value"
    :disabled="disabled"
    @change="$emit('change', $event)"
  >
    <el-radio
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :disabled="option.disabled || undefined"
    >
      <span class="settings-radio-group__name">{{ option.label }}</span>
      <span v-if="option.description" class="settings-radio-group__description">
        {{ option.description }}
      </span>
    </el-radio>
  </el-radio-group>
</template>

<script>
export default {
  name: 'SettingsRadioGroup',
  inheritAttrs: false,
  props: {
    value: { type: [Number, String], default: undefined },
    options: { type: Array, default: () => [] },
    disabled: Boolean
  },
  emits: ['change']
}
</script>

<style lang="scss" scoped>
.settings-radio-group__name,
.settings-radio-group__description {
  display: block;
  overflow-wrap: anywhere;
}
.settings-radio-group__description {
  margin-top: 3px;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.settings-radio-group.el-radio-group {
  :deep(.el-radio.el-radio--small) {
    --el-radio-font-size: 13px;
    --el-radio-text-color: var(--color-text-primary);
    box-sizing: border-box;
    align-items: flex-start;
    height: auto;
    min-height: 44px;
    min-width: 0;
    width: 100%;
    max-width: 100%;
    margin: 0;
    padding: 8px 10px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    white-space: normal;
    line-height: 20px;
    transition: background-color 150ms ease;

    &:not(.is-disabled):hover {
      background-color: var(--el-fill-color-lighter);
    }

    &.is-checked:not(.is-disabled) {
      background-color: var(--el-fill-color-light);

      &:hover {
        background-color: var(--el-fill-color);
      }
    }

    .el-radio__inner {
      width: 14px;
      height: 14px;
    }

    .el-radio__label {
      flex: 1;
      padding-block: 0;
      padding-inline-start: 8px;
      font-size: 13px;
      line-height: 20px;
    }

    .el-radio__input.is-checked:not(.is-disabled) {
      .el-radio__inner {
        background: var(--el-bg-color);

        &::after {
          width: 6px;
          height: 6px;
          background: var(--el-color-primary);
        }
      }

      + .el-radio__label {
        color: var(--color-text-primary);
      }
    }
  }

  :deep(.el-radio.el-radio--small .el-radio__input) {
    display: inline-flex;
    align-items: center;
    flex: 0 0 auto;
    height: 20px;
  }
}

@media (pointer: coarse) {
  .settings-radio-group.el-radio-group :deep(.el-radio.el-radio--small) {
    min-height: 44px;
    padding-block: 11px;
  }
}
</style>
