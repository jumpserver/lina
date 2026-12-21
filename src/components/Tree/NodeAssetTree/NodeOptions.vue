<template>
  <el-dropdown
    v-bind="treeDropdownProps"
    :hide-on-click="false"
    :persistent="false"
    :placement="placement"
    popper-class="x-tree-tools-popper node-asset-tree-node-tools-popper"
    @command="$emit('command', $event)"
  >
    <slot />
    <template #dropdown>
      <el-dropdown-menu v-bind="treeMenuProps" class="x-tree-tools__menu">
        <template v-for="(group, index) in groups" :key="group.field">
          <li v-if="index" class="x-tree-tools__divider" />
          <li class="x-tree-settings__title node-asset-tree__node-menu-title">
            <span>{{ group.title }}</span>
            <span v-if="!index" :title="label">{{ label }}</span>
          </li>
          <el-dropdown-item
            v-for="option in group.options"
            :key="option.value"
            :class="{ 'is-selected': group.value === option.value }"
            :command="{ field: group.field, value: option.value }"
          >
            <span class="x-tree-tools__icon"><svg-icon :icon-class="option.icon" /></span>
            <span>{{ option.label }}</span>
            <svg-icon
              v-if="group.value === option.value"
              class="x-tree-tools__check"
              icon-class="tree-check"
            />
          </el-dropdown-item>
        </template>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
import { treeDropdownProps, treeMenuProps } from '@/components/Tree/dropdown'

defineProps({
  groups: { type: Array, required: true },
  label: { type: String, required: true },
  placement: { type: String, default: 'bottom-end' }
})
defineEmits(['command'])
</script>

<style lang="scss" scoped>
.node-asset-tree__node-menu-title {
  display: flex;
  align-items: center;
  gap: 8px;

  span:first-child {
    flex: none;
  }

  span + span {
    margin-left: auto;
    max-width: 100px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
