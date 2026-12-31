<template>
  <span class="asset-address">
    <span>{{ address }}</span>
    <CopyButton :value="address" :label="address" />
    <span v-if="typeLabel" class="type-label">{{ typeLabel }}</span>
  </span>
</template>

<script setup>
import CopyButton from '@/components/Common/CopyButton/index.vue'

defineProps({
  address: { type: String, required: true },
  typeLabel: { type: String, default: '' }
})
</script>

<style scoped>
.asset-address {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-wrap: anywhere;
}
.type-label {
  color: var(--el-text-color-secondary);
}
</style>
