<template>
  <el-alert
    v-if="layout && !options.length"
    type="warning"
    :closable="false"
    :title="$t('OpsPlaybookEntry.NoEntries')"
    :description="
      $t(layout.kind === 'script' ? 'OpsJobConsole.ScriptEntries' : 'OpsPlaybookEntry.EntriesHelp')
    "
    show-icon
  />
  <span v-else-if="options.length === 1 && options[0].name === iValue">{{ options[0].label }}</span>
  <el-select
    v-else
    :model-value="iValue"
    :loading="loading"
    :disabled="disabled || !playbook"
    :placeholder="iPlaceholder"
    class="playbook-entry-select"
    @update:model-value="onInput"
  >
    <el-option v-for="item in options" :key="item.name" :label="item.label" :value="item.value">
      <span>{{ item.label }}</span>
      <span v-if="item.plays" class="playbook-entry-select__plays">
        {{ $t('OpsPlaybookEntry.Plays', { count: item.plays }) }}
      </span>
    </el-option>
  </el-select>
</template>

<script>
import { entryOptions, pickEntry, playbookLayoutUrl } from '@/utils/jms/playbookEntry'

// Both script and Playbook jobs load entries from the selected project revision.
export default {
  name: 'PlaybookEntrySelect',
  props: {
    modelValue: { type: String, default: undefined },
    value: { type: String, default: undefined },
    // Id of the job's playbook; the entries load whenever it changes.
    playbook: { type: String, default: '' },
    revision: { type: [Number, String], default: null },
    disabled: { type: Boolean, default: false },
    // Declared so the form's generic placeholder doesn't replace ours.
    placeholder: { type: String, default: '' }
  },
  emits: ['resolved', 'input', 'update:modelValue', 'update:model-value'],
  data() {
    return { layout: null, loading: false, request: 0 }
  },
  computed: {
    layoutUrl() {
      return this.playbook ? playbookLayoutUrl(this.playbook, this.revision) : ''
    },
    rawValue() {
      const raw = this.modelValue !== undefined ? this.modelValue : this.value
      return raw || ''
    },
    // The job holds the default entry as ''; the select shows it by its file name.
    iValue() {
      return this.rawValue || this.layout?.default || ''
    },
    options() {
      return entryOptions(this.layout, this.$t('OpsPlaybookEntry.Default'))
    },
    iPlaceholder() {
      return this.playbook
        ? this.$t('OpsPlaybookEntry.Placeholder')
        : this.$t('OpsPlaybookEntry.ChoosePlaybook')
    }
  },
  watch: {
    layoutUrl: { immediate: true, handler: 'load' }
  },
  beforeUnmount() {
    this.request++
  },
  methods: {
    async load(url) {
      const request = ++this.request
      this.layout = null
      this.loading = Boolean(url)
      if (!url) return
      try {
        const layout = await this.$axios.get(url)
        if (request !== this.request || url !== this.layoutUrl) return
        this.layout = layout
        const picked = pickEntry(layout, this.rawValue)
        if (picked !== this.rawValue) this.emitValue(picked)
        else this.resolve(picked)
      } finally {
        if (request === this.request) this.loading = false
      }
    },
    onInput(value) {
      this.emitValue(value && value === this.layout?.default ? '' : value)
    },
    resolve(value) {
      const entry = this.layout?.entries.find(
        (item) => item.name === (value || this.layout.default)
      )
      this.$emit('resolved', { kind: this.layout?.kind, module: entry?.module })
    },
    emitValue(value) {
      this.resolve(value)
      this.$emit('update:modelValue', value)
      this.$emit('update:model-value', value)
      this.$emit('input', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.playbook-entry-select {
  width: 100%;
}

.playbook-entry-select__plays {
  float: right;
  margin-left: 16px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
