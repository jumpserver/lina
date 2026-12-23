<template>
  <div class="variables-table">
    <div v-if="!variables.length" class="variables-table__empty">
      {{ $t('OpsVariableSet.NoVariables') }}
    </div>
    <el-table v-else :data="variables" class="el-table--fit el-table--border" size="small">
      <el-table-column type="index" width="44" />
      <el-table-column :label="$t('OpsVariableSet.VariableName')" show-overflow-tooltip>
        <template #default="{ row }">
          <span>{{ varName(row.name) }}</span>
          <el-tooltip
            v-if="isHidden(row.name)"
            :content="$t('OpsCredential.HiddenInPlaybooks')"
            placement="top"
          >
            <i class="fa fa-eye-slash variables-table__hidden" />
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
    </el-table>
  </div>
</template>

<script>
import { hiddenInPlaybooks } from '@/utils/jms/credentials'

// The variables of a variable set, read only; secret values are never returned.
export default {
  name: 'VariablesTable',
  props: {
    variables: { type: Array, default: () => [] }
  },
  methods: {
    varName(name) {
      const text = String(name || '')
      return text.startsWith('jms_') ? text : `jms_${text}`
    },
    isHidden(name) {
      return hiddenInPlaybooks(name)
    }
  }
}
</script>

<style lang="scss" scoped>
.variables-table {
  width: 100%;
}

.variables-table__empty {
  color: var(--el-text-color-secondary);
}

.variables-table__hidden {
  margin-left: 6px;
  color: var(--el-color-warning);
}
</style>
