<template>
  <div class="secondary-addresses">
    <div v-for="([address, type], index) in modelValue" :key="index" class="address-row">
      <el-input
        :model-value="address"
        :aria-label="$t('ToolSettings.Address')"
        :placeholder="$t('ToolSettings.Address')"
        :disabled="disabled"
        @update:model-value="replace(index, [$event, type])"
      />
      <el-select
        :model-value="type"
        :aria-label="$t('Type')"
        :disabled="disabled"
        @update:model-value="replace(index, [address, $event])"
      >
        <el-option
          v-for="value in secondaryAddressTypes"
          :key="value"
          :label="secondaryAddressTypeLabel(value, $t)"
          :value="value"
        />
      </el-select>
      <el-button
        v-button-tooltip="$t('Remove')"
        :aria-label="$t('Remove')"
        :disabled="disabled"
        class="table-action-btn"
        @click="replace(index)"
      >
        <template #icon><svg-icon icon-class="action-remove" /></template>
      </el-button>
    </div>
    <el-button
      link
      type="primary"
      icon="Plus"
      :disabled="disabled"
      @click="emit('update:modelValue', [...modelValue, ['', 'normal']])"
    >
      {{ $t('Add') }}
    </el-button>
  </div>
</template>

<script setup>
import { secondaryAddressTypes, secondaryAddressTypeLabel } from '@/views/assets/secondaryAddresses'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue'])

function replace(index, entry) {
  const rows = [...props.modelValue]
  if (entry) rows[index] = entry
  else rows.splice(index, 1)
  emit('update:modelValue', rows)
}
</script>

<style scoped>
.secondary-addresses {
  display: grid;
  gap: 8px;
  width: 100%;
  justify-items: start;
}
.address-row {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr) auto;
  align-items: center;
  gap: 8px;
  width: 100%;
}
</style>
