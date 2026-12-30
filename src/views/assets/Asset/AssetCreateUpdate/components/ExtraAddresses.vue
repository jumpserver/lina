<template>
  <div class="extra-addresses">
    <div v-for="([address, type], index) in modelValue" :key="rowKey(index)" class="address-row">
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
          v-for="value in extraAddressTypes"
          :key="value"
          :label="extraAddressTypeLabel(value, $t)"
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
import { nextTick } from 'vue'
import { useFormItem } from 'element-plus'
import { extraAddressTypes, extraAddressTypeLabel } from '@/views/assets/extraAddresses'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue'])
const { formItem } = useFormItem()
const rowKeys = []

// Edits replace the tuple, so keep its Vue key outside the submitted data.
function rowKey(index) {
  return (rowKeys[index] ??= Symbol())
}

function replace(index, entry) {
  const rows = [...props.modelValue]
  if (entry) {
    rows[index] = entry
  } else {
    rows.splice(index, 1)
    rowKeys.splice(index, 1)
  }
  emit('update:modelValue', rows)
  // ElInput validates on blur. Removing an invalid row also needs to clear its error.
  if (!entry) nextTick(() => formItem?.validate('blur', () => {}))
}
</script>

<style scoped>
.extra-addresses {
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
