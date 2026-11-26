<template>
  <el-input
    :model-value="value"
    :disabled="disabled"
    :min="min"
    :max="max"
    :step="1"
    type="number"
    @update:model-value="$emit('change', $event)"
  >
    <template v-if="unit" #append>{{ unit }}</template>
  </el-input>
</template>

<script>
export default {
  inheritAttrs: false,
  props: {
    value: { type: [String, Number], default: '' },
    disabled: Boolean,
    unit: { type: String, default: '' },
    min: { type: Number, default: undefined },
    max: { type: Number, default: undefined }
  },
  emits: ['change']
}
</script>
