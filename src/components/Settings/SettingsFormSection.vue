<template>
  <section
    class="settings-form-section"
    :class="{ 'settings-form-section--divided': divided }"
    :aria-labelledby="title ? headingId : undefined"
  >
    <header class="settings-form-section__intro">
      <h4 v-if="title" :id="headingId">
        <button
          type="button"
          class="settings-form-section__toggle"
          :aria-expanded="expanded"
          :aria-controls="fieldsId"
          @click="$emit('update:expanded', !expanded)"
        >
          <span>{{ title }}</span>
          <el-icon aria-hidden="true"><ArrowDown v-if="expanded" /><ArrowRight v-else /></el-icon>
        </button>
      </h4>
      <p v-if="description">{{ description }}</p>
    </header>
    <div v-show="expanded" :id="fieldsId" class="settings-form-section__fields">
      <slot />
    </div>
  </section>
</template>

<script>
import { useId } from 'vue'

// Visual sections share their owning FormCard's model, validation and submit.
export default {
  name: 'SettingsFormSection',
  props: {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    divided: Boolean,
    expanded: { type: Boolean, default: true }
  },
  emits: ['update:expanded'],
  setup() {
    const id = useId()
    return {
      headingId: `settings-form-section-${id}`,
      fieldsId: `settings-form-section-fields-${id}`
    }
  }
}
</script>

<style scoped>
.settings-form-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.settings-form-section--divided {
  /* The card body already supplies the gap between its children. */
  padding-block-start: calc(var(--settings-section-heading-gap) - var(--settings-field-gap));
}

.settings-form-section__intro {
  min-width: 0;
}

.settings-form-section__intro::after {
  display: block;
  margin-block-start: 8px;
  margin-inline-end: calc(0px - var(--settings-panel-divider-outset, 0px));
  border-block-end: 1px dashed var(--el-border-color-light);
  content: '';
}

.settings-form-section__intro h4 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-form-section__intro p {
  margin: 6px 0 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-form-section__toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 4px;
  margin: -4px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.settings-form-section__toggle:hover {
  background: var(--settings-control-background, var(--el-fill-color-light));
}

.settings-form-section__toggle:active {
  background: var(--settings-control-hover-background, var(--el-fill-color));
}

.settings-form-section__toggle .el-icon {
  flex: 0 0 auto;
  font-size: 12px;
}

@media (hover: hover) {
  .settings-form-section__toggle[aria-expanded='true']:not(:hover):not(:focus-visible) .el-icon {
    opacity: 0;
  }
}

.settings-form-section__fields {
  display: flex;
  flex-direction: column;
  gap: var(--settings-field-gap, 20px);
  min-width: 0;
  margin-inline-start: var(--settings-section-field-indent, 150px);
}

@container settings-card (max-width: 740px) {
  .settings-form-section {
    gap: 12px;
  }
}
</style>
