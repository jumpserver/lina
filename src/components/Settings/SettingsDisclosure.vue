<template>
  <div class="settings-disclosure" :class="{ 'settings-disclosure--preview': preview }">
    <div class="settings-disclosure__heading">
      <button
        type="button"
        class="settings-disclosure__toggle"
        :aria-expanded="expanded"
        :aria-controls="contentId"
        @click="$emit('update:expanded', !expanded)"
      >
        <span>{{ title }}</span>
        <SettingsExpandIcon :expanded="expanded" />
      </button>
      <SettingsFieldDirtyIndicator :dirty="dirty && !expanded" />
    </div>
    <div
      v-show="expanded"
      :id="contentId"
      class="settings-disclosure__content"
      :class="{ 'settings-disclosure__content--divided': divided }"
    >
      <slot />
    </div>
  </div>
</template>

<script>
import { useId } from 'vue'
import SettingsFieldDirtyIndicator from './SettingsFieldDirtyIndicator.vue'
import SettingsExpandIcon from './SettingsExpandIcon.vue'

export default {
  name: 'SettingsDisclosure',
  components: { SettingsFieldDirtyIndicator, SettingsExpandIcon },
  props: {
    title: { type: String, required: true },
    expanded: Boolean,
    dirty: Boolean,
    preview: Boolean,
    divided: { type: Boolean, default: true }
  },
  emits: ['update:expanded'],
  setup() {
    return { contentId: `settings-disclosure-${useId()}` }
  }
}
</script>

<style scoped>
.settings-disclosure,
.settings-disclosure__content {
  display: flex;
  flex-direction: column;
  gap: var(--settings-field-gap, 20px);
  min-width: 0;
}

.settings-disclosure {
  gap: 12px;
}

.settings-disclosure__content--divided {
  padding-top: var(--settings-field-gap, 20px);
  border-top: 1px dashed var(--el-border-color-light);
}

.settings-disclosure__toggle {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 5px;
  max-width: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--settings-strong-text-color, #242528);
  background: transparent;
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  text-align: start;
  cursor: pointer;
}

@supports (color: color-mix(in srgb, black, white)) {
  .settings-disclosure__toggle {
    color: var(
      --settings-strong-text-color,
      color-mix(in srgb, var(--color-text-primary) 72%, black)
    );
  }
}

.settings-disclosure__heading {
  display: flex;
  align-items: center;
  min-width: 0;
}

.settings-disclosure__toggle > span {
  overflow-wrap: anywhere;
}

.settings-disclosure__toggle .el-icon {
  font-size: 12px;
}

.settings-disclosure__toggle :deep(.el-icon svg) {
  stroke: currentColor;
  stroke-width: 48;
  stroke-linejoin: round;
}

.settings-disclosure--preview .settings-disclosure__toggle {
  gap: 4px;
  color: var(--color-link, var(--el-color-primary));
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
}

.settings-disclosure--preview .settings-disclosure__toggle:hover > span {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.settings-disclosure--preview .settings-disclosure__toggle .el-icon {
  font-size: 11px;
}
</style>
