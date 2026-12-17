<template>
  <div
    class="settings-form-panel"
    :class="{
      'settings-form-panel--bordered': bordered,
      'settings-form-panel--plain': !surface,
      'settings-form-panel--constrained': constrainSurface,
      'settings-form-panel--inset-content': insetContent,
      'settings-form-panel--start': alignment === 'start'
    }"
    :style="panelStyle"
  >
    <div class="settings-form-panel__viewport">
      <div class="settings-form-panel__content">
        <slot />
      </div>
    </div>
  </div>
</template>

<script>
import { SETTINGS_FORM_PANEL } from './context'

const cssWidth = (value) => (typeof value === 'number' ? `${value}px` : value)

// Layout only. Keep SettingsForm in the caller's slot so refs, permissions,
// field configuration and the existing card save boundary remain unchanged.
export default {
  name: 'SettingsFormPanel',
  provide() {
    return { [SETTINGS_FORM_PANEL]: true }
  },
  props: {
    bordered: Boolean,
    surface: { type: Boolean, default: true },
    constrainSurface: Boolean,
    insetContent: Boolean,
    alignment: {
      type: String,
      default: 'center',
      validator: (value) => ['start', 'center'].includes(value)
    },
    maxWidth: { type: [Number, String], default: 1000 },
    controlWidth: { type: [Number, String], default: 580 }
  },
  computed: {
    panelStyle() {
      return {
        '--settings-form-panel-max-width': cssWidth(this.maxWidth),
        '--settings-control-width': cssWidth(this.controlWidth)
      }
    }
  }
}
</script>

<style scoped>
.settings-form-panel {
  --settings-form-panel-width: var(--settings-form-panel-max-width);
  --settings-panel-padding-block: 30px;
  --settings-panel-padding-top: var(--settings-panel-padding-block);
  box-sizing: border-box;
  /* Follow the available tab or grid width as the sidebar folds. */
  width: 100%;
  min-width: 0;
  padding: var(--settings-panel-padding-top) 20px var(--settings-panel-padding-block);
  border-radius: var(--page-alert-border-radius, 4px);
  background: var(--panel-background-color, var(--el-bg-color, #fff));
}

/* A standard form only needs its control, an inline action and the card
   padding. Size the column to that so the spare width is split evenly on
   both sides instead of collecting on the right. */
.settings-form-panel:has(.settings-data-form--standard) {
  --settings-form-panel-width: min(
    var(--settings-form-panel-max-width),
    calc(var(--settings-control-width) + 180px)
  );
}

.settings-form-panel--plain {
  --settings-panel-padding-block: 0px;
  padding-inline: 0;
  border-radius: 0;
  background: transparent;
}

.settings-form-panel--constrained {
  width: min(100%, var(--settings-form-panel-width));
  margin-inline: auto;
}

.settings-form-panel--constrained.settings-form-panel--start {
  margin-inline: 0 auto;
}

/* Hide the outline before the sidebar folds at 992px. Keep it hidden when
   the collapsed sidebar gives the form more space. */
@media (min-width: 1024px) {
  .settings-form-panel__viewport {
    container: settings-panel / inline-size;
  }
}

.settings-form-panel__content {
  width: min(100%, var(--settings-form-panel-width));
  min-width: 0;
  margin-inline: auto;
}

@container settings-panel (width > calc(660px + 240px)) {
  .settings-form-panel__content:has(.settings-form-outline:not([hidden])) {
    --settings-outline-display: block;
    width: 100%;
  }

  .settings-form-panel__content
    :deep(.settings-data-form--standard:has(> .settings-form-outline:not([hidden]))) {
    display: grid;
    /* Keep the outline next to the form and center the pair. */
    grid-template-columns:
      minmax(0, 1fr) minmax(0, var(--settings-form-panel-width)) 240px
      minmax(0, 1fr);
    align-items: start;
  }

  .settings-form-panel__content :deep(.settings-data-form--standard > .data-form-container),
  .settings-form-panel__content :deep(.settings-data-form--standard > .settings-save-bar-anchor),
  .settings-form-panel__content :deep(.settings-data-form--standard > .settings-save-bar) {
    grid-column: 2;
  }

  .settings-form-panel__content :deep(.settings-form-outline) {
    grid-column: 3;
  }
}

.settings-form-panel--constrained .settings-form-panel__content {
  width: 100%;
}

.settings-form-panel--start .settings-form-panel__content {
  margin-inline: 0 auto;
}

.settings-form-panel--inset-content .settings-form-panel__content {
  box-sizing: border-box;
  padding: 22px 26px 25px;
}

.settings-form-panel :deep(.settings-form-card) {
  border-radius: var(--page-alert-border-radius, 4px);
  border-color: transparent;
}

.settings-form-panel--bordered :deep(.settings-form-card) {
  border-color: var(--el-border-color-light);
}

.settings-form-panel :deep(.settings-data-form--standard .settings-card) {
  border-radius: var(--page-alert-border-radius, 4px);
  border-color: transparent;
}

.settings-form-panel :deep(.settings-data-form--standard .settings-card__heading h3) {
  font-size: 18px;
}

/* A leading form section already supplies 20px of the top inset. */
.settings-form-panel:not(
    .settings-form-panel--plain,
    .settings-form-panel--bordered,
    .settings-form-panel--inset-content
  ):has(
    .settings-form-card--sectioned
      > .settings-card__body:first-child
      > .settings-form-section:first-child
  ) {
  --settings-panel-padding-top: 10px;
}

/* Clip extended section rules at the panel padding, independently of the
   constrained form and its sticky footer. */
.settings-form-panel:not(.settings-form-panel--plain, .settings-form-panel--bordered)
  > .settings-form-panel__viewport {
  overflow-x: clip;
}

.settings-form-panel:not(.settings-form-panel--plain, .settings-form-panel--bordered)
  :deep(.settings-form-card) {
  --settings-panel-divider-outset: 100vw;
  overflow-x: visible;
}

.settings-form-panel :deep(.settings-form-card .settings-card__heading h3) {
  font-size: 18px;
}

.settings-form-panel:not(.settings-form-panel--start) :deep(.settings-form-card) {
  --settings-panel-divider-outset: 0px;
}

@media (max-width: 600px) {
  .settings-form-panel:not(.settings-form-panel--plain) {
    --settings-panel-padding-block: 22px;
    padding-inline: 12px;
  }

  .settings-form-panel--inset-content .settings-form-panel__content {
    padding: 20px;
  }
}

@media (max-width: 400px) {
  .settings-form-panel--inset-content .settings-form-panel__content {
    padding-inline: 16px;
  }
}
</style>
