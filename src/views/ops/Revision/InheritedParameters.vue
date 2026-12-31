<template>
  <div v-loading="loading" class="job-inputs">
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <span v-else-if="!rows.length && !loading" class="muted">{{
      $t('OpsRevision.NoInheritedParameters')
    }}</span>
    <el-table v-if="rows.length" :data="rows" row-key="name" size="small">
      <el-table-column :label="$t('OpsJobParameters.ParameterName')" min-width="145">
        <template #default="{ row }">
          <div :title="row.item.tips || row.item.name">
            <span v-if="row.item.required" class="required">*</span>
            {{ row.name }}
            <el-tag
              v-if="row.overridden"
              :title="$t('OpsRevision.OverriddenHelp')"
              size="small"
              type="info"
              >{{ $t('OpsRevision.Overridden') }}</el-tag
            >
          </div>
          <div class="muted">{{ typeLabel(row) }}</div>
        </template>
      </el-table-column>
      <el-table-column :label="$t('Source')" width="142">
        <template #default="{ row }">
          <span v-if="row.source === 'credential'">{{ $t('OpsCredential.Title') }}</span>
          <el-select v-else :model-value="row.source" @change="changeSource(row, $event)">
            <el-option value="auto" :label="$t('OpsJobParameters.Auto')" />
            <el-option value="variable" :label="$t('Variable')" />
            <el-option
              v-if="row.type !== 'secret'"
              value="value"
              :label="$t('OpsJobParameters.Manual')"
            />
            <el-option
              v-if="row.hasDefault || row.source === 'default'"
              value="default"
              :label="$t('DefaultValue')"
            />
            <el-option
              value="runtime"
              :disabled="periodic"
              :label="$t('OpsJobParameters.Runtime')"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column :label="$t('OpsJobParameters.Configuration')" min-width="190">
        <template #default="{ row }">
          <el-select
            v-if="row.source === 'credential'"
            :model-value="row.rule.id"
            filterable
            clearable
            :placeholder="$t('OpsCredential.Title')"
            @change="update(row, $event ? { source: 'credential', id: $event } : null)"
          >
            <el-option
              v-for="item in choices(row)"
              :key="item.id"
              :value="item.id"
              :label="item.name"
            />
          </el-select>
          <el-select
            v-else-if="row.source === 'variable'"
            :model-value="row.rule.name"
            filterable
            @change="update(row, { source: 'variable', name: $event })"
          >
            <el-option
              v-for="(provider, key) in providers"
              :key="key"
              :value="key"
              :label="key + ' · ' + provider"
            />
          </el-select>
          <template v-else-if="row.source === 'value' && row.type !== 'secret'">
            <el-switch
              v-if="row.type === 'bool'"
              :model-value="row.rule.value"
              @update:model-value="setValue(row, $event)"
            />
            <el-input-number
              v-else-if="row.type === 'number'"
              :model-value="row.rule.value"
              :controls="false"
              @update:model-value="setValue(row, $event)"
            />
            <el-select
              v-else-if="['select', 'multi_select'].includes(row.type)"
              :multiple="row.type === 'multi_select'"
              :model-value="row.rule.value"
              @change="setValue(row, $event)"
            >
              <el-option v-for="option in options(row)" :key="option.value" v-bind="option" />
            </el-select>
            <el-input
              v-else
              :model-value="row.rule.value"
              :type="row.type === 'textarea' ? 'textarea' : 'text'"
              @update:model-value="setValue(row, $event)"
            />
          </template>
          <span v-else-if="row.effective === 'variable'">{{ row.provider }} · {{ row.name }}</span>
          <span v-else-if="row.effective === 'default'"
            >{{ $t('DefaultValue') }} · {{ defaultLabel(row.item) }}</span
          >
          <span v-else-if="!row.missing" class="muted">{{
            periodic ? '—' : $t('OpsJobParameters.Runtime')
          }}</span>
          <div v-if="row.missing || unavailable(row)" class="required">
            {{ $t('OpsJobParameters.Missing') }}
          </div>
        </template>
      </el-table-column>
    </el-table>
    <div v-if="rows.some((row) => row.source === 'credential')" class="muted">
      {{ $t('OpsJobParameters.BindHelp') }}
    </div>
    <div v-if="rows.some((row) => row.rules.usage === 'environment')" class="muted">
      {{ $t('OpsJobParameters.TargetHelp') }}
    </div>
  </div>
</template>
<script>
import { inject } from 'vue'
import { FORM_RENDERER_KEY } from '@/components/Form/DataForm/components/el-form-renderer/context'
import { displayDefault, jobInputRows, parseOptions, unprefixed } from '@/utils/jms/jobParameters'
import { bindingIds } from '@/utils/jms/credentials'
import { resourceUrl, revisionUrl } from '@/utils/jms/resourceRevisions'

export default {
  name: 'InheritedParameters',
  setup() {
    return { renderer: inject(FORM_RENDERER_KEY, null) }
  },
  props: {
    kind: { type: String, default: '' },
    resource: { type: String, default: '' },
    version: { type: [Number, String], default: null },
    overrides: { type: Array, default: () => [] },
    providedBy: { type: Object, default: () => ({}) },
    inventoryNames: { type: Array, default: () => [] },
    inventoryCredentials: { type: Array, default: () => [] },
    credentials: { type: Array, default: () => [] },
    modelValue: { type: Object, default: () => ({}) }
  },
  emits: ['update:modelValue', 'change'],
  data() {
    return { definitions: [], loading: false, error: '', ready: false, request: 0 }
  },
  computed: {
    form() {
      return this.ready ? this.renderer?.getFormValue?.() || {} : {}
    },
    periodic() {
      return !!this.form.is_periodic
    },
    providers() {
      const names = this.form.inventory
        ? this.inventoryNames
        : Object.keys(this.form.targets?.vars || {})
      return {
        ...this.providedBy,
        ...Object.fromEntries(names.map((key) => [unprefixed(key), this.$t('OpsInventory.Title')]))
      }
    },
    rows() {
      return jobInputRows(
        this.definitions,
        this.overrides,
        this.modelValue,
        this.providers,
        this.periodic
      )
    },
    source() {
      return [this.kind, this.resource, this.version].join(':')
    }
  },
  watch: {
    source: { immediate: true, handler: 'load' },
    rows(rows) {
      if (this.loading || this.error || !this.ready) return
      const names = new Set(rows.map((row) => row.name))
      const entries = Object.entries(this.modelValue || {})
      if (entries.some(([name]) => !names.has(name))) {
        this.emitValue(Object.fromEntries(entries.filter(([name]) => names.has(name))))
      }
    }
  },
  mounted() {
    this.$nextTick(() => {
      this.ready = true
    })
  },
  methods: {
    async load() {
      const request = ++this.request
      const { kind, resource, version } = this
      this.definitions = []
      this.error = ''
      this.loading = !!(kind && resource)
      if (!this.loading) return
      try {
        const object = version ? null : await this.$axios.get(resourceUrl(kind, resource))
        const selected = version || object?.latest_revision?.version
        const definitions = selected
          ? (await this.$axios.get(revisionUrl(kind, resource, selected))).content?.parameters
          : object?.variable
        if (request === this.request) this.definitions = definitions || []
      } catch (error) {
        if (request === this.request) {
          this.error = error.message || this.$t('OpsCredential.CannotList')
        }
      } finally {
        if (request === this.request) this.loading = false
      }
    },
    choices(row) {
      const selected = bindingIds(this.form.inventory_credentials)
      const offered = this.form.inventory
        ? this.inventoryCredentials.filter((item) => selected.includes(String(item.id)))
        : []
      return [...offered, ...this.credentials].filter(
        (item) => (item.kind?.value || item.kind) === row.rules.credential_kind
      )
    },
    unavailable(row) {
      return (
        row.source === 'credential' &&
        row.rule.id &&
        !this.choices(row).some((item) => item.id === row.rule.id)
      )
    },
    options(row) {
      return parseOptions(row.rules.options || row.item.extra_args)
    },
    typeLabel(row) {
      if (row.source === 'credential') {
        return this.$t('OpsCredential.Kinds.' + row.rules.credential_kind)
      }
      if (row.rules.usage === 'environment') return this.$t('OpsJobParameters.TargetEnv')
      return this.$t('OpsJobParameters.Types.' + row.type)
    },
    defaultLabel(row) {
      return displayDefault(row, { yes: this.$t('Yes'), no: this.$t('No') })
    },
    changeSource(row, source) {
      if (source === 'value') {
        return this.setValue(
          row,
          row.type === 'bool' ? false : row.type === 'multi_select' ? [] : undefined
        )
      }
      if (source === 'variable') {
        return this.update(row, { source, name: this.providers[row.name] ? row.name : '' })
      }
      this.update(row, source === 'auto' ? null : { source })
    },
    setValue(row, value) {
      this.update(row, { source: 'value', value })
    },
    update(row, rule) {
      const result = { ...this.modelValue, [row.name]: rule }
      if (!rule) delete result[row.name]
      this.emitValue(result)
    },
    emitValue(value) {
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
    }
  }
}
</script>
<style lang="scss" scoped>
.job-inputs {
  width: 100%;
  min-width: 0;
  .muted {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.6;
  }
  .required {
    color: var(--el-color-danger);
  }
  .el-input-number {
    width: 100%;
  }
}
</style>
