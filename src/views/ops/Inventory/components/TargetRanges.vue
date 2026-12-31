<template>
  <div
    class="target-ranges"
    :class="{
      'has-groups': showGroups,
      'is-inventory': inventory,
      'is-compact-picker': compactPicker
    }"
  >
    <div v-if="inventory" class="target-ranges__controls">
      <ExecutionTargetPicker
        v-if="!disabled"
        labelled
        :compact="compactPicker"
        :exclude-ids="[...excludeIds, ...selectedAssets]"
        @confirm="addTargets"
      />
      <div v-if="modelValue.length" class="target-ranges__toolbar">
        <TargetStatusTabs
          v-model="onlyPending"
          :total="selectedAssets.length"
          :pending="pendingRows.size"
          @update:model-value="page = 1"
        />
        <el-input
          v-if="modelValue.length > pageSize || query"
          v-model="query"
          class="target-ranges__search"
          clearable
          :placeholder="$t('OpsInventory.SearchTargets')"
          @input="page = 1"
        >
          <template #prefix><i class="fa fa-search" /></template>
        </el-input>
        <span v-if="checkFailed" class="target-ranges__warning">{{
          $t('OpsInventory.AccountCheckFailed')
        }}</span>
      </div>
    </div>
    <div v-if="!overrides && modelValue.length" class="target-range target-range--header">
      <span v-if="!inventory">{{ $t('Type') }}</span>
      <span>{{ inventory ? $t('Asset') : $t('Target') }}</span>
      <span>{{ $t('OpsInventory.ExecutionAccount') }}</span>
      <span v-if="showGroups">{{ $t('OpsInventory.Groups') }}</span>
    </div>
    <div v-for="{ row, index } in visibleRows" :key="row.key ?? keys[index]" class="target-range">
      <el-select
        v-if="!inventory"
        :model-value="row.kind"
        :disabled="disabled"
        :aria-label="$t('OpsInventory.TargetSource')"
        @change="changeKind(index, $event)"
      >
        <el-option v-for="kind in kinds" :key="kind" :label="labels[kind]" :value="kind" />
      </el-select>
      <div class="target-range__picker">
        <div v-if="inventory" class="target-range__asset" :title="assetLabel(row)">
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
      <div class="target-range__account">
        <ExecutionAccountSelect
          v-if="inventory && row.ids.length"
          :asset-id="row.ids[0]"
          :model-value="row.account"
          :disabled="disabled"
          :unavailable="unavailable.has(row.ids[0])"
          @update:model-value="update(index, { account: $event })"
        />
        <el-input
          v-else-if="!inventory"
          :model-value="row.account"
          :aria-label="$t('OpsInventory.ExecutionAccount')"
          :placeholder="overrides ? $t('Username') : $t('OpsInventory.OptionalAccount')"
          :disabled="disabled"
          maxlength="128"
          @update:model-value="update(index, { account: $event })"
        />
      </div>
      <div v-if="showGroups" class="target-range__groups">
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
      <div v-if="!disabled" class="target-range__actions">
        <el-button
          v-if="!inventory && modelValue.length > 1"
          link
          :aria-label="$t('OpsVariableSet.MoveUp')"
          :disabled="index === 0"
          @click="move(index, -1)"
        >
          <i class="fa fa-arrow-up" />
        </el-button>
        <el-button
          v-if="!inventory && modelValue.length > 1"
          link
          :aria-label="$t('OpsVariableSet.MoveDown')"
          :disabled="index === modelValue.length - 1"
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
    <div v-if="inventory && modelValue.length && !filteredRows.length" class="target-ranges__help">
      {{ $t('NoData') }}
    </div>
    <el-pagination
      v-if="inventory && filteredRows.length > pageSize"
      v-model:current-page="page"
      class="target-ranges__pages"
      size="small"
      layout="prev, pager, next"
      :pager-count="5"
      :page-size="pageSize"
      :total="filteredRows.length"
    />
    <div v-if="!inventory" class="target-ranges__toolbar">
      <el-button v-if="!disabled" :disabled="modelValue.length >= maxRows" @click="add()">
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
    <div v-if="!inventory" class="target-ranges__help">
      {{ overrides ? $t('OpsInventory.OverrideHelp') : $t('OpsInventory.RangeHelp') }}
    </div>
    <div v-if="showGroups" class="target-ranges__help">{{ $t('OpsInventory.GroupHint') }}</div>
    <div v-if="errors.ranges" class="target-range__error">{{ errors.ranges }}</div>
  </div>
</template>
<script>
import { groupNameError, MAX_GROUPS, SELECTOR_KEYS, refName } from '@/utils/jms/targets'
import { watchAccounts } from '@/views/ops/ExecutionTargets/accountCheck'
import ExecutionAccountSelect from '@/views/ops/ExecutionTargets/ExecutionAccountSelect.vue'
import TargetStatusTabs from '@/views/ops/ExecutionTargets/TargetStatusTabs.vue'
import ExecutionTargetPicker from '@/views/ops/ExecutionTargets/index.vue'
import TargetPicker from './TargetPicker.vue'
import { appendAssets, groupSuggestion, newTarget } from './targetRows'

export default {
  name: 'TargetRanges',
  components: { TargetPicker, ExecutionTargetPicker, ExecutionAccountSelect, TargetStatusTabs },
  props: {
    modelValue: { type: Array, default: () => [] },
    refs: { type: Object, default: () => ({}) },
    errors: { type: Object, default: () => ({}) },
    paths: { type: Array, default: () => [] },
    groups: { type: Array, default: () => [] },
    grouped: Boolean,
    disabled: Boolean,
    inventory: Boolean,
    compactPicker: Boolean,
    showAllOnAdd: Boolean,
    excludeIds: { type: Array, default: () => [] },
    overrides: Boolean
  },
  emits: ['update:modelValue', 'change', 'input', 'toggle-groups', 'unavailable-change'],
  data() {
    return {
      query: '',
      onlyPending: false,
      unavailable: new Set(),
      checkFailed: false,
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
    showGroups() {
      return !this.inventory && this.grouped
    },
    selectedAssets() {
      return this.modelValue.filter((row) => row.kind === 'assets').flatMap((row) => row.ids)
    },
    pendingRows() {
      const pending = new Set()
      if (!this.inventory) return pending
      const checkRowErrors = this.grouped || Object.keys(this.errors).length > 0
      this.modelValue.forEach((row, index) => {
        if (
          row.ids.length &&
          (!row.account.trim() ||
            this.unavailable.has(row.ids[0]) ||
            (checkRowErrors && this.rowError(row, index)))
        ) {
          pending.add(index)
        }
      })
      return pending
    },
    filteredRows() {
      const rows = this.modelValue.map((row, index) => ({ row, index }))
      if (!this.inventory) return rows
      // Empty groups can carry variables in a copied inventory, but have no account to select.
      const targets = rows.filter(({ row }) => !row.emptyGroup)
      const query = this.query.trim().toLowerCase()
      if (!query && !this.onlyPending) return targets
      return targets.filter(({ row, index }) => {
        if (this.onlyPending && !this.pendingRows.has(index)) return false
        return (
          !query ||
          [this.assetLabel(row), row.account].some((text) => text.toLowerCase().includes(query))
        )
      })
    },
    visibleRows() {
      if (!this.inventory) return this.filteredRows
      const start = (this.page - 1) * this.pageSize
      return this.filteredRows.slice(start, start + this.pageSize)
    }
  },
  watch: {
    'filteredRows.length'(length) {
      if (!this.inventory) return
      this.page = Math.max(1, Math.min(this.page, Math.ceil(length / this.pageSize)))
    },
    'pendingRows.size': {
      immediate: true,
      handler(count, previous) {
        // Respect a manual switch to All while the user works through the same batch.
        if (count && (previous || this.showAllOnAdd)) return
        this.onlyPending = count > 0
        if (count) {
          this.query = ''
          this.page = 1
        }
      }
    },
    'modelValue.length': {
      immediate: true,
      handler(length) {
        if (this.inventory) return
        while (this.keys.length < length) this.keys.push(++this.nextKey)
        this.keys.length = length
      }
    }
  },
  mounted() {
    if (!this.inventory) return
    watchAccounts(
      this.$axios,
      () =>
        this.modelValue
          .filter((row) => row.kind === 'assets' && row.ids.length && row.account.trim())
          .map((row) => ({ id: row.ids[0], account: row.account.trim() })),
      (unavailable, failed) => {
        this.unavailable = unavailable
        this.checkFailed = failed
        this.$emit('unavailable-change', unavailable)
      }
    )
  },
  methods: {
    addTargets(targets) {
      const rows = appendAssets(
        this.modelValue,
        targets.map((asset) => asset.id),
        targets
      )
      if (rows === this.modelValue) return
      this.query = ''
      this.onlyPending =
        !this.showAllOnAdd &&
        (this.pendingRows.size > 0 ||
          rows.slice(this.modelValue.length).some((row) => !row.account.trim()))
      this.page = this.onlyPending ? 1 : Math.floor(this.modelValue.length / this.pageSize) + 1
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
    add() {
      const kind = 'assets'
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
      const to = index + offset
      if (to < 0 || to >= rows.length) return
      ;[rows[index], rows[to]] = [rows[to], rows[index]]
      this.keys.splice(to, 0, this.keys.splice(index, 1)[0])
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
  &:not(.is-compact-picker) {
    container-name: target-rules;
  }
  --target-columns: minmax(105px, 16%) minmax(0, 1fr) minmax(126px, 21%) 76px;
  &.has-groups {
    --target-columns: minmax(104px, 15%) minmax(0, 1fr) minmax(120px, 17%) minmax(120px, 18%) 76px;
  }
  &.is-inventory {
    .target-ranges__toolbar {
      margin-bottom: 12px;
    }
    .target-ranges__search {
      width: min(220px, 100%);
    }
    .target-range--header {
      background: var(--el-fill-color-light);
      padding-block: 6px;
    }
    .target-range {
      padding-inline: 8px;
    }
    --target-columns: minmax(0, 1fr) minmax(150px, 30%) 32px;
  }
}
.is-compact-picker {
  .target-ranges__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin-bottom: 12px;
    > .target-picker {
      width: auto;
      margin-bottom: 0;
    }
    > .target-ranges__toolbar {
      flex: 1 1 auto;
      margin-bottom: 0;
    }
  }
  .target-range:not(.target-range--header) {
    align-items: center;
    padding-block: 5px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    margin-bottom: 0;
  }
  .target-range--header {
    margin-bottom: 0;
  }
}
.target-ranges__warning {
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-warning);
}
.target-ranges__pages {
  justify-content: flex-end;
  margin: 12px 0;
  flex-wrap: wrap;
}
.target-range__asset {
  line-height: 30px;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
@container target-rules (max-width: 700px) {
  .target-range {
    grid-template-columns: minmax(106px, 34%) minmax(0, 1fr) auto;
    border-bottom: 1px solid var(--el-border-color-lighter);
    padding-bottom: 10px;
    margin-bottom: 10px;
  }
  .target-range--header {
    display: none;
  }
  .is-inventory .target-range__picker {
    grid-column: 1 / -2;
  }
  .is-inventory .target-range__actions {
    grid-row: 1;
    grid-column: -2 / -1;
  }
  .target-range__picker {
    grid-column: 2 / -1;
  }
  .target-range__actions {
    grid-column: -2 / -1;
  }
}
@container (max-width: 420px) {
  .target-range--header {
    display: none;
  }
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
