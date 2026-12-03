<template>
  <div
    ref="bar"
    class="settings-drawer-actions"
    :class="{ 'settings-drawer-actions--warning': warning }"
  >
    <div class="settings-drawer-actions__buttons"><slot /></div>
  </div>
</template>

<script>
// Presentation only: callers own drafts, validation and close decisions.
export default {
  name: 'SettingsDrawerActions',
  data() {
    return { warning: false }
  },
  beforeUnmount() {
    this.clearFeedback()
  },
  methods: {
    highlight() {
      this.clearFeedback()
      this.warning = true
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      this.$refs.bar.scrollIntoView({
        block: 'nearest',
        behavior: 'instant'
      })
      if (!reducedMotion) {
        this.feedbackAnimation = this.$refs.bar.animate(
          [0, -4, 4, -3, 3, 0].map((offset) => ({ transform: `translateX(${offset}px)` })),
          { duration: 360, easing: 'ease-in-out' }
        )
      }
      this.feedbackTimer = setTimeout(() => {
        this.warning = false
        this.feedbackTimer = null
      }, 1000)
    },
    clearFeedback() {
      clearTimeout(this.feedbackTimer)
      this.feedbackTimer = null
      this.feedbackAnimation?.cancel()
      this.feedbackAnimation = null
      this.warning = false
    }
  }
}
</script>

<style scoped>
.settings-drawer-actions {
  position: relative;
  box-sizing: border-box;
  width: calc(100% + 12px);
  margin-top: 24px;
  margin-inline-start: -12px;
  padding: 12px;
  border-radius: 8px;
  transition: background-color 600ms ease-out;
}
.settings-drawer-actions::after {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: inherit;
  pointer-events: none;
  content: '';
  transition: border-color 600ms ease-out;
}
.settings-drawer-actions--warning {
  background: #fff3f3;
  transition-duration: 0s;
}
.settings-drawer-actions--warning::after {
  border-color: #f46767;
  transition-duration: 0s;
}
.settings-drawer-actions__buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
}
.settings-drawer-actions__buttons :deep(> .el-button) {
  margin: 0;
}
@media (max-width: 420px) {
  .settings-drawer-actions__buttons {
    gap: 8px;
  }
  .settings-drawer-actions__buttons :deep(> .el-button) {
    padding-inline: 10px;
  }
}
</style>
