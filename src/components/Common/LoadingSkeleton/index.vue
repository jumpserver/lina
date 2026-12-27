<template>
  <div class="loading-skeleton" role="status" :aria-label="$t('Loading')">
    <slot />
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/mixin';

.loading-skeleton {
  --skeleton-surface: var(--el-bg-color, #fff);

  position: relative;
  isolation: isolate;
  overflow: hidden;
  pointer-events: none;
  user-select: none;

  :deep(:where(.skeleton-block)) {
    @include mixin.skeleton-block;
    display: block;
    max-width: 100%;
  }

  // One moving highlight across the whole surface, regardless of cell count.
  @media (prefers-reduced-motion: no-preference) {
    &::after {
      content: '';
      position: absolute;
      z-index: 2;
      inset: 0;
      background: linear-gradient(
        100deg,
        transparent 28%,
        var(--skeleton-surface) 50%,
        transparent 72%
      );
      opacity: 0.78;
      animation: skeleton-sweep 1.45s ease-in-out infinite;
    }
  }
}

@keyframes skeleton-sweep {
  from {
    transform: translateX(-78%);
  }
  to {
    transform: translateX(78%);
  }
}
</style>
