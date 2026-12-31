<template>
  <QuickTargetPanel
    class="quick-assets"
    :empty="!inventory && !modelValue.length"
    :count="inventory ? inventory.assets.length : modelValue.length"
  >
    <template #icon><Monitor /></template>
    <template #picker>
      <ExecutionTargetPicker
        v-show="!inventory"
        compact
        :saving="disabled || refreshing"
        :quick-action="action"
        :exclude-ids="ids"
        :button-label="$t('AddAsset')"
        @resolving="$emit('resolving', $event)"
        @confirm="add"
      />
    </template>
    <template v-if="!inventory && modelValue.length">
      <el-input
        v-if="modelValue.length > 10 || query"
        v-model="query"
        class="asset-search"
        :placeholder="$t('OpsInventory.SearchTargets')"
        :aria-label="$t('OpsInventory.SearchTargets')"
        clearable
      >
        <template #prefix
          ><el-icon><Search /></el-icon
        ></template>
      </el-input>
      <div class="selection-bar">
        <el-checkbox
          :model-value="!!filtered.length && checkedInFilter.size === filtered.length"
          :indeterminate="checkedInFilter.size > 0 && checkedInFilter.size < filtered.length"
          :disabled="disabled || !filtered.length"
          :aria-label="$t('SelectAll')"
          @change="toggleFiltered"
        >
          {{ $t('SelectAll') }}
          <span class="selection-count">{{ checkedInFilter.size }}/{{ filtered.length }}</span>
        </el-checkbox>
        <el-button
          link
          class="remove-selected"
          :disabled="disabled || !checkedInFilter.size"
          :aria-label="$t('ResourceSelectRemoveSelected', { count: checkedInFilter.size })"
          @click="remove(checkedInFilter)"
        >
          {{ $t('RemoveSelected') }}
        </el-button>
        <div v-if="pendingInFilter.size || onlyPending" class="pending-actions">
          <el-button
            link
            class="pending-filter"
            :aria-pressed="onlyPending"
            @click="onlyPending = !onlyPending"
          >
            {{ $t('Pending') }}
            <el-icon v-if="onlyPending"><Close /></el-icon>
            <span v-else>{{ pendingInFilter.size }}</span>
          </el-button>
          <el-tooltip
            v-if="pendingInFilter.size"
            :disabled="$hideButtonTooltips"
            :content="$t('OpsJobConsole.ClearPending', { count: pendingInFilter.size })"
          >
            <el-button
              link
              class="clear-pending"
              :disabled="disabled || refreshing || failed"
              :aria-label="$t('OpsJobConsole.ClearPending', { count: pendingInFilter.size })"
              @click="remove(pendingInFilter)"
              >{{ $t('Clear') }}</el-button
            >
          </el-tooltip>
        </div>
      </div>
      <div v-if="failed" class="warning" role="alert">
        {{ $t('OpsInventory.AccountCheckFailed') }}
        <el-button link type="primary" :disabled="disabled" @click="refresh">{{
          $t('Retry')
        }}</el-button>
      </div>
      <ul ref="list" class="asset-rows">
        <li v-for="row in visible" :key="row.id" :class="{ pending: pending.has(row.id) }">
          <el-checkbox
            :model-value="row.checked"
            :disabled="disabled"
            :aria-label="row.name"
            @change="update(row, { checked: $event })"
          >
            <span class="name" :title="row.name">{{ row.name }}</span>
            <small v-if="row.address && row.address !== row.name" :title="row.address">{{
              row.address
            }}</small>
          </el-checkbox>
          <el-tooltip
            :content="$t('OpsJobConsole.SwitchAccount') + ' · ' + accountTitle(row)"
            :disabled="$hideButtonTooltips || disabled || refreshing || failed"
          >
            <button
              type="button"
              class="switch-account"
              :disabled="disabled || refreshing || failed"
              :aria-label="
                $t('OpsJobConsole.SwitchAccount') + ' · ' + row.name + ' · ' + accountTitle(row)
              "
              @click="editing = row"
            >
              <el-icon v-if="row.account && pending.has(row.id)"><Warning /></el-icon>
              <span class="account">{{ row.account || $t('SelectAccount') }}</span>
              <el-icon><Switch /></el-icon>
            </button>
          </el-tooltip>
        </li>
        <li v-if="!visible.length" class="no-results">{{ $t('NoData') }}</li>
      </ul>
      <el-pagination
        v-if="filtered.length > pageSize"
        v-model:current-page="page"
        size="small"
        :page-size="pageSize"
        :total="filtered.length"
        :pager-count="5"
        layout="prev, pager, next"
      />
    </template>
    <slot />
    <el-dropdown
      v-if="!inventory && !modelValue.length && recent.length"
      class="recent-picker"
      trigger="click"
      :disabled="disabled || refreshing"
      @command="restore"
    >
      <el-button link icon="Clock" :loading="refreshing" :disabled="disabled">
        {{ $t('OpsJobConsole.RecentSelections') }}
        <el-icon><ArrowDown /></el-icon>
      </el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="(group, index) in recent" :key="index" :command="group">
            <span class="recent-group">
              <span class="text-overflow">{{
                group
                  .slice(0, 3)
                  .map((row) => row.name)
                  .join(', ')
              }}</span>
              <small>{{ $t('OpsInventory.AssetsCount', { count: group.length }) }}</small>
              <small class="text-overflow">{{
                [...new Set(group.map((row) => row.account || $t('SelectAccount')))].join(', ')
              }}</small>
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <footer v-if="inventory" class="direct-switch">
      <el-button text icon="Switch" :disabled="disabled" @click="$emit('direct')">
        {{ $t('OpsInventory.InlineTargets') }}
      </el-button>
    </footer>
    <Dialog
      v-if="editing"
      visible
      :title="$t('OpsJobConsole.SwitchAccount') + ' · ' + editing.name"
      width="400px"
      top="15vh"
      :show-buttons="false"
      @update:visible="editing = null"
    >
      <div class="account-choices">
        <el-input
          v-if="choices.length > 10"
          v-model="accountQuery"
          clearable
          :placeholder="$t('Search')"
          :aria-label="$t('Search')"
        />
        <button
          v-for="name in matchingChoices"
          :key="name"
          type="button"
          :aria-pressed="name === editing.account"
          :disabled="disabled"
          @click="choose(name)"
        >
          {{ name }} <el-icon v-if="name === editing.account"><Check /></el-icon>
        </button>
        <span v-if="!matchingChoices.length">{{ $t('NoAccountFound') }}</span>
      </div>
    </Dialog>
  </QuickTargetPanel>
</template>

<script>
import { recentSelections, rememberSelection, selectionKey } from './recent'
import Dialog from '@/components/Dialog'
import QuickTargetPanel from './QuickTargetPanel.vue'
import ExecutionTargetPicker from '../ExecutionTargets/index.vue'

export default {
  name: 'QuickAssetList',
  components: { Dialog, ExecutionTargetPicker, QuickTargetPanel },
  props: {
    modelValue: { type: Array, required: true },
    inventory: { type: Object, default: null },
    action: { type: String, required: true },
    disabled: Boolean
  },
  emits: ['update:modelValue', 'resolving', 'direct'],
  data() {
    return {
      recent: [],
      options: {},
      request: null,
      failed: false,
      editing: null,
      accountQuery: '',
      query: '',
      onlyPending: false,
      page: 1,
      pageSize: 25
    }
  },
  computed: {
    historyKey() {
      const scope = this.$store?.state?.opsWorkspace
      return selectionKey(this.$store?.getters.currentUser?.id, scope?.orgId, scope?.currentRef)
    },
    refreshing() {
      return !!this.request
    },
    ids() {
      return this.modelValue.map((row) => row.id)
    },
    pending() {
      return new Set(
        this.modelValue
          .filter((row) => !row.account || !this.options[row.id]?.includes(row.account))
          .map((row) => row.id)
      )
    },
    filtered() {
      const query = this.query.trim().toLowerCase()
      return this.modelValue.filter(
        (row) =>
          (!this.onlyPending || this.pending.has(row.id)) &&
          (!query ||
            [row.name, row.address, row.account].some((value) =>
              value?.toLowerCase().includes(query)
            ))
      )
    },
    checkedInFilter() {
      return new Set(this.filtered.filter((row) => row.checked).map((row) => row.id))
    },
    pendingInFilter() {
      return new Set(this.filtered.filter((row) => this.pending.has(row.id)).map((row) => row.id))
    },
    visible() {
      return this.filtered.slice((this.page - 1) * this.pageSize, this.page * this.pageSize)
    },
    choices() {
      return this.options[this.editing?.id] || []
    },
    matchingChoices() {
      const query = this.accountQuery.trim().toLowerCase()
      return this.choices.filter((name) => name.toLowerCase().includes(query))
    }
  },
  watch: {
    historyKey: {
      immediate: true,
      handler(key) {
        this.recent = recentSelections(key)
      }
    },
    action: 'refresh',
    query: 'firstPage',
    onlyPending: 'firstPage',
    'pending.size'(count) {
      if (!count) this.onlyPending = false
    },
    'filtered.length'(count) {
      this.page = Math.max(1, Math.min(this.page, Math.ceil(count / this.pageSize)))
    },
    page() {
      if (this.$refs.list) this.$refs.list.scrollTop = 0
    },
    editing() {
      this.accountQuery = ''
    }
  },
  beforeUnmount() {
    this.request?.abort()
  },
  methods: {
    saveSelection(rows) {
      this.recent = rememberSelection(this.historyKey, rows)
      this.$emit('update:modelValue', rows)
    },
    async restore(group) {
      if (
        this.disabled ||
        this.refreshing ||
        this.inventory ||
        this.modelValue.length ||
        !this.recent.includes(group)
      ) {
        return
      }
      const key = this.historyKey
      const controller = new AbortController()
      this.request = controller
      this.$emit('resolving', true)
      try {
        const { refs, options } = await this.loadAccounts(
          group.map((row) => row.id),
          controller.signal
        )
        if (
          controller.signal.aborted ||
          key !== this.historyKey ||
          this.disabled ||
          this.inventory ||
          this.modelValue.length
        ) {
          return
        }
        const rows = group
          .filter((row) => refs[row.id])
          .map(({ id, account, checked }) => ({
            id,
            ...refs[id],
            checked,
            account: options[id]?.includes(account) ? account : ''
          }))
        if (rows.length < group.length) {
          this.$message.warning(this.$t('ExcludeAsset') + ' · ' + (group.length - rows.length))
        }
        if (rows.length) this.add(rows, options)
      } catch {
        if (!controller.signal.aborted && key === this.historyKey) {
          this.$message.error(this.$t('OpsInventory.AccountCheckFailed'))
        }
      } finally {
        if (this.request === controller) this.request = null
        this.$emit('resolving', false)
      }
    },
    loadAccounts(assets, signal) {
      return this.$axios.post(
        '/api/v1/ops/quick-accounts/',
        {
          assets,
          accounts: [],
          action: this.action
        },
        { signal, disableFlashErrorMsg: true }
      )
    },
    accountTitle(row) {
      if (!row.account) return this.$t('SelectAccount')
      return this.pending.has(row.id)
        ? row.account + ' · ' + this.$t('OpsInventory.AccountUnavailable')
        : row.account
    },
    firstPage() {
      this.page = 1
      if (this.$refs.list) this.$refs.list.scrollTop = 0
    },
    add(targets, options) {
      for (const { id } of targets) this.options[id] = options[id] || []
      this.query = ''
      this.onlyPending = false
      const nextPage = Math.floor(this.modelValue.length / this.pageSize) + 1
      this.saveSelection([...this.modelValue, ...targets.map((row) => ({ checked: true, ...row }))])
      this.$nextTick(() => {
        this.page = nextPage
      })
    },
    update(row, patch) {
      this.saveSelection(
        this.modelValue.map((item) => (item.id === row.id ? { ...item, ...patch } : item))
      )
    },
    toggleFiltered(checked) {
      const ids = new Set(this.filtered.map((row) => row.id))
      this.saveSelection(
        this.modelValue.map((row) => (ids.has(row.id) ? { ...row, checked } : row))
      )
    },
    choose(account) {
      if (!this.editing || this.disabled || !this.choices.includes(account)) return
      this.update(this.editing, { account })
      this.editing = null
    },
    remove(ids) {
      const rows = this.modelValue.filter((row) => !ids.has(row.id))
      for (const id of ids) delete this.options[id]
      if (!rows.length) {
        this.request?.abort()
        this.request = null
        this.failed = false
        this.query = ''
      }
      this.$emit('update:modelValue', rows)
    },
    async refresh() {
      this.request?.abort()
      this.request = null
      this.editing = null
      this.failed = false
      if (!this.ids.length) return
      const controller = new AbortController()
      this.request = controller
      try {
        // Keep the rows and their checked state intact while validating the new action.
        const { options } = await this.loadAccounts(this.ids, controller.signal)
        if (!controller.signal.aborted) this.options = options
      } catch {
        if (!controller.signal.aborted) this.failed = true
      } finally {
        if (this.request === controller) this.request = null
      }
    }
  }
}
</script>

<style scoped lang="scss">
.recent-picker {
  align-self: center;
  padding-bottom: 14px;
  .el-button {
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-regular);
    &:hover {
      color: var(--el-color-primary);
    }
  }
}
.recent-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 12px;
  width: min(240px, 70vw);
  padding: 4px 0;
  line-height: 20px;
  small {
    color: var(--el-text-color-secondary);
  }
  small:last-child {
    grid-column: 1 / -1;
  }
}
.target-picker {
  width: auto;
  margin: 0;
}
.direct-switch {
  flex: none;
  display: flex;
  justify-content: center;
  padding: 8px 14px;
  border-top: 1px solid var(--el-border-color-lighter);

  .el-button {
    height: 28px;
    font-size: 13px;
    font-weight: 400;
    color: var(--el-text-color-regular);
  }
}
.asset-search {
  margin: 12px 14px 0;
  width: auto;
}
.selection-bar,
.pending-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.selection-bar {
  margin: 0 14px;
  padding: 8px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  .el-checkbox {
    margin: 0;
  }
  :deep(.el-checkbox__label) {
    color: var(--el-text-color-regular);
    font-weight: 400;
  }
  .remove-selected {
    padding: 4px 2px;
    color: var(--el-text-color-regular);
    &:hover:not(.is-disabled) {
      color: var(--el-color-danger);
    }
    &.is-disabled {
      color: var(--el-text-color-disabled);
    }
  }
  .selection-count {
    margin-inline-start: 4px;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }
}
.pending-actions {
  margin-inline-start: auto;
  gap: 4px;
  .pending-filter {
    color: var(--el-color-warning-dark-2);
    padding: 4px 2px;
    border-radius: var(--list-corner-radius, 4px);
    :deep(.el-icon),
    span {
      margin-inline-start: 4px;
    }
    &:hover,
    &[aria-pressed='true'] {
      background: var(--el-color-warning-light-9);
    }
  }
  .clear-pending {
    margin: 0;
    padding: 0 0 0 8px;
    border-left: 1px solid var(--el-border-color);
    border-radius: 0;
    color: var(--el-text-color-secondary);
    &:not(.is-disabled):hover {
      color: var(--el-color-danger);
    }
  }
}
.asset-rows {
  flex: 1;
  min-height: 80px;
  overflow: auto;
  overflow-x: hidden;
  list-style: none;
  margin: 0;
  padding: 0 14px;
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) fit-content(46%);
    align-items: center;
    gap: 8px;
    padding: 11px 0;
    &:hover {
      background-color: var(--el-fill-color-lighter);
      box-shadow:
        14px 0 var(--el-fill-color-lighter),
        -14px 0 var(--el-fill-color-lighter);
    }
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .el-checkbox {
    margin: 0;
    min-width: 0;
    height: auto;
  }
  :deep(.el-checkbox__label) {
    min-width: 0;
    color: var(--el-text-color-primary);
  }
  .name,
  small,
  .account {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name {
    font-size: 13px;
    font-weight: 550;
  }
  small,
  .no-results {
    color: var(--el-text-color-secondary);
    font-weight: 400;
  }
  small {
    margin-top: 4px;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
  }
  .switch-account {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    min-height: 28px;
    padding: 4px;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    cursor: pointer;
    background: transparent;
    font-size: 12px;
    color: var(--el-text-color-regular);
    .el-icon {
      flex: none;
      font-size: 14px;
    }
    .el-icon:last-child {
      color: var(--el-text-color-secondary);
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }
    &:not(:disabled):is(:hover, :focus-visible) {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      .el-icon {
        color: inherit;
      }
    }
  }
  .pending .switch-account,
  .pending .switch-account .el-icon {
    color: var(--el-color-warning-dark-2);
  }
}
.warning {
  padding: 6px 14px;
  color: var(--el-color-warning);
  font-size: 12px;
}
.el-pagination {
  justify-content: center;
  padding: 8px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}
.account-choices {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 50dvh;
  overflow: auto;
  button {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px;
    cursor: pointer;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    color: var(--el-text-color-regular);
    background: transparent;
    text-align: start;
    overflow-wrap: anywhere;
    &:hover {
      background: var(--el-fill-color-light);
    }
    &[aria-pressed='true'] {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
  }
}
</style>
