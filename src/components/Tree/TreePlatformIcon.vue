<template>
  <PlatformIcon :src="src" class="tree-platform-icon" draggable="false" />
</template>

<script setup>
defineProps({ src: { type: String, required: true } })
</script>

<style scoped>
.tree-platform-icon {
  display: block;
  flex: none;
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  object-fit: contain;
}
</style>
