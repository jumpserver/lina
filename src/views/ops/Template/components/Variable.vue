<template>
  <div class="variable-field">
    <div class="variables el-data-table">
      <el-table :data="variables" class="el-table--fit el-table--border">
        <el-table-column :label="$tc('Name')" prop="name">
          <template #default="{ row }">
            <CellActions :value="row.name" :copy="!!row.name" />
          </template>
        </el-table-column>
        <el-table-column
          show-overflow-tooltip
          :label="$tc('OpsJobParameters.ParameterName')"
          prop="var_name"
        />
        <el-table-column show-overflow-tooltip :label="$tc('Type')" prop="type">
          <template #default="scope">{{ typeLabel(scope.row) }}</template>
        </el-table-column>
        <el-table-column show-overflow-tooltip :label="$t('OpsJobParameters.Group')" prop="group">
          <template #default="scope">{{ scope.row.group || '-' }}</template>
        </el-table-column>
        <!-- A bound variable set can provide the value of a parameter left empty. -->
        <el-table-column :label="$tc('DefaultValue')" min-width="160" prop="default_value">
          <template #default="scope">
            <span>{{ defaultLabel(scope.row) }}</span>
            <ProvidedByTag
              v-if="scope.row.rules?.usage !== 'credential'"
              :name="scope.row.var_name"
              :provided-by="providedBy"
            />
          </template>
        </el-table-column>
        <el-table-column
          v-if="!disableEdit"
          :label="$tc('Actions')"
          align="center"
          class-name="buttons action-column"
          fixed="right"
          width="135"
        >
          <template #header><ActionColumnHeader /></template>
          <template #default="scope">
            <el-button
              v-if="!scope.row.template"
              v-button-tooltip="$t('Edit')"
              :aria-label="$t('Edit')"
              class="table-action-btn"
              size="small"
              @click="onEditClick(scope.row)"
            >
              <template #icon><svg-icon icon-class="action-edit" /></template>
            </el-button>
            <el-button
              v-button-tooltip="$t('Remove')"
              :aria-label="$t('Remove')"
              class="table-action-btn"
              size="small"
              @click="removeVariable(scope.row)"
            >
              <template #icon><svg-icon icon-class="action-remove" /></template>
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!disableEdit" class="actions">
        <el-button size="small" type="primary" @click="onAddClick">
          {{ $t('Add') }}
        </el-button>
      </div>
      <AddVariableDialog
        v-model:visible="addVariableDialogVisible"
        :variable="variable"
        @add="addVariable"
        @edit="editVariable"
      />
    </div>
  </div>
</template>

<script setup>
import CellActions from '@/components/Table/CellActions.vue'
import ActionColumnHeader from '@/components/Table/ActionColumnHeader.vue'
</script>

<script>
import AddVariableDialog from './AddVariableDialog'
import ProvidedByTag from '@/views/ops/Binding/ProvidedByTag.vue'
import { displayDefault, typeOf, unprefixed } from '@/utils/jms/jobParameters'

export default {
  name: 'Variable',
  components: {
    AddVariableDialog,
    ProvidedByTag
  },
  props: {
    modelValue: {
      type: [Array],
      default: () => []
    },
    disableEdit: {
      type: Boolean,
      default: false
    },
    // Variable names (without jms_) -> the bound variable set providing them.
    providedBy: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      variable: {},
      addVariableDialogVisible: false
    }
  },
  computed: {
    variables: {
      get() {
        return this.modelValue
      },
      set(val) {
        this.$emit('update:modelValue', val)
        this.$emit('change', val)
      }
    }
  },
  watch: {
    variables: {
      handler(newVal, oldVal) {
        if (oldVal === undefined) return
        this.$emit('input', newVal)
      },
      immediate: true,
      deep: true
    }
  },
  methods: {
    saveVariable(variable, index) {
      const name = variable.name.trim()
      const varName = unprefixed(variable.var_name.trim())
      const conflicts = (field, value) =>
        this.variables.some((item, i) => {
          if (i === index) return false
          const current = String(item[field] || '').trim()
          return (field === 'var_name' ? unprefixed(current) : current) === value
        })
      const sameName = conflicts('name', name)
      if (sameName || conflicts('var_name', varName)) {
        const label = this.$t(sameName ? 'Name' : 'OpsJobParameters.ParameterName')
        this.$message.warning(`${label} · ${this.$t('Existing')}`)
        return
      }
      const variables = this.variables.slice()
      variables.splice(index, 1, { ...variable, name })
      this.variables = variables
      this.addVariableDialogVisible = false
    },
    typeLabel(variable) {
      if (variable.rules?.usage === 'environment') return this.$t('OpsJobParameters.TargetEnv')
      if (variable.rules?.usage === 'credential') {
        return (
          this.$t('OpsCredential.Title') +
          ' · ' +
          this.$t(`OpsCredential.Kinds.${variable.rules.credential_kind}`)
        )
      }
      const type = typeOf(variable)
      return this.$t(`OpsJobParameters.Types.${type}`)
    },
    defaultLabel(variable) {
      return displayDefault(variable, { yes: this.$t('Yes'), no: this.$t('No') })
    },
    addVariable(variable) {
      this.saveVariable(variable, this.variables.length)
    },
    editVariable(form) {
      const index = this.variables.findIndex((item) => item.var_name === this.variable?.var_name)
      if (index !== -1) this.saveVariable(form, index)
    },
    removeVariable(variable) {
      this.variables = this.variables.filter((item) => {
        if (variable.id && item.id) {
          return item.id !== variable.id
        } else if (variable.var_name && item.var_name) {
          return item.var_name !== variable.var_name
        } else {
          return variable.name !== item.name
        }
      })
    },
    onEditClick(variable) {
      this.variable = variable
      setTimeout(() => {
        this.addVariableDialogVisible = true
      })
    },
    onAddClick() {
      this.variable = null
      setTimeout(() => {
        this.addVariableDialogVisible = true
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.variable-field,
.variables {
  width: 100%;
}

.el-data-table :deep(.el-table) {
  .table {
    margin-top: 15px;
  }

  .el-table__row {
    &.selected-row {
      background-color: #f5f7fa;
    }

    & > td {
      line-height: 1.5;
      padding: 6px 0;
      font-size: 13px;
      border-right: none;

      * {
        vertical-align: middle;
      }

      .el-checkbox {
        vertical-align: super;
      }

      & > div > span {
        text-overflow: ellipsis;
        overflow: hidden;
        white-space: nowrap;
      }
    }
  }

  .el-table__header > thead > tr > th {
    padding: 6px 0;
    background-color: #ffffff;
    font-size: 13px;
    line-height: 1.5;
    border-right: none;

    .cell {
      white-space: nowrap !important;
      overflow: hidden;
      text-overflow: ellipsis;

      &:hover {
        border-right: 2px solid #ebeef5;
      }
    }
  }
}

.el-data-table :deep(.el-table .el-table__header > thead > tr .is-sortable) {
  padding: 5px 0;

  .cell {
    padding-top: 3px !important;
  }
}
</style>
