<template>
  <div class="targets-editor">
    <div v-if="errorsByPath['']" class="targets-editor__error is-block">
      {{ errorsByPath[''] }}
    </div>
    <section class="targets-editor__section">
      <div class="targets-editor__title">
        {{ $t('OpsInventory.Ungrouped') }}
        <span class="targets-editor__help">{{ $t('OpsInventory.UngroupedHelp') }}</span>
      </div>
      <div class="targets-editor__row">
        <span class="targets-editor__label">{{ $t('Assets') }}</span>
        <div class="targets-editor__control">
          <TargetPicker
            v-model="state.assets"
            :disabled="disabled"
            :refs="refs"
            kind="assets"
            @update:model-value="emitChange"
          />
          <div v-if="errorsByPath.assets" class="targets-editor__error">
            {{ errorsByPath.assets }}
          </div>
        </div>
      </div>
      <div v-if="showNodes" class="targets-editor__row">
        <span class="targets-editor__label">{{ $t('Nodes') }}</span>
        <div class="targets-editor__control">
          <TargetPicker
            v-model="state.nodes"
            :disabled="disabled"
            :placeholder="$t('OpsInventory.NodesPlaceholder')"
            kind="nodes"
            @update:model-value="emitChange"
          />
          <div v-if="errorsByPath.nodes" class="targets-editor__error">
            {{ errorsByPath.nodes }}
          </div>
        </div>
      </div>
    </section>
    <section class="targets-editor__section">
      <div class="targets-editor__title">
        {{ $t('OpsInventory.Groups') }}
        <span class="targets-editor__count">{{ state.groups.length }}</span>
        <span class="targets-editor__help">{{ $t('OpsInventory.GroupsHelp') }}</span>
      </div>
      <GroupCard
        v-for="(group, index) in state.groups"
        :key="group.key"
        :disabled="disabled"
        :errors="groupErrorsOf(index)"
        :group="group"
        :name-error="nameError(index)"
        :open="group.open"
        :refs="refs"
        @remove="removeGroup(index)"
        @toggle="group.open = !group.open"
        @update="updateGroup(index, $event)"
      />
      <div v-if="errorsByPath.groups" class="targets-editor__error">{{ errorsByPath.groups }}</div>
      <el-button
        v-if="!disabled"
        :disabled="state.groups.length >= maxGroups"
        size="small"
        @click="addGroup"
      >
        <i class="fa fa-plus" /> {{ $t('OpsInventory.AddGroup') }}
      </el-button>
    </section>
    <section class="targets-editor__section">
      <div class="targets-editor__title">
        {{ $t('OpsInventory.GlobalVars') }}
        <span class="targets-editor__help">{{ $t('OpsInventory.GlobalVarsHelp') }}</span>
      </div>
      <VariablesEditor
        v-model="state.varRows"
        :allow-secret="false"
        :disabled="disabled"
        :errors="globalVarErrors"
        @update:model-value="emitChange"
      />
      <div v-if="typeof errorsByPath.vars === 'string'" class="targets-editor__error">
        {{ errorsByPath.vars }}
      </div>
    </section>
  </div>
</template>

<script>
import {
  definitionErrors,
  groupErrors,
  MAX_GROUPS,
  normalizeDefinition,
  serverErrorsByPath,
  varsObject,
  varsRows
} from '@/utils/jms/targets'
import VariablesEditor from '@/views/ops/VariableSet/VariablesEditor.vue'
import GroupCard from './GroupCard.vue'
import TargetPicker from './TargetPicker.vue'

let seq = 0
const nextKey = () => `g${++seq}`

function toState(value) {
  const definition = normalizeDefinition(value)
  const open = definition.groups.length <= 3
  return {
    assets: definition.assets,
    nodes: definition.nodes,
    groups: definition.groups.map((group) => ({
      key: nextKey(),
      open,
      name: group.name,
      assets: group.assets,
      nodes: group.nodes,
      selector: group.selector,
      varRows: varsRows(group.vars)
    })),
    varRows: varsRows(definition.vars)
  }
}

/**
 * Edits a target definition (an inventory's, or a template's inline targets): ungrouped
 * assets and nodes, groups and global vars. Server errors (by path, as the API returns
 * them) show under the matching group and field.
 */
export default {
  name: 'TargetsEditor',
  components: { GroupCard, TargetPicker, VariablesEditor },
  props: {
    modelValue: { type: Object, default: () => ({}) },
    // Names of referenced ids (the API's `refs` / `target_refs`).
    refs: { type: Object, default: () => ({}) },
    disabled: { type: Boolean, default: false },
    errors: { type: [Object, String, Array], default: null }
  },
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return {
      state: toState(this.modelValue),
      emitted: null,
      maxGroups: MAX_GROUPS,
      // Team pools are made of assets; nodes still work, their assets outside the pool
      // are excluded with the reason.
      showNodes: true
    }
  },
  computed: {
    value() {
      return {
        assets: this.state.assets,
        nodes: this.state.nodes,
        groups: this.state.groups.map((group) => ({
          name: String(group.name || '').trim(),
          assets: group.assets,
          nodes: group.nodes,
          selector: group.selector,
          vars: varsObject(group.varRows)
        })),
        vars: varsObject(this.state.varRows)
      }
    },
    clientErrors() {
      return definitionErrors({
        groups: this.state.groups.map((group) => ({ name: group.name })),
        vars: {}
      })
    },
    errorsByPath() {
      return serverErrorsByPath(this.errors)
    },
    globalVarErrors() {
      const value = this.errorsByPath.vars
      return value && typeof value === 'object' ? value : null
    }
  },
  watch: {
    modelValue(value) {
      // Values the form sets (loading an object), not those this editor emitted.
      if (value === this.emitted) return
      this.state = toState(value)
    }
  },
  methods: {
    nameError(index) {
      const code = this.clientErrors[`groups.${index}.name`]
      // An empty name of a group just added waits until the name is edited.
      if (!code || (code === 'required' && this.state.groups[index]?.fresh)) return ''
      return this.$t(`OpsInventory.GroupNameErrors.${code}`)
    },
    groupErrorsOf(index) {
      return groupErrors(this.errorsByPath, index)
    },
    addGroup() {
      this.state.groups.push({
        key: nextKey(),
        open: true,
        fresh: true,
        name: '',
        assets: [],
        nodes: [],
        selector: {},
        varRows: []
      })
      this.emitChange()
    },
    removeGroup(index) {
      this.state.groups.splice(index, 1)
      this.emitChange()
    },
    updateGroup(index, patch) {
      Object.assign(this.state.groups[index], patch, 'name' in patch ? { fresh: false } : {})
      this.emitChange()
    },
    emitChange() {
      const value = this.value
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
}

.targets-editor__section {
  margin-bottom: 16px;
}

.targets-editor__title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 6px;
  color: var(--el-text-color-primary);
  font-weight: 500;
  white-space: nowrap;
}

.targets-editor__count {
  padding: 0 6px;
  border-radius: 8px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: normal;
}

.targets-editor__help {
  min-width: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: normal;
  line-height: 18px;
  white-space: normal;
}

.targets-editor__row {
  display: flex;
  gap: 12px;
  padding: 4px 0;
}

.targets-editor__label {
  flex: 0 0 72px;
  padding-top: 4px;
  font-size: 13px;
}

.targets-editor__control {
  flex: 1;
  min-width: 0;
}

.targets-editor__error {
  margin-top: 2px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 18px;

  &.is-block {
    margin-bottom: 8px;
  }
}
</style>
