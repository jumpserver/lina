<template>
  <section
    class="settings-form-section"
    :class="{ 'settings-form-section--divided': divided }"
    :aria-labelledby="title ? headingId : undefined"
  >
    <header
      ref="heading"
      class="settings-form-section__intro"
      :class="{ 'settings-section-heading': title }"
    >
      <h4 v-if="title" :id="headingId">
        <SettingsSectionToggle
          class="settings-form-section__toggle"
          :expanded="expanded"
          :aria-controls="fieldsId"
          @toggle="$emit('update:expanded', !expanded)"
        >
          <span ref="titleLabel" class="settings-form-section__title">{{ title }}</span>
        </SettingsSectionToggle>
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
import { SETTINGS_FORM_SECTIONS } from './context'
import SettingsSectionToggle from './SettingsSectionToggle.vue'

// Visual sections share their owning FormCard's model, validation and submit.
export default {
  name: 'SettingsFormSection',
  components: { SettingsSectionToggle },
  inject: {
    formSections: { from: SETTINGS_FORM_SECTIONS, default: null }
  },
  mounted() {
    this.formSections?.add(this)
  },
  beforeUnmount() {
    this.formSections?.delete(this)
  },
  methods: {
    expand() {
      if (!this.expanded) this.$emit('update:expanded', true)
    },
    highlightTitle() {
      const highlight = {
        backgroundColor: 'color-mix(in srgb, var(--el-color-primary) 22%, transparent)'
      }
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const frames = reducedMotion
        ? [highlight, highlight]
        : [{}, { ...highlight, offset: 0.06 }, { ...highlight, offset: 0.24 }, {}]
      return this.$refs.titleLabel.animate(frames, { duration: 1000 })
    }
  },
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
  scroll-margin-block-start: 16px;
}

.settings-form-section--divided {
  /* Separate sections with a rule instead of a heading marker. The card body
     already supplies the gap above it. */
  padding-block-start: calc(var(--settings-section-heading-gap) + 8px);
  border-block-start: 1px solid var(--el-border-color-lighter);
}

.settings-form-section__intro {
  min-width: 0;
}

.settings-form-section:has(> .settings-section-heading) {
  gap: 12px;
}

/* Offset the toggle's top padding only at the start of the form. */
.settings-form-section:not(.settings-form-section--divided) > .settings-section-heading {
  margin-block-start: -6px;
}

.settings-form-section__intro h4 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-form-section__title {
  min-width: 0;
  padding: 3px 4px;
  margin: -3px -4px;
  border-radius: var(--list-corner-radius, 4px);
}

.settings-form-section__intro p {
  margin: 6px 0 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

/* Extend the sticky heading surface in layouts with full-width section headers. */
.settings-form-section__toggle::after {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 100%;
  width: var(--settings-panel-divider-outset, 0px);
  background: var(--settings-section-background);
  content: '';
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
