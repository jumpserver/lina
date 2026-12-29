<template>
  <div class="targets-editor">
    <div v-if="errorsByPath['']" class="targets-editor__error">{{ errorsByPath[''] }}</div>
    <template v-if="inventoryDialog">
      <TargetSummary
        v-if="assetRows.length"
        :count="assetRows.length"
        :names="assetNames"
        :disabled="disabled"
        @edit="openTargets()"
      />
      <ExecutionTargetPicker v-else compact next-step :saving="disabled" @confirm="openTargets" />
      <div v-if="hasTargetErrors" class="targets-editor__error">
        {{ $t('OpsInventory.FixTargets') }}
      </div>
      <InventoryTargetDialog
        v-if="draftRows"
        v-model="draftRows"
        :title="$t('OpsInventory.ExecutionTargets')"
        :state="state"
        :refs="refs"
        :disabled="disabled"
        :errors="errorsByPath"
        @cancel="draftRows = null"
        @confirm="confirmTargets"
      />
    </template>
    <TargetRanges
      v-else-if="!variablesOnly"
      :inventory="inventory"
      :compact-picker="compactPicker"
      :model-value="state.rows"
      :refs="refs"
      :disabled="disabled"
      :errors="errorsByPath"
      :paths="result.paths"
      :grouped="state.grouped"
      :groups="groups"
      @toggle-groups="toggleGroups"
      @update:model-value="updateRows"
    />
    <div v-if="errorsByPath.groups" class="targets-editor__error">{{ errorsByPath.groups }}</div>
    <TargetVariableSection
      class="targets-editor__advanced"
      :target="variablesTarget"
      :inline="variablesOnly"
      :title="$t('Advanced')"
      :has-values="hasVariables"
      :invalid="hasVariableErrors"
    >
      <template v-if="!variablesTarget && !variablesOnly">
        <div class="targets-editor__title">{{ $t('OpsInventory.GlobalVars') }}</div>
        <div class="targets-editor__help">{{ $t('OpsInventory.GlobalVarsHelp') }}</div>
      </template>
      <VariablesEditor
        v-model="state.varRows"
        :allow-secret="false"
        :disabled="disabled"
        :errors="errorsByPath.vars"
        @update:model-value="emitChange"
      />
      <div v-if="typeof errorsByPath.vars === 'string'" class="targets-editor__error">
        {{ errorsByPath.vars }}
      </div>
      <template v-if="groups.length">
        <div class="targets-editor__title">{{ $t('OpsInventory.GroupVars') }}</div>
        <TargetVariableSection
          v-for="(name, index) in groups"
          :key="name"
          :title="'@' + name"
          :default-expanded="inventory"
          :has-values="!!result.variables.get(name)?.length"
          :invalid="!!groupError(index) || invalidVariables(result.value.groups[index])"
        >
          <VariablesEditor
            :model-value="result.variables.get(name)"
            :allow-secret="false"
            :disabled="disabled"
            :errors="groupError(index)"
            @update:model-value="updateVariables(name, $event)"
          />
          <div v-if="typeof groupError(index) === 'string'" class="targets-editor__error">
            {{ groupError(index) }}
          </div>
        </TargetVariableSection>
      </template>
    </TargetVariableSection>
  </div>
</template>

<script>
import { toRaw } from 'vue'
import { useFormItem } from 'element-plus'
import { cloneDeep } from 'lodash-es'
import { refName, serverErrorsByPath } from '@/utils/jms/targets'
import VariablesEditor from '@/views/ops/VariableSet/VariablesEditor.vue'
import TargetRanges from './TargetRanges.vue'
import TargetSummary from '../../ExecutionTargets/TargetSummary.vue'
import ExecutionTargetPicker from '../../ExecutionTargets/index.vue'
import InventoryTargetDialog from './InventoryTargetDialog.vue'
import TargetVariableSection from './TargetVariableSection.vue'
import {
  appendAssets,
  targetState,
  targetDefinition,
  setGroupVariables,
  updateTargetRows
} from './targetRows'

export default {
  name: 'TargetsEditor',
  components: {
    TargetRanges,
    ExecutionTargetPicker,
    TargetSummary,
    InventoryTargetDialog,
    TargetVariableSection,
    VariablesEditor
  },
  inject: { expandFormFields: { default: null } },
  props: {
    inventory: Boolean,
    compactPicker: Boolean,
    inventoryDialog: Boolean,
    variablesOnly: Boolean,
    variablesTarget: { type: String, default: '' },
    modelValue: { type: Object, default: () => ({}) },
    refs: { type: Object, default: () => ({}) },
    disabled: Boolean,
    errors: { type: [Object, String, Array], default: null }
  },
  emits: ['update:modelValue', 'change', 'input'],
  setup() {
    return useFormItem()
  },
  data() {
    return { state: targetState(this.modelValue, this.inventory), emitted: null, draftRows: null }
  },
  computed: {
    assetRows() {
      return this.state.rows.filter((row) => row.kind === 'assets' && row.ids.length)
    },
    assetNames() {
      return this.assetRows
        .slice(0, 3)
        .map((row) => {
          const id = row.ids[0]
          return row.assetName || this.refs.assets?.[id]?.name || refName(this.refs, 'assets', id)
        })
        .join(' · ')
    },
    hasTargetErrors() {
      return Object.keys(this.errorsByPath).some((path) => /^(ranges|assets)(\.|$)/.test(path))
    },
    result() {
      return targetDefinition(this.state)
    },
    groups() {
      return this.result.value.groups.map((group) => group.name)
    },
    errorsByPath() {
      return serverErrorsByPath(this.errors)
    },
    hasVariables() {
      return (
        !!this.state.varRows.length ||
        this.groups.some((name) => this.result.variables.get(name)?.length)
      )
    },
    hasVariableErrors() {
      const { value } = this.result
      return (
        !!this.errorsByPath.vars ||
        this.invalidVariables(value) ||
        value.groups.some((group, index) => this.groupError(index) || this.invalidVariables(group))
      )
    }
  },
  watch: {
    hasVariableErrors(invalid) {
      if (invalid && this.variablesTarget) this.expandFormFields?.(['target_variables'])
    },
    modelValue(value, previous) {
      if (toRaw(value) === toRaw(this.emitted) || value === previous) return
      this.draftRows = null
      this.state = targetState(value, this.inventory)
    }
  },
  methods: {
    openTargets(assets = []) {
      if (this.disabled || this.draftRows) return
      const rows = cloneDeep(this.state.rows)
      this.draftRows = appendAssets(
        rows,
        assets.map((asset) => asset.id),
        assets
      )
    },
    confirmTargets() {
      if (this.disabled || !this.draftRows?.length) return
      this.updateRows(this.draftRows)
      this.draftRows = null
    },
    selectedAssetRefs() {
      const assets = {}
      for (const row of this.state.rows) {
        if (row.assetName) assets[row.ids[0]] = { name: row.assetName, address: row.address }
      }
      return { assets }
    },
    invalidVariables(scope) {
      // targetDefinition keeps invalid variable rows as an array until they can form a map.
      return this.formItem?.validateState === 'error' && Array.isArray(scope.vars)
    },
    groupError(index) {
      return this.errorsByPath['groups.' + index + '.vars']
    },
    async toggleGroups(enabled) {
      if (!enabled && this.groups.length) {
        try {
          await this.$confirm(this.$t('OpsInventory.DisableGroups'), this.$t('Confirm'), {
            type: 'warning'
          })
        } catch {
          return
        }
      }
      this.state.grouped = enabled
      this.emitChange()
    },
    updateVariables(name, rows) {
      setGroupVariables(this.state.rows, name, rows)
      this.emitChange()
    },
    updateRows(rows) {
      updateTargetRows(this.state, rows)
      this.emitChange()
    },
    emitChange() {
      const value = this.result.value
      this.emitted = value
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
      if (this.inventory && this.formItem?.validateState === 'error') {
        this.$nextTick(() => this.formItem.validate('submit', () => {}))
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.targets-editor {
  width: 100%;
  min-width: 0;
}
.targets-editor > .target-picker {
  margin-bottom: 0;
}
.targets-editor__advanced {
  margin-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 10px;
}
.targets-editor__title {
  margin: 12px 0 6px;
  &:first-child {
    margin-top: 0;
  }
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.targets-editor__help,
.targets-editor__error {
  font-size: 12px;
  line-height: 18px;
  margin-bottom: 6px;
  color: var(--el-text-color-secondary);
}
.targets-editor__error {
  color: var(--el-color-danger);
}
</style>
