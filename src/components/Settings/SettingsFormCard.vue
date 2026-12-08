<template>
  <SettingsCard
    v-bind="$attrs"
    class="settings-form-card"
    :class="{
      'settings-form-card--warning': warning,
      'settings-form-card--sectioned': sectioned,
      'settings-form-card--inline-labels': inlineLabels,
      'settings-card--inline-labels': inlineLabels,
      'settings-form-card--sticky-footer': (dirty || incomplete) && stickyFooter
    }"
    :title="title"
    :description="description"
    :description-summary="descriptionSummary"
    :header-extra="headerExtra"
    :compact="compact"
    :hidden="hidden"
    :collapsed="collapsed"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <slot />
    <template #footer>
      <div class="settings-form-card__footer">
        <div
          class="settings-form-card__actions settings-form-actions"
          :class="{ 'settings-form-card__actions--extended': $slots.actions }"
        >
          <el-button
            type="primary"
            size="small"
            :disabled="!dirty || !canSubmit || pending"
            :loading="pending"
            @click="save"
            >{{ $t('Submit') }}</el-button
          >
          <el-button
            class="settings-reset-action"
            size="small"
            :disabled="!dirty || !canSubmit || pending"
            @click="reset"
            >{{ $t('SettingsForm.Reset') }}</el-button
          >
          <el-button
            v-if="showRestoreDefaults"
            class="settings-reset-action"
            size="small"
            :disabled="!canSubmit || pending"
            @click="$emit('restoreDefaults')"
            >{{ $t('RestoreDefault') }}</el-button
          >
          <slot name="actions" />
        </div>
        <span v-if="incomplete" class="settings-form-card__notice" role="status">
          {{ $t('SettingsForm.CardIncomplete') }}
        </span>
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
    sectioned: Boolean,
    inlineLabels: Boolean,
    showRestoreDefaults: Boolean,
    canSubmit: { type: Boolean, default: true }
  },
  emits: ['reset', 'save', 'restoreDefaults'],
  data() {
    return { stickyFooter: false }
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
      if (!card.getClientRects().length || this.collapsed) {
        this.stickyFooter = false
        return
      }
      const cardRect = card.getBoundingClientRect()
      const cardStyle = getComputedStyle(card)
      const footerBottom = cardRect.bottom - (parseFloat(cardStyle.borderBottomWidth) || 0)
      const bottomGap = parseFloat(cardStyle.getPropertyValue('--settings-footer-bottom-gap')) || 0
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
      const scrollElement = container || document.scrollingElement
      const atScrollEnd =
        scrollElement &&
        scrollElement.scrollHeight - scrollElement.clientHeight - scrollElement.scrollTop <= 1
      // The card's bottom stays in normal flow even while sticky lifts its footer.
      // Restore the ordinary footer when its natural position reaches the viewport.
      this.stickyFooter =
        !atScrollEnd &&
        bottom > top &&
        cardRect.top < bottom &&
        footerBottom > bottom - bottomGap + 1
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
      if (this.dirty && !this.pending && this.canSubmit) this.$emit('reset')
    },
    save() {
      if (this.dirty && !this.pending && this.canSubmit) this.$emit('save')
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-form-card.settings-card {
  --settings-section-heading-gap: 20px;
  --settings-field-gap: 20px;
  --settings-footer-bottom-gap: 12px;
  overflow: clip;
  transition: border-color 600ms ease-out;
}

.settings-form-card.settings-card--compact {
  --settings-field-gap: 16px;
}

.settings-form-card :deep(> .settings-card__body) {
  padding-block: 18px;
}

.settings-form-card--sectioned :deep(> .settings-card__body:first-child) {
  /* Include the card's 1px top border in the first heading's inset. */
  padding-block-start: calc(var(--settings-section-heading-gap) - 1px);
}

.settings-form-card :deep(.el-form-item.is-required > .el-form-item__label::before) {
  margin-inline-end: 4px;
  color: var(--el-color-danger);
  content: '*';
}

.settings-form-card :deep(> .settings-card__footer) {
  --settings-footer-content-inset: 26px;
  --settings-footer-field-offset: 0px;
  --settings-footer-frame-padding: 12px;
  position: relative;
  box-sizing: border-box;
  width: calc(
    100% - 2 * var(--settings-footer-content-inset) - var(--settings-footer-field-offset) +
      var(--settings-footer-frame-padding)
  );
  padding-top: 0;
  padding-bottom: 12px;
  padding-inline: var(--settings-footer-frame-padding);
  // Keep the first button aligned with the field label; the floating frame
  // extends into the left gutter to retain its own inner breathing room.
  margin-inline-start: calc(
    var(--settings-footer-content-inset) +
      var(--settings-footer-field-offset) - var(--settings-footer-frame-padding)
  );
  border: 0;
  border-radius: 8px;
  background-color: var(--panel-background-color, var(--el-bg-color, #fff));
  transition: background-color 600ms ease-out;
}

// Warning feedback shares the action area's stable bounds but fades separately
// from the floating frame when the footer returns to normal flow.
.settings-form-card :deep(> .settings-card__footer::after) {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: inherit;
  pointer-events: none;
  content: '';
  transition: border-color 600ms ease-out;
}

.settings-form-card--sectioned :deep(> .settings-card__footer) {
  --settings-footer-field-offset: var(--settings-section-field-indent, 150px);
}

.settings-form-card--inline-labels {
  --settings-form-label-width: 160px;
  --settings-form-label-gap: 22px;

  :deep(.settings-form-section__fields) {
    margin-inline-start: 0;
  }

  :deep(> .settings-card__footer) {
    --settings-footer-field-offset: calc(
      var(--settings-form-label-width) + var(--settings-form-label-gap)
    );
  }

  &[data-field-layout='stacked'] :deep(> .settings-card__footer) {
    --settings-footer-field-offset: 0px;
  }
}

.settings-form-card.settings-card--top-labels {
  :deep(.settings-form-section__fields) {
    margin-inline-start: max(0px, calc((100% - 560px) / 2));
  }

  :deep(> .settings-card__footer) {
    --settings-footer-field-offset: max(
      0px,
      calc((100% - 2 * var(--settings-footer-content-inset) - 560px) / 2)
    );
  }
}

.settings-form-card--sticky-footer :deep(> .settings-card__footer) {
  position: sticky;
  bottom: var(--settings-footer-bottom-gap);
  z-index: 20;
  box-shadow:
    inset 0 0 0 1px var(--el-border-color-light),
    0 2px 8px rgb(0 0 0 / 5%);
}

.settings-form-card.settings-form-card--warning {
  :deep(> .settings-card__footer) {
    background-color: #fff3f3;
    transition-duration: 0s;
  }

  :deep(> .settings-card__footer::after) {
    border-color: #f46767;
    transition-duration: 0s;
  }
}

.settings-form-card__footer {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-start;
  gap: 16px;
  min-width: 0;
  padding-top: 12px;
}

.settings-form-card__notice {
  min-width: 0;
  color: var(--el-color-danger);
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.settings-form-card__actions {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-start;
  gap: 20px;
  min-width: 0;
}

.settings-form-card__actions--extended {
  flex: 0 1 auto;
  flex-wrap: wrap;
  row-gap: 8px;
}

@container settings-card (max-width: 740px) {
  .settings-form-card--sectioned :deep(> .settings-card__body),
  .settings-form-card--sectioned :deep(> .settings-card__footer) {
    --settings-section-field-indent: 24px;
  }
}

@container settings-card (max-width: 560px) {
  .settings-form-card--sectioned :deep(> .settings-card__body),
  .settings-form-card--sectioned :deep(> .settings-card__footer) {
    --settings-section-field-indent: 0px;
  }

  .settings-form-card :deep(> .settings-card__footer) {
    --settings-footer-content-inset: 20px;
  }
}

@container settings-card (max-width: 350px) {
  .settings-form-card :deep(> .settings-card__footer) {
    --settings-footer-content-inset: 16px;
  }

  .settings-form-card__actions {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-form-card.settings-card,
  .settings-form-card :deep(> .settings-card__footer),
  .settings-form-card :deep(> .settings-card__footer::after) {
    transition: none;
  }
}
</style>
