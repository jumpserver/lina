<template>
  <el-radio-group
    size="small"
    :model-value="modelValue"
    :validate-event="false"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-radio-button :value="false">{{ $t('All') }} ({{ total }})</el-radio-button>
    <el-radio-button :value="true" :disabled="!pending">
      <i v-if="pending" class="fa fa-exclamation-circle" aria-hidden="true" />
      {{ $t('Pending') }} ({{ pending }})
    </el-radio-button>
  </el-radio-group>
</template>

<script>
export default {
  name: 'TargetStatusTabs',
  props: {
    modelValue: Boolean,
    total: { type: Number, required: true },
    pending: { type: Number, required: true }
  },
  emits: ['update:modelValue']
}
</script>

<style scoped>
.fa {
  color: var(--el-color-warning);
}
.is-active .fa {
  color: inherit;
}
</style>
