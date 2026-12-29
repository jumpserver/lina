<template>
  <span
    class="column-actions-icon"
    role="img"
    :aria-label="label || $t('Actions')"
    :title="label || $t('Actions')"
  >
    <svg-icon icon-class="list-actions" />
  </span>
</template>

<script setup>
defineProps({ label: String })
</script>

<style scoped>
.column-actions-icon {
  display: inline-flex;
  vertical-align: middle;
  font-size: 14px;
  color: var(--el-text-color-regular);
  cursor: default;
}
</style>
