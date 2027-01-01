<template>
  <I18nT :keypath="messageKey" :plural="hasCount ? count : 2" tag="span" scope="global">
    <template #count>
      <button
        v-if="hasCount"
        type="button"
        class="settings-count-link"
        :disabled="disabled"
        :aria-label="`${actionLabel}: ${count}`"
        @click="$emit('open')"
      >
        {{ count }}
      </button>
      <span v-else class="settings-count-placeholder">{{ count }}</span>
    </template>
  </I18nT>
</template>

<script>
import { Translation } from 'vue-i18n'

export default {
  name: 'SettingsCountLink',
  components: { I18nT: Translation },
  props: {
    messageKey: { type: String, required: true },
    count: { type: [Number, String], required: true },
    actionLabel: { type: String, required: true },
    disabled: Boolean
  },
  emits: ['open'],
  computed: {
    hasCount() {
      return typeof this.count === 'number' && Number.isInteger(this.count) && this.count >= 0
    }
  }
}
</script>

<style scoped>
.settings-count-link,
.settings-count-placeholder {
  display: inline-block;
  box-sizing: border-box;
  min-width: 3ch;
  padding: 0 1ch;
  text-align: center;
}

.settings-count-link {
  border: 0;
  border-radius: 2px;
  background: none;
  color: var(--color-link, #1c84c5);
  font: inherit;
  line-height: inherit;
  vertical-align: baseline;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.settings-count-link:focus-visible {
  outline: 2px solid var(--color-link, #1c84c5);
  outline-offset: 2px;
}

.settings-count-link:disabled {
  color: inherit;
  text-decoration: none;
  cursor: not-allowed;
}
</style>
