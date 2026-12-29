<template>
  <div class="target-summary">
    <strong>{{ $t('OpsInventory.AssetsCount', { count }) }}</strong>
    <span class="names" :title="names">{{ names }}</span>
    <span v-if="count > 3">+{{ count - 3 }}</span>
    <el-button link type="primary" :disabled="disabled" @click="$emit('edit')">{{
      $t('Edit')
    }}</el-button>
  </div>
</template>

<script setup>
defineProps({
  count: { type: Number, required: true },
  names: { type: String, required: true },
  disabled: Boolean
})
defineEmits(['edit'])
</script>

<style scoped lang="scss">
.target-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  white-space: nowrap;
  .names {
    color: var(--el-text-color-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  strong {
    font-weight: 500;
  }
}
</style>
