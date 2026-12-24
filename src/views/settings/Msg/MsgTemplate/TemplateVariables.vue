<template>
  <div v-if="variables.length" class="template-variables">
    <button
      type="button"
      class="settings-dialog-link template-variables__toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ $t(expanded ? 'SettingsForm.HideVariables' : 'SettingsForm.ViewVariables') }}
      <el-icon aria-hidden="true"><ArrowUp v-if="expanded" /><ArrowDown v-else /></el-icon>
    </button>
    <div v-if="expanded" class="template-variables__list">
      <SettingsList
        :items="variables"
        row-key="name"
        :columns="columns"
        :show-search="false"
        :show-refresh="false"
      >
        <template #cell-default="{ value }">
          <pre
            v-if="value !== null && typeof value === 'object'"
            class="template-variables__example"
            >{{ formatExample(value) }}</pre
          >
          <span v-else class="settings-list__description">{{ formatExample(value) }}</span>
        </template>
        <template #cell-name="{ value: name }">
          <button
            type="button"
            class="settings-dialog-link template-variables__copy"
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
import { SettingsList } from '@/components/Settings'
import { copy } from '@/utils/common/index'

export default {
  name: 'TemplateVariables',
  components: { SettingsList },
  props: { variables: { type: Array, default: () => [] } },
  data() {
    return { expanded: false }
  },
  computed: {
    columns() {
      const structured = this.variables.some(
        (item) => item.default !== null && typeof item.default === 'object'
      )
      return [
        { key: 'label', label: this.$t('Name'), width: structured ? '20%' : undefined },
        {
          key: 'default',
          label: this.$t('Example'),
          muted: true,
          width: structured ? '60%' : undefined
        },
        { key: 'name', label: this.$t('Variable'), width: structured ? '20%' : undefined }
      ]
    }
  },
  methods: {
    formatExample(value) {
      return value !== null && typeof value === 'object'
        ? JSON.stringify(value, null, 2)
        : String(value ?? '')
    },
    formatVariable(name) {
      return '{{ ' + name + ' }}'
    },
    copyVariable(name) {
      copy(this.formatVariable(name))
    }
  }
}
</script>

<style scoped>
.template-variables {
  min-width: 0;
}
.template-variables__toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-inline-start: auto;
}
.template-variables__list {
  min-width: 0;
  margin-top: 12px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--list-corner-radius, 4px);
}
.template-variables__example {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.template-variables__list :deep(tr:has(.template-variables__example) > td) {
  vertical-align: top;
}
.template-variables__list :deep(td:has(.template-variables__copy)) {
  position: relative;
}
.template-variables__list :deep(.settings-list__viewport) {
  max-height: none;
  overflow: visible;
  scrollbar-gutter: auto;
}
.template-variables__list :deep(.settings-list__row:last-child),
.template-variables__list :deep(.settings-list__row:last-child > td) {
  border-bottom: 0;
}
.template-variables__copy::after {
  position: absolute;
  inset: 0;
  content: '';
}
</style>
