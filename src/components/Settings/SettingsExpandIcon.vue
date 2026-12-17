<template>
  <el-icon class="settings-expand-icon" :class="{ 'is-expanded': expanded }" aria-hidden="true">
    <ArrowRight />
  </el-icon>
</template>

<script>
export default {
  name: 'SettingsExpandIcon',
  props: { expanded: Boolean }
}
</script>

<style scoped>
.settings-expand-icon {
  flex: 0 0 auto;
  transition: transform 150ms ease;
}

.settings-expand-icon.is-expanded {
  transform: rotate(90deg);
}

@media (prefers-reduced-motion: reduce) {
  .settings-expand-icon {
    transition: none;
  }
}
</style>
