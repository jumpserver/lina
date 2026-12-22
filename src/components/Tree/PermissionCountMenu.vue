<template>
  <TreeCountMenu
    :title="$t('NodeAssetTreeMetricPermission')"
    :aria-label="$t('PermissionTree.ShowCounts')"
    :model-value="enabled ? modelValue : []"
    :options="options"
    :list-hint="userTree ? $t('PermissionTree.ClickHelp') : $t('PermissionTree.NodeAssetClickHelp')"
    :examples="[
      {
        icon: userTree ? 'nav-user-group' : 'nav-folder',
        label: userTree ? $t('UserGroup') : $t('Node'),
        count: preview
      },
      {
        icon: userTree ? 'nav-user' : 'nav-monitor',
        label: userTree ? $t('User') : $t('Asset'),
        count: leafPreview
      }
    ]"
    @change="$emit('change', $event)"
  />
</template>

<script setup>
import { computed } from 'vue'
import { leafPermissionCounts } from './permissionCounts'
import TreeCountMenu from './TreeCountMenu.vue'

const props = defineProps({
  enabled: Boolean,
  userTree: Boolean,
  modelValue: { type: Array, required: true },
  options: { type: Array, required: true }
})
defineEmits(['change'])

const preview = computed(() => {
  const example = { direct: 2, effective: 5, total: 12 }
  return props.modelValue.map((scope) => example[scope]).join('/')
})

const leafPreview = computed(() => {
  const example = { direct: 1, effective: 6, total: 6 }
  const counts = props.userTree ? props.modelValue : leafPermissionCounts(props.modelValue)
  return counts.map((scope) => example[scope]).join('/')
})
</script>
