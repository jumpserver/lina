<template>
  <div class="bindings-summary">
    <div v-if="!variableSets.length && !credentials.length" class="bindings-summary__empty">
      {{ $t('OpsCredential.NoBindings') }}
    </div>
    <template v-else>
      <div class="bindings-summary__row">
        <span class="bindings-summary__label">{{ $t('OpsVariableSet.Title') }}</span>
        <span class="bindings-summary__values">
          <template v-if="variableSets.length">
            <span
              v-for="(item, index) in variableSets"
              :key="item.id"
              class="bindings-summary__item"
            >
              <span class="bindings-summary__order">{{ index + 1 }}</span>
              <router-link
                v-if="canViewVariableSets"
                :to="{ name: 'VariableSetDetail', params: { id: item.id } }"
              >
                {{ item.name || item.id }}
              </router-link>
              <span v-else>{{ item.name || item.id }}</span>
            </span>
          </template>
          <span v-else>-</span>
        </span>
      </div>
      <div class="bindings-summary__row">
        <span class="bindings-summary__label">{{ $t('OpsCredential.Title') }}</span>
        <span class="bindings-summary__values">
          <template v-if="credentials.length">
            <span v-for="item in credentials" :key="item.id" class="bindings-summary__item">
              <router-link
                v-if="canViewCredentials"
                :to="{ name: 'CredentialDetail', params: { id: item.id } }"
              >
                {{ item.name || item.id }}
              </router-link>
              <span v-else>{{ item.name || item.id }}</span>
              <el-tag v-if="item.kind" size="small" type="info" disable-transitions>
                {{ kindLabel(item.kind) }}
              </el-tag>
            </span>
          </template>
          <span v-else>-</span>
        </span>
      </div>
    </template>
    <template v-if="bindingVariables.length">
      <div class="bindings-summary__subtitle">{{ $t('OpsVariableSet.ProvidedVariables') }}</div>
      <el-table :data="bindingVariables" class="el-table--fit el-table--border" size="small">
        <el-table-column :label="$t('OpsVariableSet.VariableName')" show-overflow-tooltip>
          <template #default="{ row }">
            <span>{{ row.name }}</span>
            <el-tooltip
              v-if="row.hidden_in_playbooks"
              :content="$t('OpsCredential.HiddenInPlaybooks')"
              placement="top"
            >
              <i class="fa fa-eye-slash bindings-summary__hidden" />
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column :label="$t('OpsVariableSet.Value')" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag v-if="row.secret" size="small" type="success" disable-transitions>
              {{ $t('OpsCredential.SecretSet') }}
            </el-tag>
            <span v-else>{{ row.value === '' ? '-' : row.value }}</span>
          </template>
        </el-table-column>
        <el-table-column :label="$t('OpsVariableSet.Title')" show-overflow-tooltip>
          <template #default="{ row }">{{ row.variable_set?.name || '-' }}</template>
        </el-table-column>
      </el-table>
    </template>
  </div>
</template>

<script>
/**
 * The variable sets (in order) and credentials a job template or execution uses, by
 * name and kind; values are never shown, secrets only as set.
 */
export default {
  name: 'BindingsSummary',
  props: {
    variableSets: { type: Array, default: () => [] },
    credentials: { type: Array, default: () => [] },
    // A template's `binding_variables`: the variables its variable sets provide.
    bindingVariables: { type: Array, default: () => [] }
  },
  computed: {
    canViewVariableSets() {
      return this.$hasPerm('ops.view_variableset')
    },
    canViewCredentials() {
      return this.$hasPerm('ops.view_credential')
    }
  },
  methods: {
    kindLabel(kind) {
      const value = kind && typeof kind === 'object' ? kind.value : kind
      return kind?.label || this.$t(`OpsCredential.Kinds.${value}`)
    }
  }
}
</script>

<style lang="scss" scoped>
.bindings-summary__empty {
  color: var(--el-text-color-secondary);
}

.bindings-summary__row {
  display: flex;
  gap: 16px;
  line-height: 28px;
}

.bindings-summary__label {
  flex: 0 0 72px;
  color: var(--el-text-color-secondary);
}

.bindings-summary__values {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  min-width: 0;
}

.bindings-summary__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.bindings-summary__order {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.bindings-summary__subtitle {
  margin: 12px 0 6px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.bindings-summary__hidden {
  margin-left: 6px;
  color: var(--el-color-warning);
}
</style>
