<template>
  <TreeSettingsSubmenu
    multiple
    icon="tree-counts"
    entry-class="permission-count-menu"
    trigger-class="permission-count-trigger"
    popper-class="permission-count-popper"
    :title="title"
    :group-title="$t('NodeAssetTreeMetric')"
    :model-value="modelValue"
    :options="options"
    @change="$emit('change', $event)"
  >
    <li class="x-tree-tools__divider" role="separator" />
    <li class="permission-preview" aria-live="polite">
      <span>{{ $t('Preview') }}</span>
      <span class="permission-preview__examples">
        <span v-for="row in examples" :key="row.label" class="permission-preview__row">
          <svg-icon :icon-class="row.icon" />
          {{ row.label }}
          <span v-if="modelValue.length">({{ row.count }})</span>
        </span>
      </span>
    </li>
  </TreeSettingsSubmenu>
</template>

<script setup>
import TreeSettingsSubmenu from './TreeSettingsSubmenu.vue'

defineProps({
  title: { type: String, required: true },
  modelValue: { type: Array, required: true },
  options: { type: Array, required: true },
  examples: { type: Array, required: true }
})
defineEmits(['change'])
</script>

<style lang="scss" scoped>
:global(.permission-count-popper .el-dropdown-menu) {
  min-width: 168px;
}

.permission-preview {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: var(--tree-menu-padding-y) 4px;
  color: var(--tree-muted-color);
  font-size: 11px;
  line-height: 18px;
}

.permission-preview__examples {
  display: grid;
  gap: 4px;
}

.permission-preview__row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--tree-text-color);
  font-size: var(--tree-font-size);
  white-space: nowrap;

  .svg-icon {
    color: var(--el-color-primary);
  }

  span {
    color: var(--tree-muted-color);
    font-size: var(--tree-font-size);
    font-variant-numeric: tabular-nums;
  }
}
</style>
