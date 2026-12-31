<template>
  <div class="targets-view">
    <div v-if="value.default_account" class="targets-view__line">
      <span class="targets-view__key">{{ $t('OpsInventory.DefaultAccount') }}</span>
      <code>{{ defaultAccountNames(value.default_account).join(' → ') }}</code>
    </div>
    <div v-if="empty" class="targets-view__muted">{{ $t('OpsInventory.NoTargets') }}</div>
    <template v-else>
      <div v-if="value.assets.length || value.nodes.length" class="targets-view__block">
        <div class="targets-view__title">{{ $t('OpsInventory.Ungrouped') }}</div>
        <div v-if="value.assets.length" class="targets-view__line">
          <span class="targets-view__key">{{ $t('Assets') }}</span>
          <span>{{ names('assets', value.assets) }}</span>
        </div>
        <div v-if="value.nodes.length" class="targets-view__line">
          <span class="targets-view__key">{{ $t('Nodes') }}</span>
          <span>{{ names('nodes', value.nodes) }}</span>
        </div>
      </div>
      <div v-for="(row, index) in value.ranges" :key="index" class="targets-view__line">
        <span class="targets-view__key">{{ selectorLabels[row.kind] }}</span>
        <span v-if="row.kind === 'selector'">
          <span v-for="key in selectorKeys(row)" :key="key" class="targets-view__criterion">
            {{ selectorLabels[key] }}: {{ names(key, row.selector[key]) }}
          </span>
        </span>
        <span v-else>{{ names(row.kind, row.ids) }}</span>
        <el-tag v-if="row.required" size="small">{{ $t('OpsInventory.RequiredAsset') }}</el-tag>
        <code v-if="row.group">@{{ row.group }}</code>
        <code v-if="row.account">→ {{ row.account }}</code>
      </div>
      <div v-for="group in detailGroups" :key="group.name" class="targets-view__block">
        <div class="targets-view__title">
          <span class="targets-view__group">@{{ group.name }}</span>
          <span v-if="hostCounts && group.name in hostCounts" class="targets-view__count">
            {{ $t('OpsInventory.HostsCount', { count: hostCounts[group.name] }) }}
          </span>
        </div>
        <div v-if="group.assets.length" class="targets-view__line">
          <span class="targets-view__key">{{ $t('Assets') }}</span>
          <span>{{ names('assets', group.assets) }}</span>
        </div>
        <div v-if="group.nodes.length" class="targets-view__line">
          <span class="targets-view__key">{{ $t('Nodes') }}</span>
          <span>{{ names('nodes', group.nodes) }}</span>
        </div>
        <div v-for="key in selectorKeys(group)" :key="key" class="targets-view__line">
          <span class="targets-view__key">{{ $t('OpsInventory.Selector') }}</span>
          <span>{{ selectorLabels[key] }}: {{ names(key, group.selector[key]) }}</span>
        </div>
        <div v-if="Object.keys(group.vars).length" class="targets-view__line">
          <span class="targets-view__key">{{ $t('OpsInventory.GroupVars') }}</span>
          <span class="targets-view__vars">
            <code v-for="line in varLines(group.vars)" :key="line">{{ line }}</code>
          </span>
        </div>
        <div v-if="isEmptyGroup(group)" class="targets-view__muted">
          {{ $t('OpsInventory.EmptyGroup') }}
        </div>
      </div>
      <div v-if="Object.keys(value.vars).length" class="targets-view__block">
        <div class="targets-view__title">{{ $t('OpsInventory.GlobalVars') }}</div>
        <div class="targets-view__vars">
          <code v-for="line in varLines(value.vars)" :key="line">{{ line }}</code>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import {
  defaultAccountNames,
  isEmptyDefinition,
  normalizeDefinition,
  refNames,
  SELECTOR_KEYS,
  varsLines
} from '@/utils/jms/targets'

// A target definition, read only, with referenced ids shown by name.
export default {
  name: 'TargetsView',
  props: {
    definition: { type: Object, default: () => ({}) },
    refs: { type: Object, default: () => ({}) },
    // Hosts per group of a run (`summary.groups`), when known.
    hostCounts: { type: Object, default: null }
  },
  data() {
    return {
      selectorLabels: {
        selector: this.$t('OpsInventory.AdvancedFilter'),
        assets: this.$t('Assets'),
        nodes: this.$t('Nodes'),
        labels: this.$t('Tags'),
        platforms: this.$t('Platform')
      }
    }
  },
  computed: {
    value() {
      return normalizeDefinition(this.definition)
    },
    detailGroups() {
      return this.value.groups.filter(
        (group) =>
          this.hostCounts ||
          group.assets.length ||
          group.nodes.length ||
          this.selectorKeys(group).length ||
          Object.keys(group.vars).length ||
          !this.value.ranges?.some((row) => row.group === group.name)
      )
    },
    empty() {
      return isEmptyDefinition(this.value)
    }
  },
  methods: {
    defaultAccountNames,
    names(kind, ids) {
      return refNames(this.refs, kind, ids).join(', ')
    },
    selectorKeys(group) {
      return SELECTOR_KEYS.filter((key) => group.selector[key]?.length)
    },
    varLines(vars) {
      return varsLines(vars)
    },
    isEmptyGroup(group) {
      if (this.value.ranges?.some((row) => row.group === group.name)) return false
      return (
        !group.assets.length &&
        !group.nodes.length &&
        !this.selectorKeys(group).length &&
        !Object.keys(group.vars).length
      )
    }
  }
}
</script>

<style lang="scss" scoped>
.targets-view {
  font-size: 13px;
  line-height: 22px;
}

.targets-view__block {
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);

  &:last-child {
    border-bottom: none;
  }
}

.targets-view__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}

.targets-view__group {
  font-family: var(--el-font-family-mono, Menlo, Consolas, monospace);
}

.targets-view__count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: normal;
}

.targets-view__line {
  display: flex;
  gap: 8px;
  padding-left: 12px;
}

.targets-view__criterion {
  display: block;
}

.targets-view__key {
  flex: 0 0 64px;
  color: var(--el-text-color-secondary);
}

.targets-view__vars {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;

  code {
    padding: 0 4px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
    font-size: 12px;
  }
}

.targets-view__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
