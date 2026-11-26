<template>
  <div
    class="settings-save-bar"
    :class="{
      'settings-save-bar--hidden': !dirty,
      'settings-save-bar--warning': warning
    }"
    :aria-hidden="!dirty"
    :inert="!dirty"
  >
    <span class="settings-save-bar__hint" :title="iHint">{{ iHint }}</span>
    <div class="settings-save-bar__buttons">
      <el-button link :disabled="pending" @click="$emit('reset')">{{ iResetLabel }}</el-button>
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
  deactivated() {
    this.clearFeedback()
  },
  beforeUnmount() {
    this.clearFeedback()
  },
  methods: {
    highlight() {
      this.clearFeedback()
      if (!this.dirty) return
      this.warning = true
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.feedbackAnimation = this.$el?.animate?.(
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
  width: calc(100% - 32px);
  margin-top: 20px;
  margin-inline: auto;
  padding: 16px 24px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  background: var(--el-bg-color, #fff);
  box-shadow:
    0 6px 24px rgb(0 0 0 / 10%),
    0 2px 6px rgb(0 0 0 / 5%);
  transition:
    background-color 400ms ease-out,
    border-color 400ms ease-out;
}

.settings-save-bar__hint {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: #000;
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
    width: calc(100% - 16px);
    padding: 12px 16px;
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
