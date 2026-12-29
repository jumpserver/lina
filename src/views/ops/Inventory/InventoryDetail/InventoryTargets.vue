<template>
  <div v-loading="saving" class="inventory-targets">
    <template v-if="canEdit">
      <ExecutionTargetPicker
        :saving="saving"
        :exclude-ids="allRows.map((row) => row.ids[0])"
        @confirm="stage"
      />
      <div v-if="additions.length" class="inventory-targets__changes">
        <TargetStatusTabs
          v-model="onlyPending"
          :total="allRows.length"
          :pending="pendingRows.length"
          @update:model-value="page = 1"
        />
        <span>{{
          $t('OpsInventory.TargetProgress', {
            count: additions.length - missing,
            total: additions.length
          })
        }}</span>
        <span v-if="checkFailed" class="inventory-targets__warning">{{
          $t('OpsInventory.AccountCheckFailed')
        }}</span>
        <el-button @click="discard()">{{ $t('Cancel') }}</el-button>
        <el-button type="primary" :disabled="!!missing || saving" @click="save">{{
          $t('Save')
        }}</el-button>
      </div>
      <p>{{ $t('OpsInventory.DraftTargetsHelp') }}</p>
    </template>
    <el-table :data="pageRows" size="small">
      <el-table-column :label="$t('Asset')" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ label(row) }}</template>
      </el-table-column>
      <el-table-column :label="$t('OpsInventory.ExecutionAccount')" min-width="120">
        <template #default="{ row }">
          <ExecutionAccountSelect
            v-if="row.pending"
            :key="row.id"
            v-model="row.account"
            :asset-id="row.id"
            :disabled="saving"
            :unavailable="unavailable.has(row.id)"
          />
          <span v-else>{{ row.account }}</span>
        </template>
      </el-table-column>
      <el-table-column
        v-if="state.grouped"
        :label="$t('OpsInventory.Groups')"
        min-width="85"
        show-overflow-tooltip
      >
        <template #default="{ row }">{{
          [row.group, ...row.extraGroups.map((item) => item.group)].filter(Boolean).join(', ')
        }}</template>
      </el-table-column>
      <el-table-column v-if="canEdit" width="60" align="right">
        <template #default="{ row }">
          <el-button v-if="row.pending" link type="danger" @click="discard(row)">{{
            $t('Remove')
          }}</el-button>
          <el-button
            v-else
            link
            type="danger"
            :disabled="rows.length <= 1 || !!additions.length"
            @click="remove(row)"
            >{{ $t('Remove') }}</el-button
          >
        </template>
      </el-table-column>
    </el-table>
    <el-pagination
      v-if="filteredRows.length > size"
      v-model:current-page="page"
      size="small"
      :page-size="size"
      :total="filteredRows.length"
      :pager-count="5"
      layout="total, prev, pager, next"
    />
  </div>
</template>

<script>
import { INVENTORIES_URL, refName } from '@/utils/jms/targets'
import ExecutionAccountSelect from '@/views/ops/ExecutionTargets/ExecutionAccountSelect.vue'
import TargetStatusTabs from '@/views/ops/ExecutionTargets/TargetStatusTabs.vue'
import ExecutionTargetPicker from '@/views/ops/ExecutionTargets/index.vue'
import { watchAccounts } from '@/views/ops/ExecutionTargets/accountCheck'
import { targetState } from '../components/targetRows'

export default {
  name: 'InventoryTargets',
  components: { ExecutionTargetPicker, ExecutionAccountSelect, TargetStatusTabs },
  inject: ['opsReloadObject', 'opsRevisionCanEdit'],
  props: { object: { type: Object, required: true } },
  data() {
    return {
      page: 1,
      size: 10,
      saving: false,
      additions: [],
      onlyPending: false,
      unavailable: new Set(),
      checkFailed: false,
      snapshot: null
    }
  },
  computed: {
    url() {
      return INVENTORIES_URL + this.object.id + '/'
    },
    canEdit() {
      return this.opsRevisionCanEdit()
    },
    source() {
      return this.snapshot || this.object
    },
    state() {
      return targetState(this.source.definition, true)
    },
    rows() {
      return this.state.rows.filter((row) => row.kind === 'assets' && row.ids.length)
    },
    allRows() {
      return [...this.additions, ...this.rows]
    },
    missing() {
      return this.additions.filter(this.needsAccount).length
    },
    pendingRows() {
      return this.additions.filter((row) => this.needsAccount(row) || this.unavailable.has(row.id))
    },
    filteredRows() {
      return this.onlyPending ? this.pendingRows : this.allRows
    },
    pageRows() {
      return this.filteredRows.slice((this.page - 1) * this.size, this.page * this.size)
    }
  },
  watch: {
    'pendingRows.length'(length, previous) {
      if (length && previous) return
      this.onlyPending = length > 0
      this.page = 1
    },
    'filteredRows.length'(length) {
      this.page = Math.min(this.page, Math.ceil(length / this.size) || 1)
    },
    'object.definition': {
      immediate: true,
      async handler(definition) {
        this.snapshot = null
        const summary = this.object.summary || {}
        if (!definition?.default_account && !summary.nodes && !summary.selectors) return
        const snapshot = await this.$axios.get(this.url, { params: { static: true } })
        if (this.object.definition === definition) this.snapshot = snapshot
      }
    }
  },
  mounted() {
    watchAccounts(
      this.$axios,
      () =>
        this.additions
          .filter((row) => row.account.trim())
          .map((row) => ({ id: row.ids[0], account: row.account.trim() })),
      (unavailable, failed) => {
        this.unavailable = unavailable
        this.checkFailed = failed
      }
    )
  },
  methods: {
    label(row) {
      if (row.pending) {
        return row.address && row.address !== row.name
          ? row.name + ' (' + row.address + ')'
          : row.name
      }
      return refName(this.source.refs || {}, 'assets', row.ids[0])
    },
    needsAccount(row) {
      return !row.account.trim() || /[,\n\r\0]/.test(row.account)
    },
    stage(targets) {
      const rows = targets.map((asset) => ({
        ...asset,
        ids: [asset.id],
        pending: true,
        extraGroups: []
      }))
      this.additions = [...rows, ...this.additions]
      this.onlyPending = this.pendingRows.length > 0
      this.page = 1
    },
    discard(row) {
      this.additions = row ? this.additions.filter((item) => item.id !== row.id) : []
    },
    save() {
      if (!this.additions.length || this.missing) return
      return this.change({
        add: this.additions.map(({ id, account }) => ({ id, account: account.trim() }))
      })
    },
    async remove(row) {
      try {
        await this.$confirm(
          this.$t('OpsInventory.RemoveTarget', { asset: this.label(row) }),
          this.$t('Remove'),
          { type: 'warning' }
        )
      } catch {
        return
      }
      return this.change({ remove: row.ids })
    },
    async change(data) {
      if (this.saving || !this.canEdit) return
      this.saving = true
      try {
        await this.$axios.post(this.url + 'targets/', data)
        if (data.add) this.discard()
        await this.opsReloadObject()
        if (data.add) this.page = Math.max(1, Math.ceil(this.rows.length / this.size))
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.inventory-targets__changes {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  > :first-child {
    margin-right: auto;
  }
  .el-button {
    margin-left: 0;
  }
}
.inventory-targets__warning {
  color: var(--el-color-warning);
}
.inventory-targets p {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin: 8px 0 12px;
}
.el-pagination {
  margin-top: 12px;
  justify-content: flex-end;
}
</style>
