<template>
  <div class="target-ranges" :class="{ 'has-groups': grouped, 'has-assets': hasAssets }">
    <div v-if="!overrides && modelValue.length" class="target-range target-range--header">
      <span>{{ $t('Type') }}</span>
      <span>{{ $t('Target') }}</span>
      <span>{{ $t('OpsInventory.ExecutionAccount') }}</span>
      <span v-if="grouped">{{ $t('OpsInventory.Groups') }}</span>
      <span
        v-if="hasAssets"
        class="target-range__required"
        :title="$t('OpsInventory.RequiredHelp')"
      >
        {{ $t('OpsInventory.RequiredAsset') }}
      </span>
    </div>
    <div v-for="{ row, index } in visibleRows" :key="row.key ?? keys[index]" class="target-range">
      <span v-if="inventory" class="target-range__type">
        {{ labels[row.kind] }}
      </span>
      <el-select
        v-else
        :model-value="row.kind"
        :disabled="disabled"
        :aria-label="$t('OpsInventory.TargetSource')"
        @change="changeKind(index, $event)"
      >
        <el-option v-for="kind in kinds" :key="kind" :label="labels[kind]" :value="kind" />
      </el-select>
      <div class="target-range__picker">
        <div
          v-if="inventory && row.kind === 'assets'"
          class="target-range__asset"
          :title="assetLabel(row)"
        >
          {{ assetLabel(row) }}
        </div>
        <template v-else-if="row.kind === 'selector'">
          <div v-for="kind in selectorKeys" :key="kind" class="target-range__criterion">
            <span>{{ labels[kind] }}</span>
            <TargetPicker
              :kind="kind"
              :model-value="row.selector[kind] || []"
              :disabled="disabled"
              :refs="refs"
              :placeholder="labels[kind]"
              @options="remember(kind, $event)"
              @update:model-value="update(index, { selector: { ...row.selector, [kind]: $event } })"
            />
          </div>
          <div class="target-ranges__help">{{ $t('OpsInventory.SelectorHelp') }}</div>
        </template>
        <TargetPicker
          v-else
          :key="row.kind"
          :kind="row.kind"
          :model-value="row.ids"
          :disabled="disabled"
          :refs="refs"
          :placeholder="
            row.kind === 'nodes' ? $t('OpsInventory.NodesPlaceholder') : $t('PleaseSelect')
          "
          @options="remember(row.kind, $event)"
          @update:model-value="update(index, { ids: $event })"
        />
      </div>
      <el-input
        :disabled="disabled"
        :model-value="row.account"
        :aria-label="$t('OpsInventory.ExecutionAccount')"
        :placeholder="accountHint(row)"
        maxlength="128"
        @update:model-value="update(index, { account: $event })"
      />
      <div v-if="grouped" class="target-range__groups">
        <el-autocomplete
          :model-value="row.group"
          :disabled="disabled"
          :maxlength="64"
          :aria-label="$t('OpsInventory.Groups')"
          :placeholder="$t('OpsInventory.GroupNamePlaceholder')"
          :fetch-suggestions="(query, done) => suggest(row, query, done)"
          :debounce="0"
          clearable
          @update:model-value="update(index, { group: $event })"
        />
        <el-tag
          v-for="extra in row.extraGroups"
          :key="extra.group"
          :closable="!disabled"
          @close="
            update(index, {
              extraGroups: row.extraGroups.filter((item) => item.group !== extra.group)
            })
          "
        >
          {{ extra.group }}
        </el-tag>
      </div>
      <div v-if="hasAssets" class="target-range__required">
        <el-checkbox
          v-if="row.kind === 'assets' && row.ids.length"
          :disabled="disabled"
          :model-value="!!row.required"
          :title="$t('OpsInventory.RequiredHelp')"
          :aria-label="$t('OpsInventory.RequiredAsset') + ' ' + assetLabel(row)"
          @change="update(index, { required: $event })"
        >
          <span>{{ $t('OpsInventory.RequiredAsset') }}</span>
        </el-checkbox>
      </div>
      <div v-if="!disabled" class="target-range__actions">
        <el-button
          v-if="movable.length > 1 && (!inventory || row.kind !== 'assets')"
          link
          :aria-label="$t('OpsVariableSet.MoveUp')"
          :disabled="index === movable[0]"
          @click="move(index, -1)"
        >
          <i class="fa fa-arrow-up" />
        </el-button>
        <el-button
          v-if="movable.length > 1 && (!inventory || row.kind !== 'assets')"
          link
          :aria-label="$t('OpsVariableSet.MoveDown')"
          :disabled="index === movable.at(-1)"
          @click="move(index, 1)"
        >
          <i class="fa fa-arrow-down" />
        </el-button>
        <el-button link :aria-label="$t('Delete')" @click="remove(index)">
          <i class="fa fa-trash-o" />
        </el-button>
      </div>
      <div v-if="rowError(row, index)" class="target-range__error">{{ rowError(row, index) }}</div>
    </div>
    <el-pagination
      v-if="inventory && modelValue.length > pageSize"
      v-model:current-page="page"
      class="target-ranges__pages"
      size="small"
      layout="total, prev, pager, next"
      :pager-count="5"
      :page-size="pageSize"
      :total="modelValue.length"
    />
    <div class="target-ranges__toolbar">
      <div v-if="inventory && !disabled" class="target-ranges__add">
        <el-button @click="selecting = true"
          ><i class="fa fa-plus" /> {{ $t('AddAsset') }}</el-button
        >
        <el-button :disabled="movable.length >= maxRows" @click="add('nodes')">
          <i class="fa fa-plus" /> {{ $t('AddNode') }}
        </el-button>
        <el-button :disabled="movable.length >= maxRows" @click="add('labels')">
          <i class="fa fa-plus" /> {{ $t('OpsInventory.AddTags') }}
        </el-button>
        <el-button
          link
          type="primary"
          :disabled="movable.length >= maxRows"
          @click="add('selector')"
        >
          {{ $t('OpsInventory.AdvancedFilter') }}
        </el-button>
      </div>
      <el-button v-else-if="!disabled" :disabled="modelValue.length >= maxRows" @click="add()">
        <i class="fa fa-plus" />
        {{ overrides ? $t('OpsInventory.AddRange') : $t('OpsInventory.AddTarget') }}
      </el-button>
      <el-switch
        v-if="!overrides"
        :model-value="grouped"
        :disabled="disabled"
        :active-text="$t('OpsInventory.EnableGroups')"
        @change="$emit('toggle-groups', $event)"
      />
    </div>
    <component
      v-if="selecting"
      :is="isTeam ? 'ResourceSelectDialog' : 'UserAssetSelectDialog'"
      v-model:visible="selecting"
      v-bind="isTeam ? poolProps : {}"
      :title="$t('AddAsset')"
      :can-select="canSelect"
      @cancel="selecting = false"
      @confirm="addAssets"
    />
    <div v-if="inventory && movable.length" class="target-ranges__help">
      {{ $t('OpsInventory.DynamicHelp') }}
    </div>
    <div v-if="hasAssets && modelValue.some((row) => row.required)" class="target-ranges__help">
      {{ $t('OpsInventory.RequiredHelp') }}
    </div>
    <div v-if="showHelp" class="target-ranges__help">
      {{
        overrides
          ? $t('OpsInventory.OverrideHelp')
          : inventory
            ? $t('OpsInventory.InventoryRangeHelp')
            : $t('OpsInventory.RangeHelp')
      }}
    </div>
    <div v-if="grouped" class="target-ranges__help">{{ $t('OpsInventory.GroupHint') }}</div>
    <div v-if="errors.ranges" class="target-range__error">{{ errors.ranges }}</div>
  </div>
</template>
<script>
import { groupNameError, MAX_GROUPS, SELECTOR_KEYS, idOf, refName } from '@/utils/jms/targets'
import UserAssetSelectDialog from '@/components/Apps/GrantedAssets/UserAssetSelectDialog.vue'
import ResourceSelectDialog from '@/components/Form/FormFields/ResourceSelect/dialog.vue'
import { poolAssetSelectProps } from '@/views/ops/Workspace/poolAssets'
import TargetPicker from './TargetPicker.vue'
import { appendAssets, groupSuggestion, newTarget } from './targetRows'

export default {
  name: 'TargetRanges',
  components: { TargetPicker, UserAssetSelectDialog, ResourceSelectDialog },
  props: {
    modelValue: { type: Array, default: () => [] },
    refs: { type: Object, default: () => ({}) },
    errors: { type: Object, default: () => ({}) },
    paths: { type: Array, default: () => [] },
    groups: { type: Array, default: () => [] },
    grouped: Boolean,
    disabled: Boolean,
    inventory: Boolean,
    resolvedAccounts: { type: Object, default: () => ({}) },
    defaultAccount: { type: String, default: '' },
    overrides: Boolean
  },
  emits: ['update:modelValue', 'change', 'input', 'toggle-groups'],
  data() {
    return {
      selecting: false,
      page: 1,
      pageSize: 10,
      keys: [],
      nextKey: 0,
      maxRows: MAX_GROUPS,
      selectorKeys: SELECTOR_KEYS,
      names: new Map(),
      kinds: this.overrides
        ? ['assets', 'nodes', 'labels']
        : ['assets', 'nodes', 'labels', 'selector'],
      labels: {
        assets: this.$t('Assets'),
        nodes: this.$t('Nodes'),
        labels: this.$t('Tags'),
        platforms: this.$t('Platform'),
        selector: this.$t('OpsInventory.AdvancedFilter')
      }
    }
  },
  computed: {
    isTeam() {
      return this.$store.getters['opsWorkspace/perms'].isTeam
    },
    poolProps() {
      return poolAssetSelectProps(this.$t)
    },
    hasAssets() {
      return this.inventory && this.selectedAssets.size > 0
    },
    selectedAssets() {
      return new Set(
        this.modelValue.filter((row) => row.kind === 'assets').flatMap((row) => row.ids)
      )
    },
    visibleRows() {
      const start = this.inventory ? (this.page - 1) * this.pageSize : 0
      const rows = this.inventory
        ? this.modelValue.slice(start, start + this.pageSize)
        : this.modelValue
      return rows.map((row, i) => ({ row, index: start + i }))
    },
    movable() {
      return this.modelValue.flatMap((row, index) =>
        this.inventory && row.kind === 'assets' ? [] : [index]
      )
    },
    hasRangeAccounts() {
      return this.movable.some((index) => this.modelValue[index].account?.trim())
    },
    accountPlaceholder() {
      if (this.overrides) return this.$t('Username')
      const account = this.defaultAccount.trim()
      return this.inventory && account
        ? this.$t('OpsInventory.DefaultAccountPlaceholder', { account })
        : this.$t('OpsInventory.OptionalAccount')
    },
    showHelp() {
      return !this.inventory || this.movable.length > 0
    }
  },
  watch: {
    'modelValue.length': {
      immediate: true,
      handler(length) {
        if (this.inventory) {
          this.page = Math.max(1, Math.min(this.page, Math.ceil(length / this.pageSize)))
          return
        }
        while (this.keys.length < length) this.keys.push(++this.nextKey)
        this.keys.length = length
      }
    }
  },
  methods: {
    accountHint(row) {
      if (!this.inventory || row.kind !== 'assets' || !this.hasRangeAccounts || row.account) {
        return this.accountPlaceholder
      }
      // A truncated or pending preview cannot tell us which rules matched this asset.
      const account = this.resolvedAccounts[row.ids[0]]
      if (!account) return this.$t('OpsInventory.OptionalAccount')
      if (account === this.defaultAccount.trim()) return this.accountPlaceholder
      return this.$t('OpsInventory.RangeAccountPlaceholder', { account })
    },
    canSelect(asset) {
      return !this.selectedAssets.has(idOf(asset))
    },
    addAssets(ids, resources) {
      this.selecting = false
      const rows = appendAssets(this.modelValue, ids, resources)
      if (rows === this.modelValue) return
      this.page = Math.floor(this.modelValue.length / this.pageSize) + 1
      this.emitRows(rows)
    },
    assetLabel(row) {
      const id = row.ids[0]
      if (!id) return this.$t('OpsInventory.EmptyGroup')
      if (!row.assetName) return refName(this.refs, 'assets', id)
      return row.address && row.assetName !== row.address
        ? row.assetName + ' (' + row.address + ')'
        : row.assetName
    },
    remember(kind, options) {
      for (const option of options || []) this.names.set(kind + ':' + option.value, option.label)
    },
    suggest(row, query, done) {
      const suggestions = new Set()
      for (const kind of ['nodes', 'labels']) {
        const ids = row.kind === 'selector' ? row.selector[kind] : row.kind === kind ? row.ids : []
        for (const id of ids || []) {
          const label = this.names.get(kind + ':' + id) || this.refs[kind]?.[id]?.name
          if (!label) continue
          const base = groupSuggestion(label) || (kind === 'nodes' ? 'node' : 'label')
          let name = base
          for (let i = 2; suggestions.has(name) || this.groups.includes(name); i++) {
            const suffix = '_' + i
            name = base.slice(0, 64 - suffix.length) + suffix
          }
          suggestions.add(name)
        }
      }
      for (const name of this.groups) if (!groupNameError(name)) suggestions.add(name)
      done(
        [...suggestions]
          .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
          .map((value) => ({ value }))
      )
    },
    rowError(row, index) {
      const name = this.grouped && row.group.trim()
      if (name) {
        const error = groupNameError(name)
        if (error) return this.$t(`OpsInventory.GroupNameErrors.${error}`)
        const path = 'groups.' + this.groups.indexOf(name)
        if (this.errors[path + '.name'] || this.errors[path]) {
          return this.errors[path + '.name'] || this.errors[path]
        }
      }
      const path = this.paths[index] ?? 'ranges.' + index
      if (!path) return ''
      return (
        this.errors[path] ||
        SELECTOR_KEYS.map((kind) => this.errors[path + '.' + kind]).find(Boolean)
      )
    },
    changeKind(index, kind) {
      const row = this.modelValue[index]
      if (this.overrides) return this.update(index, { kind, ids: [] })
      const selector =
        kind === 'selector' && SELECTOR_KEYS.includes(row.kind) ? { [row.kind]: row.ids } : {}
      this.update(index, { kind, ids: row.selector[kind] || [], selector })
    },
    emitRows(rows) {
      this.$emit('update:modelValue', rows)
      this.$emit('change', rows)
    },
    update(index, patch) {
      const rows = [...this.modelValue]
      rows[index] = { ...rows[index], ...patch }
      this.emitRows(rows)
    },
    add(kind = 'assets') {
      if (this.inventory) this.page = Math.floor(this.modelValue.length / this.pageSize) + 1
      this.emitRows([
        ...this.modelValue,
        this.overrides ? { kind, ids: [], account: '' } : newTarget({ kind })
      ])
    },
    remove(index) {
      this.keys.splice(index, 1)
      this.emitRows(this.modelValue.filter((_, i) => i !== index))
    },
    move(index, offset) {
      const rows = [...this.modelValue]
      const to = this.movable[this.movable.indexOf(index) + offset]
      if (to === undefined) return
      ;[rows[index], rows[to]] = [rows[to], rows[index]]
      if (this.inventory) this.page = Math.floor(to / this.pageSize) + 1
      else this.keys.splice(to, 0, this.keys.splice(index, 1)[0])
      this.emitRows(rows)
    }
  }
}
</script>

<style lang="scss" scoped>
.target-ranges {
  width: 100%;
  min-width: 0;
  container-type: inline-size;
  --target-columns: minmax(105px, 16%) minmax(0, 1fr) minmax(126px, 21%) 76px;
  &.has-groups {
    --target-columns: minmax(104px, 15%) minmax(0, 1fr) minmax(120px, 17%) minmax(120px, 18%) 76px;
  }
  &.has-assets {
    --target-columns: minmax(78px, 12%) minmax(0, 1fr) minmax(126px, 21%) max(70px, 11%) 76px;
    &.has-groups {
      --target-columns: minmax(78px, 12%) minmax(0, 1fr) minmax(120px, 17%) minmax(120px, 18%)
        max(70px, 11%) 76px;
    }
  }
}
.target-range__required {
  text-align: center;
  overflow-wrap: anywhere;
  :deep(.el-checkbox) {
    height: 30px;
  }
  :deep(.el-checkbox__label) {
    display: none;
  }
}
.target-ranges__pages {
  justify-content: flex-end;
  margin: 12px 0;
  flex-wrap: wrap;
}
.target-ranges__add {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  .el-button + .el-button {
    margin-left: 0;
  }
}
.target-range__type,
.target-range__asset {
  line-height: 30px;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.target-range__type {
  color: var(--el-text-color-regular);
}
.target-range__groups {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  :deep(.el-autocomplete) {
    width: 100%;
  }
}
.target-ranges__toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.target-range {
  display: grid;
  grid-template-columns: var(--target-columns);
  gap: 8px;
  align-items: start;
  margin-bottom: 8px;
  > * {
    min-width: 0;
  }
  &--header {
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 20px;
  }
}
.target-range__criterion {
  display: grid;
  grid-template-columns: minmax(42px, 23%) minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  font-size: 12px;
  + .target-range__criterion {
    margin-top: 6px;
  }
}
.target-range__actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  min-height: 30px;
  .el-button + .el-button {
    margin-left: 4px;
  }
}
.target-ranges__help,
.target-range__error {
  margin-top: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}
.target-range__error {
  grid-column: 1 / -1;
  color: var(--el-color-danger);
}
@container (max-width: 700px) {
  .target-range {
    grid-template-columns: minmax(106px, 34%) minmax(0, 1fr) auto;
    border-bottom: 1px solid var(--el-border-color-lighter);
    padding-bottom: 10px;
    margin-bottom: 10px;
  }
  .target-range--header {
    display: none;
  }
  .target-range__required {
    text-align: left;
    &:empty {
      display: none;
    }
    :deep(.el-checkbox__label) {
      display: inline;
    }
  }
  .target-range__picker {
    grid-column: 2 / -1;
  }
  .target-range__actions {
    grid-column: -2 / -1;
  }
}
@container (max-width: 420px) {
  .target-range {
    grid-template-columns: minmax(0, 1fr) auto;
    > * {
      grid-column: 1 / -1;
    }
    .target-range__actions {
      grid-row: 1;
      grid-column: 2;
    }
    > :first-child {
      grid-column: 1;
    }
  }
}
</style>
