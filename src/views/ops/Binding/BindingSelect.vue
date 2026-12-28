<template>
  <div class="binding-select">
    <el-select
      :disabled="disabled || !!loadError"
      :loading="loading"
      :model-value="''"
      :placeholder="loadError || $t('OpsCredential.AddBinding')"
      class="binding-select__picker"
      filterable
      @change="add"
    >
      <el-option
        v-for="group in groups"
        :key="'group:' + group.name"
        :label="$t('OpsJobParameters.Group') + ' · ' + group.name + ' (' + group.keys.length + ')'"
        :value="'group:' + group.name"
      />
      <el-option
        v-for="option in available"
        :key="option.key"
        :label="optionLabel(option)"
        :value="option.key"
      />
    </el-select>
    <div v-if="items.length" class="binding-select__list">
      <div v-for="(item, index) in items" :key="item.key" class="binding-select__item">
        <span v-if="ordered" class="binding-select__order">{{ index + 1 }}</span>
        <span class="binding-select__name">{{ item.name || item.id }}</span>
        <el-tag v-if="item.type" size="small" type="info" disable-transitions>
          {{ variableTypeLabel($t, item.type) }}
        </el-tag>
        <span v-if="item.type === 'bundle'" class="binding-select__meta">
          {{ variableNames(item) }}
        </span>
        <span class="binding-select__actions">
          <template v-if="!disabled">
            <template v-if="ordered">
              <el-button
                :disabled="index === 0"
                :title="$t('OpsVariableSet.MoveUp')"
                link
                @click="move(index, -1)"
              >
                <i class="fa fa-arrow-up" />
              </el-button>
              <el-button
                :disabled="index === items.length - 1"
                :title="$t('OpsVariableSet.MoveDown')"
                link
                @click="move(index, 1)"
              >
                <i class="fa fa-arrow-down" />
              </el-button>
            </template>
            <el-button :title="$t('Remove')" link type="danger" @click="remove(index)">
              <svg-icon icon-class="action-remove" />
            </el-button>
          </template>
        </span>
      </div>
    </div>
  </div>
</template>

<script>
import {
  bindingIds,
  moveItem,
  loadWorkspaceVariables,
  variableGroups,
  variableTypeLabel
} from '@/utils/jms/credentials'

export default {
  name: 'BindingSelect',
  props: {
    // Ids, or `[{ id, name }]` as the API returns them.
    modelValue: { type: Array, default: () => [] },
    ordered: { type: Boolean, default: true },
    disabled: { type: Boolean, default: false }
  },
  // `input` is declared so the form's input listener is not bound to the inner inputs.
  emits: ['update:modelValue', 'change', 'input', 'resolved'],
  data() {
    return { options: [], loading: false, loadError: '' }
  },
  computed: {
    ids() {
      return bindingIds(this.modelValue)
    },
    // Chosen items with what the workspace's list knows about them.
    items() {
      const given = new Map(
        (this.modelValue || [])
          .filter((item) => item && typeof item === 'object')
          .map((item) => [String(item.id), item])
      )
      const known = new Map(this.options.map((item) => [item.key, item]))
      return this.ids.map(
        (key) =>
          known.get(key) || { key, id: key.slice(2), name: given.get(key)?.name || key.slice(2) }
      )
    },
    groups() {
      return variableGroups(this.available)
    },
    available() {
      const selected = new Set(this.ids)
      return this.options.filter((option) => !selected.has(option.key))
    }
  },
  watch: {
    items: {
      handler(items) {
        this.$emit('resolved', items)
      },
      immediate: true
    }
  },
  async mounted() {
    this.loading = true
    try {
      this.options = await loadWorkspaceVariables(this)
    } catch {
      this.loadError = this.$t('OpsCredential.CannotList')
    } finally {
      this.loading = false
    }
  },
  methods: {
    variableTypeLabel,
    optionLabel(option) {
      return [option.group, option.name, variableTypeLabel(this.$t, option.type)]
        .filter(Boolean)
        .join(' · ')
    },
    variableNames(item) {
      return (item.variables || []).map((variable) => variable.name).join(', ')
    },
    add(id) {
      if (!id) return
      const group = this.groups.find((item) => 'group:' + item.name === id)
      this.update([...this.ids, ...(group ? group.keys : [id])])
    },
    remove(index) {
      const ids = this.ids.slice()
      ids.splice(index, 1)
      this.update(ids)
    },
    move(index, offset) {
      this.update(moveItem(this.ids, index, offset))
    },
    update(ids) {
      this.$emit('update:modelValue', ids)
      this.$emit('change', ids)
    }
  }
}
</script>

<style lang="scss" scoped>
.binding-select {
  width: 100%;
}

.binding-select__picker {
  width: 100%;
}

.binding-select__list {
  margin-top: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.binding-select__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  line-height: 24px;

  & + & {
    border-top: 1px solid var(--el-border-color-lighter);
  }
}

.binding-select__order {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  min-width: 14px;
}

.binding-select__name {
  font-weight: 500;
}

.binding-select__meta {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.binding-select__actions {
  margin-left: auto;
  white-space: nowrap;
}
</style>
