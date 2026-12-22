<template>
  <div class="site-url-field">
    <SettingsInput
      v-bind="$attrs"
      :value="value"
      :disabled="disabled"
      @input="$emit('input', $event)"
    />
    <el-button
      v-if="!matchesCurrentSite"
      link
      class="settings-field-action"
      size="small"
      :disabled="disabled"
      @click="$emit('input', currentSite)"
    >
      <i class="fa-solid fa-globe settings-field-action__icon" aria-hidden="true" />
      <span class="settings-field-action__label">{{ $t('UseCurrentSite') }}</span>
    </el-button>
  </div>
</template>

<script>
import { SettingsInput } from '@/components/Settings'

export default {
  name: 'SiteUrlInput',
  components: { SettingsInput },
  inheritAttrs: false,
  props: {
    value: { type: String, default: '' },
    disabled: Boolean
  },
  emits: ['input'],
  data() {
    return { currentSite: window.location.origin }
  },
  computed: {
    matchesCurrentSite() {
      try {
        return new URL(this.value).href === this.currentSite + '/'
      } catch {
        return false
      }
    }
  }
}
</script>

<style scoped>
/*
 * The input keeps the same width as the other settings inputs so their right
 * edges line up; its action follows it and wraps below on narrow cards.
 */
.site-url-field {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  width: 100%;
  min-width: 0;
}

.site-url-field > .settings-input {
  flex: 0 1 var(--settings-control-width, 230px);
  min-width: 0;
}

.site-url-field > .el-button {
  flex: none;
  margin: 0;
}
</style>
