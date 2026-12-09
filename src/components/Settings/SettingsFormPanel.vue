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
    maxWidth: { type: [Number, String], default: 920 },
    controlWidth: { type: [Number, String], default: 500 }
  },
  computed: {
    panelStyle() {
      return {
        '--settings-form-panel-width': cssWidth(this.maxWidth),
        '--settings-control-width': cssWidth(this.controlWidth)
      }
    }
  }
}
</script>

<style scoped>
.settings-form-panel {
  box-sizing: border-box;
  /* Follow the available tab or grid width as the sidebar folds. Only the fields are capped. */
  width: 100%;
  min-width: 0;
  padding: 20px;
  border-radius: var(--page-alert-border-radius, 4px);
  background: var(--panel-background-color, var(--el-bg-color, #fff));
}

.settings-form-panel--plain {
  padding: 0;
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

.settings-form-panel__content {
  width: min(100%, var(--settings-form-panel-width));
  min-width: 0;
  margin-inline: auto;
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

/* A leading form section supplies its own top inset inside the white panel. */
.settings-form-panel:not(.settings-form-panel--bordered, .settings-form-panel--inset-content):has(
    .settings-form-card--sectioned
      > .settings-card__body:first-child
      > .settings-form-section:first-child
  ) {
  padding-block-start: 0;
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
    padding: 12px;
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
