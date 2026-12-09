<template>
  <el-radio-group
    class="settings-radio-group"
    :class="{ 'settings-radio-group--inline': inline }"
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
import { observeRadioGroupLayout } from './radioGroupLayout'

export default {
  name: 'SettingsRadioGroup',
  inheritAttrs: false,
  props: {
    value: { type: [Number, String, Boolean], default: undefined },
    options: { type: Array, default: () => [] },
    disabled: Boolean,
    inline: Boolean
  },
  emits: ['change'],
  watch: {
    inline() {
      this.$nextTick(this.observeLayout)
    }
  },
  mounted() {
    this.observeLayout()
  },
  activated() {
    this.observeLayout()
  },
  deactivated() {
    this.stopLayout?.()
  },
  beforeUnmount() {
    this.stopLayout?.()
  },
  methods: {
    observeLayout() {
      this.stopLayout?.()
      this.stopLayout = this.inline ? observeRadioGroupLayout(this.$el) : null
    }
  }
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

.settings-radio-group--inline.el-radio-group {
  --radio-option-radius: var(--list-corner-radius, 4px);

  width: 100%;
  min-width: 0;
  max-width: 100%;
  flex-wrap: wrap;
  justify-content: flex-start;

  :deep(.el-radio.el-radio--small) {
    flex: 0 0 auto;
    width: auto;
    min-height: 28px;
    align-items: center;
    padding: 4px 10px;
    border-radius: var(--radio-option-radius);
  }

  &[data-radio-layout='stacked'] {
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;

    :deep(.el-radio.el-radio--small) {
      width: 100%;
      align-items: flex-start;
    }
  }

  &[data-radio-layout='measuring'] {
    flex-direction: row;
    flex-wrap: nowrap;

    :deep(.el-radio.el-radio--small) {
      width: max-content;
      max-width: none;
    }

    .settings-radio-group__name,
    .settings-radio-group__description {
      white-space: nowrap;
    }
  }
}

@media (pointer: coarse) {
  .settings-radio-group.el-radio-group :deep(.el-radio.el-radio--small) {
    min-height: 44px;
    padding-block: 11px;
  }

  .settings-radio-group--inline.el-radio-group :deep(.el-radio.el-radio--small) {
    --touch-inset: 6px;

    padding-block: 5px;
    border-block: var(--touch-inset) solid transparent;
    // 透明边框扩大点击区域，补回裁剪到内边距后减掉的纵向圆角。
    border-radius: var(--radio-option-radius) /
      calc(var(--radio-option-radius) + var(--touch-inset));
    background-clip: padding-box;
  }
}
</style>
