<template>
  <div class="settings-field-help">
    <template v-if="canCollapse">
      <div class="settings-field-help__summary">
        <span>{{ collapsedSummary }}</span>
        <button
          type="button"
          class="settings-field-help__toggle"
          :aria-expanded="expanded"
          :aria-controls="contentId"
          @click.stop="expanded = !expanded"
        >
          <span class="settings-field-help__toggle-label">
            <span :aria-hidden="expanded">{{ $t('SettingsForm.More') }}</span>
            <span :aria-hidden="!expanded">{{ $t('SettingsForm.Less') }}</span>
          </span>
          <SettingsExpandIcon :expanded="expanded" />
        </button>
      </div>
      <div
        v-show="expanded"
        :id="contentId"
        v-sanitize="text"
        class="settings-field-help__details"
      />
    </template>
    <div v-else v-sanitize="text" class="settings-field-help__content" />
  </div>
</template>

<script>
import { useId } from 'vue'
import DOMPurify from 'dompurify'
import { fieldHelpWeight, summarizeFieldHelp } from './fieldHelp'
import SettingsExpandIcon from './SettingsExpandIcon.vue'

export default {
  name: 'SettingsFieldHelp',
  components: { SettingsExpandIcon },
  props: {
    text: { type: String, default: '' },
    summary: { type: String, default: '' },
    collapsible: { type: Boolean, default: true }
  },
  setup() {
    return { contentId: `settings-field-help-${useId()}` }
  },
  data() {
    return { expanded: false }
  },
  computed: {
    parsedContent() {
      const fragment = DOMPurify.sanitize(this.text, {
        RETURN_DOM_FRAGMENT: true,
        FORBID_TAGS: ['script', 'style']
      })
      const interactive = !!fragment.querySelector(
        'a, button, input, select, textarea, [tabindex], [contenteditable], summary, audio[controls], video[controls]'
      )
      // Preserve structural sentence boundaries without shortening HTML itself.
      for (const node of fragment.querySelectorAll('br, p, div, li, tr, h1, h2, h3, h4, h5, h6')) {
        node.after(fragment.ownerDocument.createTextNode('\n'))
      }
      return {
        interactive,
        text: (fragment.textContent || '')
          .replace(/[^\S\r\n]+/g, ' ')
          .replace(/\n\s*\n/g, '\n')
          .trim()
      }
    },
    plainText() {
      return this.parsedContent.text
    },
    hasInteractiveContent() {
      return this.parsedContent.interactive
    },
    collapsedSummary() {
      return this.summary.trim() || summarizeFieldHelp(this.plainText)
    },
    canCollapse() {
      return (
        this.collapsible &&
        !!this.plainText &&
        (!this.hasInteractiveContent || !!this.summary.trim()) &&
        this.collapsedSummary !== this.plainText &&
        (!!this.summary.trim() || fieldHelpWeight(this.plainText) > 220)
      )
    }
  },
  watch: {
    text() {
      this.expanded = false
    },
    summary() {
      this.expanded = false
    },
    collapsible() {
      this.expanded = false
    }
  }
}
</script>

<style scoped>
.settings-field-help {
  min-width: 0;
  color: inherit;
  font: inherit;
  white-space: normal;
  overflow-wrap: anywhere;
}

.settings-field-help__content {
  display: inline;
}

.settings-field-help__details {
  display: flow-root;
  padding-top: 6px;
}

.settings-field-help__toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  vertical-align: baseline;
  padding: 0;
  margin-inline-start: 6px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  color: inherit;
  background: transparent;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}

.settings-field-help__toggle-label {
  display: inline-grid;
}

.settings-field-help__toggle-label > span {
  grid-area: 1 / 1;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
}

.settings-field-help__toggle-label > [aria-hidden='true'] {
  visibility: hidden;
}

.settings-field-help__toggle .el-icon {
  font-size: 11px;
}
</style>
