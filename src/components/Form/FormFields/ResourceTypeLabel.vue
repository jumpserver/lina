<template>
  <svg-icon v-if="!hideIcon && item.icon" :icon-class="item.icon" aria-hidden="true" />
  <span v-button-tooltip.overflow.verbatim="item.label" class="resource-type-select__name">
    {{ item.label }}
  </span>
  <span v-if="item.count != null" class="resource-type-select__count">{{ item.count }}</span>
</template>

<script setup>
defineProps({
  item: { type: Object, required: true },
  hideIcon: Boolean
})
</script>

<style scoped>
.resource-type-select__name {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resource-type-select__count {
  flex: none;
  padding-inline: 6px;
  border-radius: 10px;
  line-height: 18px;
  font-size: 11px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
}
</style>
