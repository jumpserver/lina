<template>
  <span class="ukey-algorithm" :class="{ 'is-detected': detected }">{{ modelValue }}</span>
</template>

<script setup>
import { computed } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({ modelValue: { type: String, default: '' } })

// Core returns a translated hint in the same field until it detects an algorithm.
const detected = computed(() => /^(?:SM2|(?:RSA|ECDSA)(?:-\d+)?)$/.test(props.modelValue))
</script>

<style scoped>
.ukey-algorithm {
  color: var(--color-help-text);
  font-size: 12px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.ukey-algorithm.is-detected {
  padding: 1px 8px;
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-color-primary-dark-2);
  background-color: var(--el-color-primary-light-9);
  font-size: 13px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
</style>
