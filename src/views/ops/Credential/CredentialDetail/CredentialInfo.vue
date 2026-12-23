<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <template #right>
      <ActionPanel :title="$t('OpsCredential.Inputs')" icon="nav-key">
        <div v-if="!fields.length" class="credential-info__empty">-</div>
        <dl v-else class="credential-info__fields">
          <template v-for="field in fields" :key="field.name">
            <dt>{{ field.label }}</dt>
            <dd>
              <template v-if="field.secret">
                <el-tag
                  :type="isSet(field.name) ? 'success' : 'info'"
                  size="small"
                  disable-transitions
                >
                  {{
                    isSet(field.name) ? $t('OpsCredential.SecretSet') : $t('OpsCredential.NotSet')
                  }}
                </el-tag>
              </template>
              <span v-else>{{ object.inputs?.[field.name] || '-' }}</span>
            </dd>
          </template>
        </dl>
      </ActionPanel>
      <ActionPanel
        v-if="kind?.user_injectors !== false"
        :count="injectors.length"
        :title="$t('OpsCredential.Injectors')"
        icon="nav-plug"
      >
        <div v-if="!injectors.length" class="credential-info__empty">
          {{ $t('OpsCredential.NoInjectors') }}
        </div>
        <el-table v-else :data="injectors" class="el-table--fit el-table--border" size="small">
          <el-table-column :label="$t('OpsCredential.InjectorType')" show-overflow-tooltip>
            <template #default="{ row }">
              {{ $t(`OpsCredential.InjectorTypes.${row.type}`) }}
            </template>
          </el-table-column>
          <el-table-column :label="$t('OpsCredential.InjectorName')" show-overflow-tooltip>
            <template #default="{ row }">{{ targetName(row) }}</template>
          </el-table-column>
          <el-table-column :label="$t('OpsCredential.InjectorField')" show-overflow-tooltip>
            <template #default="{ row }">{{ fieldLabel(row.field) }}</template>
          </el-table-column>
        </el-table>
      </ActionPanel>
      <ActionPanel :count="usedBy.length" :title="$t('OpsCredential.UsedBy')" icon="nav-template">
        <UsedBy :items="usedBy" />
      </ActionPanel>
    </template>
  </TwoCol>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import {
  credentialFields,
  ENV_INJECTOR_TYPES,
  findKind,
  injectorRows,
  KINDS_URL
} from '@/utils/jms/credentials'
import UsedBy from '@/views/ops/Binding/UsedBy.vue'

export default {
  components: { ActionPanel, AutoDetailCard, TwoCol, UsedBy },
  props: {
    object: { type: Object, default: () => ({}) }
  },
  data() {
    return {
      url: `/api/v1/ops/credentials/${this.object.id}/`,
      excludes: ['inputs', 'clear_inputs', 'inputs_set', 'injectors', 'used_by', 'workspace_id'],
      kinds: []
    }
  },
  computed: {
    kind() {
      return findKind(this.kinds, this.object.kind)
    },
    fields() {
      return credentialFields(this.kind, this.object.inputs_set || [])
    },
    injectors() {
      return injectorRows(this.object.injectors)
    },
    usedBy() {
      return this.object.used_by || []
    }
  },
  async mounted() {
    this.kinds = (await this.$axios.get(KINDS_URL)) || []
  },
  methods: {
    isSet(name) {
      return (this.object.inputs_set || []).includes(name)
    },
    fieldLabel(name) {
      return (this.kind?.fields || []).find((field) => field.name === name)?.label || name
    },
    targetName(row) {
      if (ENV_INJECTOR_TYPES.includes(row.type)) return row.name
      return row.name.startsWith('jms_') ? row.name : `jms_${row.name}`
    }
  }
}
</script>

<style lang="scss" scoped>
.credential-info__empty {
  color: var(--el-text-color-secondary);
}

.credential-info__fields {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 8px 16px;
  margin: 0;

  dt {
    color: var(--el-text-color-secondary);
  }

  dd {
    margin: 0;
    word-break: break-all;
  }
}
</style>
