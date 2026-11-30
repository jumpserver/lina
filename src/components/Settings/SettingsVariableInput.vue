<template>
  <div class="settings-variable-input">
    <el-alert
      v-if="description"
      class="settings-variable-input__notice"
      :closable="false"
      type="info"
    >
      {{ description }}
    </el-alert>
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
      <el-icon :class="{ 'is-expanded': expanded }" aria-hidden="true"><ArrowDown /></el-icon>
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
            :title="$t('ClickCopy')"
            :aria-label="`${$t('ClickCopy')}: ${name}`"
            @click="copyVariable(name)"
          >
            {{ name }}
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
import { copy } from '@/utils/common/index'

export default {
  name: 'SettingsVariableInput',
  inheritAttrs: false,
  components: { SettingsInput, SettingsList },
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
    copyVariable(name) {
      copy('${' + name + '}')
    }
  }
}
</script>

<style scoped>
.settings-variable-input {
  min-width: 0;
}

.settings-variable-input__notice {
  margin-bottom: 16px;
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
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
}

.settings-variable-input__help .is-expanded {
  transform: rotate(180deg);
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
