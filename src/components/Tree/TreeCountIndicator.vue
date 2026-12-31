<template>
  <span
    v-if="ready"
    v-button-tooltip="error || $t('TreeCounting')"
    class="tree-count-indicator"
    :class="{ 'is-error': error }"
    role="status"
    :aria-label="error || $t('TreeCounting')"
  >
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <use href="#icon-tree-counts" :class="{ 'count-track': !error }" />
      <g v-if="!error" class="count-fill" fill="currentColor" stroke="currentColor">
        <use v-for="bar in 3" :key="bar" :href="'#tree-count-bar-' + bar" />
      </g>
    </svg>
  </span>
</template>

<script setup>
import { ref, watchEffect } from 'vue'

const props = defineProps({ error: String, delayed: Boolean })
// Delay only the first appearance. A manual refresh or an error takes priority.
const ready = ref(false)
watchEffect((onCleanup) => {
  if (ready.value) return
  if (!props.delayed || props.error) {
    ready.value = true
    return
  }
  const timer = setTimeout(() => {
    ready.value = true
  }, 300)
  onCleanup(() => clearTimeout(timer))
})
</script>

<style lang="scss" scoped>
.tree-count-indicator {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--tree-tool-size);
  height: var(--tree-tool-size);
  color: var(--tree-muted-color);

  &.is-error {
    color: var(--el-color-danger);
  }
}

.count-track {
  --tree-count-track: currentColor;
  opacity: 0.36;
}

.count-fill use {
  transform-box: stroke-box;
  transform-origin: center bottom;
  animation: count-fill 1.2s linear infinite;

  // Start all three bars in motion, staggered so they never pause together.
  @for $bar from 1 through 3 {
    &:nth-child(#{$bar}) {
      animation-delay: ($bar - 4) * 150ms;
    }
  }
}

@keyframes count-fill {
  from {
    transform: scaleY(0);
  }

  80%,
  100% {
    transform: scaleY(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .count-track {
    opacity: 1;
  }

  .count-fill {
    display: none;
  }
}
</style>
