<template>
  <div :class="{ 'has-error': hasError }" class="group-card">
    <div class="group-card__head">
      <el-button
        :title="open ? $t('OpsInventory.Collapse') : $t('OpsInventory.Expand')"
        link
        @click="$emit('toggle')"
      >
        <i :class="open ? 'fa-caret-down' : 'fa-caret-right'" class="fa" />
      </el-button>
      <el-input
        :disabled="disabled"
        :model-value="group.name"
        :placeholder="$t('OpsInventory.GroupNamePlaceholder')"
        class="group-card__name"
        @update:model-value="update({ name: $event })"
      >
        <template #prefix><span class="group-card__at">@</span></template>
      </el-input>
      <span class="group-card__summary">{{ summary }}</span>
      <el-button
        v-if="!disabled"
        :title="$t('Delete')"
        class="group-card__remove"
        link
        type="danger"
        @click="$emit('remove')"
      >
        <svg-icon icon-class="action-remove" />
      </el-button>
    </div>
    <div v-if="nameError" class="group-card__error">{{ nameError }}</div>
    <div v-if="errors.group" class="group-card__error">{{ errors.group }}</div>
    <div v-show="open" class="group-card__body">
      <div class="group-card__row">
        <span class="group-card__label">{{ $t('Assets') }}</span>
        <div class="group-card__control">
          <TargetPicker
            :disabled="disabled"
            :model-value="group.assets"
            :refs="refs"
            kind="assets"
            @update:model-value="update({ assets: $event })"
          />
          <div v-if="errors.assets" class="group-card__error">{{ errors.assets }}</div>
        </div>
      </div>
      <div class="group-card__row">
        <span class="group-card__label">{{ $t('Nodes') }}</span>
        <div class="group-card__control">
          <TargetPicker
            :disabled="disabled"
            :model-value="group.nodes"
            :placeholder="$t('OpsInventory.NodesPlaceholder')"
            kind="nodes"
            @update:model-value="update({ nodes: $event })"
          />
          <div v-if="errors.nodes" class="group-card__error">{{ errors.nodes }}</div>
        </div>
      </div>
      <div class="group-card__row">
        <span class="group-card__label">{{ $t('OpsInventory.Selector') }}</span>
        <div class="group-card__control group-card__selector">
          <div class="group-card__hint">{{ $t('OpsInventory.SelectorHelp') }}</div>
          <div v-for="key in selectorKeys" :key="key" class="group-card__selector-row">
            <span class="group-card__selector-label">{{ selectorLabels[key] }}</span>
            <TargetPicker
              :disabled="disabled"
              :kind="key"
              :model-value="group.selector[key] || []"
              :placeholder="selectorLabels[key]"
              @update:model-value="updateSelector(key, $event)"
            />
          </div>
          <div v-if="errors.selector" class="group-card__error">{{ errors.selector }}</div>
        </div>
      </div>
      <div class="group-card__row">
        <span class="group-card__label">{{ $t('OpsInventory.GroupVars') }}</span>
        <div class="group-card__control">
          <VariablesEditor
            :allow-secret="false"
            :disabled="disabled"
            :errors="varErrors"
            :model-value="group.varRows"
            @update:model-value="update({ varRows: $event })"
          />
          <div v-if="typeof errors.vars === 'string'" class="group-card__error">
            {{ errors.vars }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { SELECTOR_KEYS } from '@/utils/jms/targets'
import VariablesEditor from '@/views/ops/VariableSet/VariablesEditor.vue'
import TargetPicker from './TargetPicker.vue'

// One group of targets: its name, static assets and nodes, selector and vars.
export default {
  name: 'GroupCard',
  components: { TargetPicker, VariablesEditor },
  props: {
    group: { type: Object, required: true },
    refs: { type: Object, default: () => ({}) },
    open: { type: Boolean, default: true },
    disabled: { type: Boolean, default: false },
    // The message of a client-side name problem.
    nameError: { type: String, default: '' },
    // Server errors of the group by field (see groupErrors).
    errors: { type: Object, default: () => ({}) }
  },
  emits: ['update', 'remove', 'toggle'],
  data() {
    return {
      selectorKeys: SELECTOR_KEYS,
      selectorLabels: {
        nodes: this.$t('Nodes'),
        labels: this.$t('Tags'),
        platforms: this.$t('Platform')
      }
    }
  },
  computed: {
    varErrors() {
      const value = this.errors.vars
      return value && typeof value === 'object' ? value : null
    },
    hasError() {
      return Boolean(this.nameError || Object.keys(this.errors || {}).length)
    },
    summary() {
      const parts = []
      const { assets, nodes, selector, varRows } = this.group
      if (assets.length) parts.push(this.$t('OpsInventory.AssetsCount', { count: assets.length }))
      if (nodes.length) parts.push(this.$t('OpsInventory.NodesCount', { count: nodes.length }))
      if (SELECTOR_KEYS.some((key) => selector[key]?.length)) {
        parts.push(this.$t('OpsInventory.Selector'))
      }
      const vars = varRows.filter((row) => String(row.name || '').trim()).length
      if (vars) parts.push(this.$t('OpsInventory.VarsCount', { count: vars }))
      return parts.join(' · ') || this.$t('OpsInventory.EmptyGroup')
    }
  },
  methods: {
    update(patch) {
      this.$emit('update', patch)
    },
    updateSelector(key, ids) {
      const selector = { ...this.group.selector, [key]: ids }
      if (!ids.length) delete selector[key]
      this.update({ selector })
    }
  }
}
</script>

<style lang="scss" scoped>
.group-card {
  margin-bottom: 10px;
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);

  &.has-error {
    border-color: var(--el-color-danger-light-5);
  }
}

.group-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.group-card__name {
  flex: 0 0 220px;
}

.group-card__at {
  color: var(--el-text-color-placeholder);
}

.group-card__summary {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-card__body {
  margin-top: 8px;
}

.group-card__row {
  display: flex;
  gap: 12px;
  padding: 6px 0;
}

.group-card__label {
  flex: 0 0 72px;
  padding-top: 4px;
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.group-card__control {
  flex: 1;
  min-width: 0;
}

.group-card__selector-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;

  > :last-child {
    flex: 1;
    min-width: 0;
  }
}

.group-card__selector-label {
  flex: 0 0 48px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.group-card__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 18px;
}

.group-card__error {
  margin-top: 2px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 18px;
}
</style>
