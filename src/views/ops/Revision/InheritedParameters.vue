<template>
  <div v-loading="loading" class="inherited-parameters">
    <div v-if="!rows.length" class="inherited-parameters__empty">
      {{ $t('OpsRevision.NoInheritedParameters') }}
    </div>
    <el-table v-else :data="rows" class="el-table--fit el-table--border" size="small">
      <el-table-column :label="$t('Name')" prop="name" show-overflow-tooltip />
      <el-table-column :label="$t('VariableName')" prop="var_name" show-overflow-tooltip />
      <el-table-column :label="$t('Type')" show-overflow-tooltip>
        <template #default="{ row }">{{ typeLabel(row) }}</template>
      </el-table-column>
      <el-table-column :label="$t('DefaultValue')" min-width="160">
        <template #default="{ row }">
          <span>{{ defaultLabel(row) }}</span>
          <ProvidedByTag :name="row.var_name" :provided-by="providedBy" />
        </template>
      </el-table-column>
      <el-table-column width="110">
        <template #default="{ row }">
          <el-tag
            v-if="row.overridden"
            :title="$t('OpsRevision.OverriddenHelp')"
            size="small"
            type="info"
            disable-transitions
          >
            {{ $t('OpsRevision.Overridden') }}
          </el-tag>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script>
import { displayDefault, typeOf } from '@/utils/jms/jobParameters'
import { inheritedParameters, resourceUrl, revisionUrl } from '@/utils/jms/resourceRevisions'
import ProvidedByTag from '@/views/ops/Binding/ProvidedByTag.vue'

// Read-only parameters a job template inherits from the script or project it runs, at
// the pinned revision or the latest published one.
export default {
  name: 'InheritedParameters',
  components: { ProvidedByTag },
  props: {
    kind: { type: String, default: '' },
    resource: { type: String, default: '' },
    version: { type: [Number, String], default: null },
    // Names of the template's own parameters, which override inherited ones.
    overrides: { type: Array, default: () => [] },
    // Variable names (without jms_) -> the bound variable set providing them.
    providedBy: { type: Object, default: () => ({}) },
    // Form fields pass a value; the field has none of its own.
    modelValue: { type: [String, Number, Object, Array], default: undefined }
  },
  data() {
    return { definitions: [], loading: false }
  },
  computed: {
    rows() {
      return inheritedParameters(this.definitions, this.overrides)
    },
    source() {
      return `${this.kind}:${this.resource}:${this.version || ''}`
    }
  },
  watch: {
    source: { immediate: true, handler: 'load' }
  },
  methods: {
    async load() {
      const { kind, resource, version } = this
      this.definitions = []
      if (!kind || !resource) return
      this.loading = true
      try {
        let definitions
        if (version) {
          definitions = (await this.$axios.get(revisionUrl(kind, resource, version))).content
            ?.parameters
        } else {
          const object = await this.$axios.get(resourceUrl(kind, resource))
          const latest = object?.latest_revision?.version
          definitions = latest
            ? (await this.$axios.get(revisionUrl(kind, resource, latest))).content?.parameters
            : object?.variable
        }
        if (this.source === `${kind}:${resource}:${version || ''}`) {
          this.definitions = definitions || []
        }
      } finally {
        this.loading = false
      }
    },
    typeLabel(row) {
      return this.$t(`OpsJobParameters.Types.${typeOf(row)}`)
    },
    defaultLabel(row) {
      return displayDefault(row, { yes: this.$t('Yes'), no: this.$t('No') })
    }
  }
}
</script>

<style lang="scss" scoped>
.inherited-parameters {
  width: 100%;
}

.inherited-parameters__empty {
  color: var(--el-text-color-secondary);
}
</style>
