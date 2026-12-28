<template>
  <div class="targets-editor">
    <div v-if="errorsByPath['']" class="targets-editor__error">{{ errorsByPath[''] }}</div>
    <TargetRanges
      :inventory="inventory"
      :default-account="modelValue.default_account"
      :model-value="state.rows"
      :refs="refs"
      :resolved-accounts="resolvedAccounts"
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
      :title="$t('Advanced')"
      :has-values="hasVariables"
      :invalid="hasVariableErrors"
    >
      <div class="targets-editor__title">{{ $t('OpsInventory.GlobalVars') }}</div>
      <div class="targets-editor__help">{{ $t('OpsInventory.GlobalVarsHelp') }}</div>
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
          :has-values="!!result.variables.get(name)?.length"
          :invalid="!!groupError(index)"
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
import { serverErrorsByPath } from '@/utils/jms/targets'
import VariablesEditor from '@/views/ops/VariableSet/VariablesEditor.vue'
import TargetRanges from './TargetRanges.vue'
import TargetVariableSection from './TargetVariableSection.vue'
import { targetState, targetDefinition, setGroupVariables, updateTargetRows } from './targetRows'

export default {
  name: 'TargetsEditor',
  components: { TargetRanges, TargetVariableSection, VariablesEditor },
  props: {
    inventory: Boolean,
    resolvedAccounts: { type: Object, default: () => ({}) },
    modelValue: { type: Object, default: () => ({}) },
    refs: { type: Object, default: () => ({}) },
    disabled: Boolean,
    errors: { type: [Object, String, Array], default: null }
  },
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return { state: targetState(this.modelValue, this.inventory), emitted: null }
  },
  computed: {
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
      return !!this.errorsByPath.vars || this.groups.some((_, index) => this.groupError(index))
    }
  },
  watch: {
    modelValue(value, previous) {
      // The form wraps the same targets with the default account from Basic settings.
      const sameTargets = (target) =>
        target &&
        value &&
        ['assets', 'nodes', 'ranges', 'groups', 'vars'].every(
          (key) => toRaw(value[key]) === toRaw(target[key])
        )
      if (sameTargets(this.emitted) || sameTargets(previous)) return
      this.state = targetState(value, this.inventory)
    }
  },
  methods: {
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
    }
  }
}
</script>

<style lang="scss" scoped>
.targets-editor {
  width: 100%;
  min-width: 0;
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
