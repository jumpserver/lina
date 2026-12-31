<template>
  <div class="target-picker__order">
    <div class="target-picker__controls">
      <span v-if="!labelled">{{ $t('OpsInventory.AccountMatchOrder') }}</span>
      <el-input-tag
        ref="accounts"
        class="target-picker__accounts"
        :aria-label="$t('OpsInventory.AccountMatchOrder')"
        :model-value="order"
        :placeholder="`${$t('Username')} (${$t('EnterToContinue')})`"
        :disabled="disabled"
        :delimiter="/[,，\r\n]/"
        :validate-event="false"
        save-on-blur
        draggable
        @update:model-value="$emit('change', $event)"
      >
        <template #suffix>
          <el-select
            class="target-picker__fallback"
            :model-value="fallback"
            :aria-label="$t('OpsInventory.WhenUnmatched')"
            :disabled="disabled"
            :validate-event="false"
            @pointerdown.capture="$refs.accounts.blur()"
            @update:model-value="$emit('update:fallback', $event)"
          >
            <template #prefix
              ><span class="fallback-label">{{ $t('OpsInventory.WhenUnmatched') }}</span></template
            >
            <el-option value="manual" :label="$t('OpsInventory.ChooseManually')" />
            <el-option value="first_privileged" :label="$t('OpsInventory.FirstPrivileged')" />
            <el-option value="first_available" :label="$t('OpsInventory.FirstAvailable')" />
          </el-select>
        </template>
      </el-input-tag>
    </div>
    <div class="target-picker__help" :class="{ 'is-error': invalidOrder }">
      {{ invalidOrder ? $t('OpsInventory.InvalidRange') : $t('OpsInventory.AccountHint') }}
    </div>
  </div>
</template>
<script setup>
defineProps({
  order: { type: Array, required: true },
  fallback: { type: String, default: 'manual' },
  labelled: Boolean,
  disabled: Boolean,
  invalidOrder: Boolean
})
defineEmits(['change', 'update:fallback'])
</script>
<style lang="scss" scoped>
.target-picker {
  &__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    line-height: 24px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  &__order {
    container-type: inline-size;
  }
  &__accounts {
    flex: 1 1 250px;
    max-width: 560px;
    min-height: 30px;
    min-width: 0;
    :deep(.el-input-tag__suffix) {
      max-width: 55%;
      padding-inline: 0;
    }
  }
  &__fallback {
    width: 196px;
    max-width: 100%;
    border-inline-start: 1px solid var(--el-border-color);
    :deep(.el-select__wrapper) {
      border: 0;
      box-shadow: none;
      background: transparent;
      min-height: 22px;
    }
    :deep(.el-select__wrapper.is-focused) {
      box-shadow: none;
      background: var(--el-fill-color-light);
    }
    .fallback-label {
      color: var(--el-text-color-secondary);
    }
  }
  @container (max-width: 520px) {
    &__fallback {
      width: 130px;
      :deep(.el-select__prefix) {
        display: none;
      }
    }
  }
  &__help {
    margin-top: 5px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-secondary);
    &.is-error {
      color: var(--el-color-danger);
    }
  }
}
</style>
