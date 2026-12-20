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
/* The input and its action share the settings column instead of overhanging it. */
.site-url-field {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: var(--settings-control-width);
  min-width: 0;
}

.site-url-field > .settings-input {
  flex: 1 1 240px;
  min-width: 0;
}

.site-url-field > .el-button {
  flex: none;
  margin: 0;
}
</style>
