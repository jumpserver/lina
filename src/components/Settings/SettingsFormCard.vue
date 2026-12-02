<template>
  <SettingsCard
    v-bind="$attrs"
    class="settings-form-card"
    :class="{
      'settings-form-card--warning': warning,
      'settings-form-card--reminded': needsAttention && noticeWarned,
      'settings-form-card--sticky-footer': stickyFooter,
      'settings-form-card--floating-footer': floatingFooter
    }"
    :title="title"
    :description="description"
    :description-summary="descriptionSummary"
    :compact="compact"
    :hidden="hidden"
    :collapsed="collapsed"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <slot />
    <template v-if="dirty || (incomplete && noticeWarned)" #footer>
      <div class="settings-form-card__footer">
        <span class="settings-form-card__notice" :title="noticeText">{{ noticeText }}</span>
        <div class="settings-form-card__actions">
          <el-button
            class="settings-reset-action"
            link
            :disabled="!dirty || pending"
            @click="reset"
            >{{ $t('SettingsForm.Reset') }}</el-button
          >
          <el-button
            type="primary"
            size="small"
            :disabled="!dirty || !canSubmit || pending"
            :loading="pending"
            @click="save"
            >{{ $t('Submit') }}</el-button
          >
        </div>
      </div>
    </template>
  </SettingsCard>
</template>

<script>
import SettingsCard from './SettingsCard.vue'

// Presentation only: callers own each card's draft, validation and persistence.
export default {
  name: 'SettingsFormCard',
  inheritAttrs: false,
  components: { SettingsCard },
  props: {
    ...SettingsCard.props,
    dirty: Boolean,
    incomplete: Boolean,
    pending: Boolean,
    warning: Boolean,
    canSubmit: { type: Boolean, default: true }
  },
  emits: ['reset', 'save'],
  data() {
    return { noticeWarned: false, stickyFooter: false, floatingFooter: false }
  },
  computed: {
    needsAttention() {
      return this.dirty || this.incomplete
    },
    noticeText() {
      return this.$t(this.incomplete ? 'SettingsForm.CardIncomplete' : 'SettingsForm.CardUnsaved')
    }
  },
  watch: {
    warning: {
      immediate: true,
      handler(warning) {
        if (warning && this.needsAttention) this.noticeWarned = true
      }
    },
    needsAttention(needsAttention) {
      if (!needsAttention) this.noticeWarned = false
      else if (this.warning) this.noticeWarned = true
    }
  },
  mounted() {
    this.observeFooterPosition()
  },
  activated() {
    this.observeFooterPosition()
  },
  updated() {
    this.scheduleFooterPosition()
  },
  deactivated() {
    this.stopFooterObserver()
  },
  beforeUnmount() {
    this.stopFooterObserver()
  },
  methods: {
    observeFooterPosition() {
      this.stopFooterObserver()
      const ancestors = []
      let ancestor = this.$el.parentElement
      while (ancestor && ancestor !== document.body && ancestor !== document.documentElement) {
        ancestors.push(ancestor)
        if (/(auto|scroll|hidden|overlay)/.test(getComputedStyle(ancestor).overflowY)) break
        ancestor = ancestor.parentElement
      }
      this.footerScrollContainer =
        ancestor && ancestor !== document.body && ancestor !== document.documentElement
          ? ancestor
          : null
      this.footerResizeObserver = new ResizeObserver(this.scheduleFooterPosition)
      for (const element of [this.$el, ...ancestors]) this.footerResizeObserver.observe(element)
      // Capture nested Page/TabPage scrolls as well as standalone document scrolling.
      window.addEventListener('scroll', this.scheduleFooterPosition, {
        capture: true,
        passive: true
      })
      window.addEventListener('resize', this.scheduleFooterPosition, { passive: true })
      this.scheduleFooterPosition()
    },
    scheduleFooterPosition() {
      if (!this.footerResizeObserver || this.footerFrame != null) return
      this.footerFrame = requestAnimationFrame(() => {
        this.footerFrame = null
        this.updateFooterPosition()
      })
    },
    updateFooterPosition() {
      const card = this.$el
      const footer = card.querySelector(':scope > .settings-card__footer')
      if (!footer || !card.getClientRects().length || this.collapsed) {
        this.stickyFooter = false
        this.floatingFooter = false
        return
      }
      const cardRect = card.getBoundingClientRect()
      const container = this.footerScrollContainer
      const containerRect = container?.getBoundingClientRect()
      const containerStyle = container && getComputedStyle(container)
      const paddingTop = parseFloat(containerStyle?.paddingTop) || 0
      const paddingBottom = parseFloat(containerStyle?.paddingBottom) || 0
      const top = containerRect
        ? Math.max(0, containerRect.top + container.clientTop + paddingTop)
        : 0
      const bottom = containerRect
        ? Math.min(
            window.innerHeight,
            containerRect.top + container.clientTop + container.clientHeight - paddingBottom
          )
        : window.innerHeight
      // Short cards retain their ordinary footer, even when further down a page.
      this.stickyFooter = bottom > top && cardRect.height > bottom - top + 1
      // Sticky keeps the same footer in flow, preserving card height and focus.
      const borderBottom = parseFloat(getComputedStyle(card).borderBottomWidth) || 0
      this.floatingFooter =
        this.stickyFooter &&
        cardRect.bottom - borderBottom - footer.getBoundingClientRect().bottom > 1
    },
    stopFooterObserver() {
      window.removeEventListener('scroll', this.scheduleFooterPosition, true)
      window.removeEventListener('resize', this.scheduleFooterPosition)
      this.footerResizeObserver?.disconnect()
      this.footerResizeObserver = null
      this.footerScrollContainer = null
      cancelAnimationFrame(this.footerFrame)
      this.footerFrame = null
    },
    reset() {
      if (this.dirty && !this.pending) this.$emit('reset')
    },
    save() {
      if (this.dirty && !this.pending && this.canSubmit) this.$emit('save')
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-form-card.settings-card {
  // Clip rounded corners without creating a scroll container that traps sticky.
  overflow: clip;
  transition: border-color 600ms ease-out;
}

.settings-form-card--sticky-footer :deep(> .settings-card__footer) {
  position: sticky;
  bottom: 0;
  z-index: 20;
}

.settings-form-card--floating-footer :deep(> .settings-card__footer) {
  box-shadow: 0 -6px 18px rgb(0 0 0 / 6%);
}

.settings-form-card :deep(.el-form-item.is-required > .el-form-item__label::before) {
  margin-inline-end: 4px;
  color: var(--el-color-danger);
  content: '*';
}

.settings-form-card :deep(> .settings-card__footer) {
  background-color: var(--el-bg-color, #fff);
  transition:
    background-color 600ms ease-out,
    border-color 600ms ease-out;
}

.settings-form-card.settings-form-card--reminded {
  --settings-notice-color-delay: 600ms;

  .settings-form-card__notice {
    color: var(--el-color-danger);
  }
}

.settings-form-card.settings-form-card--warning {
  --settings-notice-color-delay: 0s;

  border-color: #f46767;
  transition-duration: 0s;

  :deep(> .settings-card__footer) {
    border-color: #f46767;
    background-color: #fff3f3;
    transition-duration: 0s;
  }

  .settings-form-card__notice {
    color: var(--el-text-color-regular);
    transition-duration: 0s;
  }
}

.settings-form-card__footer {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.settings-form-card__notice {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.6;
  white-space: nowrap;
  text-overflow: ellipsis;
  transition: color 200ms ease-out var(--settings-notice-color-delay, 0s);
}

.settings-form-card__actions {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-end;
  gap: 20px;
  min-width: 0;

  .el-button {
    flex-shrink: 0;
    margin: 0;
    border-radius: var(--list-corner-radius, 4px);
    white-space: nowrap;
  }

  .el-button.is-link {
    font-size: 13px;
    line-height: 1.5;
  }

  .el-button--primary {
    height: 30px;
    min-height: 30px;
    padding: 8px 12px;
    font-size: 12px;
    line-height: 1.3;
  }
}

@container settings-card (max-width: 350px) {
  .settings-form-card__actions {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-form-card.settings-card,
  .settings-form-card :deep(> .settings-card__footer),
  .settings-form-card__notice {
    transition: none;
  }
}
</style>
