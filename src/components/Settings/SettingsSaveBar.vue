<template>
  <span ref="anchor" class="settings-save-bar-anchor" aria-hidden="true" />
  <div
    v-bind="$attrs"
    ref="bar"
    class="settings-save-bar"
    :class="{
      'settings-save-bar--floating': floating,
      'settings-save-bar--hidden': !dirty,
      'settings-save-bar--warning': warning
    }"
    :aria-hidden="!dirty"
    :inert="!dirty"
  >
    <span class="settings-save-bar__hint" :title="iHint">{{ iHint }}</span>
    <div class="settings-save-bar__buttons">
      <el-button class="settings-reset-action" link :disabled="pending" @click="$emit('reset')">{{
        iResetLabel
      }}</el-button>
      <el-button
        type="primary"
        size="small"
        :disabled="!canSubmit || pending"
        :loading="pending"
        @click="$emit('save')"
      >
        {{ iSaveLabel }}
      </el-button>
    </div>
  </div>
</template>

<script>
export default {
  name: 'SettingsSaveBar',
  inheritAttrs: false,
  props: {
    dirty: Boolean,
    pending: Boolean,
    canSubmit: { type: Boolean, default: true },
    hint: { type: String, default: '' },
    saveLabel: { type: String, default: '' },
    resetLabel: { type: String, default: '' }
  },
  emits: ['save', 'reset'],
  data() {
    return {
      floating: false,
      scrollContainer: null,
      scrollTarget: null,
      resizeObserver: null,
      scrollFrame: null,
      warning: false,
      feedbackTimer: null,
      feedbackAnimation: null
    }
  },
  computed: {
    iHint() {
      return this.hint || this.$t('SettingsForm.SaveHint')
    },
    iSaveLabel() {
      return this.saveLabel || this.$t('SettingsForm.Save')
    },
    iResetLabel() {
      return this.resetLabel || this.$t('SettingsForm.Reset')
    }
  },
  watch: {
    dirty: {
      flush: 'sync',
      handler(dirty) {
        if (!dirty) this.clearFeedback()
      }
    }
  },
  mounted() {
    this.observeScrollPosition()
  },
  activated() {
    this.observeScrollPosition()
  },
  deactivated() {
    this.stopObservingScrollPosition()
    this.clearFeedback()
  },
  beforeUnmount() {
    this.stopObservingScrollPosition()
    this.clearFeedback()
  },
  methods: {
    observeScrollPosition() {
      this.stopObservingScrollPosition()
      // Settings pages scroll inside Page/TabPage. Standalone consumers can
      // instead use the document, without knowing any page-specific selector.
      const contentAncestors = []
      let ancestor = this.$refs.bar.parentElement
      while (ancestor && ancestor !== document.documentElement) {
        contentAncestors.push(ancestor)
        if (/(auto|scroll|overlay)/.test(getComputedStyle(ancestor).overflowY)) break
        ancestor = ancestor.parentElement
      }
      this.scrollContainer = ancestor || document.scrollingElement
      this.scrollTarget =
        this.scrollContainer === document.scrollingElement ? window : this.scrollContainer
      this.scrollTarget.addEventListener('scroll', this.scheduleScrollPosition, { passive: true })
      window.addEventListener('resize', this.scheduleScrollPosition, { passive: true })
      this.resizeObserver = new ResizeObserver(this.scheduleScrollPosition)
      // Re-evaluate when cards grow, translations wrap or the viewport changes,
      // including while the hidden bar retains its normal layout space.
      for (const element of new Set([...contentAncestors, this.scrollContainer])) {
        this.resizeObserver.observe(element)
      }
      this.updateScrollPosition()
    },
    scheduleScrollPosition() {
      if (this.scrollFrame !== null) return
      this.scrollFrame = requestAnimationFrame(() => {
        this.scrollFrame = null
        this.updateScrollPosition()
      })
    },
    updateScrollPosition() {
      if (!this.scrollContainer) return
      // The anchor stays in normal flow while sticky positioning lifts the bar
      // above it. Measure that displacement, not whether the page is scrolled
      // to its end: a short page's bar should always use the cards' full width.
      const normalTop = this.$refs.anchor.getBoundingClientRect().bottom
      const actualTop = this.$refs.bar.getBoundingClientRect().top
      this.floating = normalTop - actualTop > 1
    },
    stopObservingScrollPosition() {
      this.scrollTarget?.removeEventListener('scroll', this.scheduleScrollPosition)
      window.removeEventListener('resize', this.scheduleScrollPosition)
      this.resizeObserver?.disconnect()
      cancelAnimationFrame(this.scrollFrame)
      this.scrollFrame = null
      this.resizeObserver = null
      this.scrollTarget = null
      this.scrollContainer = null
    },
    highlight() {
      this.clearFeedback()
      if (!this.dirty) return
      this.warning = true
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.feedbackAnimation = this.$refs.bar?.animate?.(
          [0, -4, 4, -3, 3, 0].map((offset) => ({ transform: `translateX(${offset}px)` })),
          { duration: 360, easing: 'ease-in-out' }
        )
      }
      // Visual feedback expires independently of the form's unsaved-changes guard.
      this.feedbackTimer = setTimeout(this.clearFeedback, 1000)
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

<style lang="scss" scoped>
.settings-save-bar-anchor {
  display: block;
  flex: none;
  height: 20px;
  pointer-events: none;
}

.settings-save-bar {
  position: sticky;
  bottom: 16px;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 12px 20px;
  box-sizing: border-box;
  width: 100%;
  margin-top: 0;
  margin-inline: auto;
  padding: 16px 24px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  background: var(--el-bg-color, #fff);
  box-shadow:
    0 6px 24px rgb(0 0 0 / 10%),
    0 2px 6px rgb(0 0 0 / 5%);
  transition:
    width 180ms ease-out,
    background-color 400ms ease-out,
    border-color 400ms ease-out;
}

.settings-save-bar--floating {
  width: calc(100% - 32px);
}

.settings-save-bar__hint {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--settings-strong-text-color, #000);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.6;
  overflow-wrap: anywhere;
  white-space: nowrap;
  text-overflow: ellipsis;
}

// Keep the hidden bar's space and hide child button transitions immediately.
.settings-save-bar--hidden {
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
  transition: none;
}

.settings-save-bar--warning {
  border-color: #f46767;
  background: #fff3f3;
  transition-duration: 0s;
}

.settings-save-bar__buttons {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  flex-wrap: nowrap;
  gap: 24px;
  margin-inline-start: auto;

  .el-button {
    height: auto;
    min-height: 32px;
    margin: 0;
    white-space: nowrap;
    line-height: 1.5;
  }

  .el-button.is-link {
    font-size: 13px;
  }

  .el-button--primary {
    height: 30px;
    min-height: 30px;
    padding: 8px 12px;
    border-radius: var(--list-corner-radius, 4px);
    font-size: 12px;
    line-height: 1.3;
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-save-bar {
    transition: none;
  }
}

@container settings-form (max-width: 440px) {
  .settings-save-bar {
    bottom: 12px;
    column-gap: 12px;
    padding: 12px 16px;
  }

  .settings-save-bar--floating {
    width: calc(100% - 16px);
  }

  .settings-save-bar__buttons {
    gap: 16px;
  }
}

@container settings-form (max-width: 360px) {
  .settings-save-bar {
    column-gap: 6px;
    padding-inline: 8px;
  }

  .settings-save-bar__buttons {
    gap: 8px;

    .el-button.is-link {
      padding-inline: 0;
    }
  }
}
</style>
