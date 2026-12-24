<template>
  <div class="settings-variable-input">
    <p v-if="description" class="settings-variable-input__notice">
      {{ description }}
    </p>
    <SettingsInput
      :value="value"
      :disabled="disabled"
      :aria-label="label"
      type="textarea"
      :autosize="autosize"
      @input="$emit('input', $event)"
    />
    <button
      v-if="variables.length"
      type="button"
      class="settings-variable-input__help"
      :aria-expanded="expanded"
      :aria-controls="variablesId"
      @click="expanded = !expanded"
    >
      {{ $t(expanded ? 'SettingsForm.HideVariables' : 'SettingsForm.ViewVariables') }}
      <SettingsExpandIcon :expanded="expanded" />
    </button>
    <div v-if="expanded" :id="variablesId" class="settings-variable-input__variables">
      <SettingsList
        :aria-label="$t('BuiltinVariable')"
        :items="variables"
        row-key="name"
        :columns="columns"
        :show-search="false"
        :show-refresh="false"
        :max-visible-rows="4"
      >
        <template #cell-name="{ value: name }">
          <button
            type="button"
            class="settings-variable-input__copy"
            v-button-tooltip="$t('ClickCopy')"
            :aria-label="`${$t('ClickCopy')}: ${formatVariable(name)}`"
            @click="copyVariable(name)"
          >
            {{ formatVariable(name) }}
          </button>
        </template>
      </SettingsList>
    </div>
  </div>
</template>

<script>
import { useId } from 'vue'
import SettingsInput from './SettingsInput.vue'
import SettingsList from './SettingsList.vue'
import SettingsExpandIcon from './SettingsExpandIcon.vue'
import { copy } from '@/utils/common/index'

export default {
  name: 'SettingsVariableInput',
  inheritAttrs: false,
  components: { SettingsInput, SettingsList, SettingsExpandIcon },
  props: {
    value: { type: String, default: '' },
    disabled: Boolean,
    label: { type: String, default: '' },
    variables: { type: Array, default: () => [] },
    description: { type: String, default: '' },
    autosize: { type: Object, default: () => ({ minRows: 2, maxRows: 5 }) }
  },
  emits: ['input'],
  setup() {
    return { variablesId: `settings-variables-${useId()}` }
  },
  data() {
    return { expanded: false }
  },
  computed: {
    columns() {
      return [
        { key: 'label', label: this.$t('Name') },
        { key: 'default', label: this.$t('Example'), muted: true },
        { key: 'name', label: this.$t('Variable') }
      ]
    }
  },
  deactivated() {
    this.expanded = false
  },
  methods: {
    formatVariable(name) {
      return '${' + name + '}'
    },
    copyVariable(name) {
      copy(this.formatVariable(name))
    }
  }
}
</script>

<style scoped>
.settings-variable-input {
  min-width: 0;
}

.settings-variable-input__notice {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.settings-variable-input__help,
.settings-variable-input__copy {
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--color-link, var(--el-color-primary));
  font-size: 12px;
  line-height: 1.6;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  cursor: pointer;
}
.settings-variable-input__help {
  display: flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
  max-width: 100%;
  margin-top: 6px;
  margin-inline-start: auto;
}

.settings-variable-input__variables {
  margin-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  border-inline: 1px solid var(--el-border-color-lighter);
}

.settings-variable-input__variables :deep(td:has(.settings-variable-input__copy)) {
  position: relative;
  cursor: pointer;
}

.settings-variable-input__copy {
  position: static;
}

.settings-variable-input__copy::after {
  /* Extend the native button's hit area to its cell, keeping keyboard activation. */
  position: absolute;
  inset: 0;
  content: '';
}
</style>
