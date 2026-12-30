<template>
  <span v-if="!narrow" class="column-actions-label">{{ label || $t('Actions') }}</span>
  <span
    v-else
    class="column-actions-icon"
    role="img"
    :aria-label="label || $t('Actions')"
    v-button-tooltip.verbatim="label || $t('Actions')"
  >
    <svg-icon icon-class="list-actions" />
  </span>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'

defineProps({ label: String })

const breakpoint = window.matchMedia('(max-width: 719px)')
const narrow = ref(breakpoint.matches)
function updateLayout(event) {
  narrow.value = event.matches
}

breakpoint.addEventListener('change', updateLayout)
onBeforeUnmount(() => breakpoint.removeEventListener('change', updateLayout))
</script>

<style scoped>
.column-actions-label {
  cursor: default;
}

.column-actions-icon {
  display: inline-flex;
  vertical-align: middle;
  font-size: 14px;
  color: var(--el-text-color-regular);
  cursor: default;
}
</style>
