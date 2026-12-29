<template>
  <div v-loading="saving" class="inventory-targets">
    <template v-if="canEdit">
      <div class="target-tools">
        <ExecutionTargetPicker
          compact
          next-step
          :button-label="$t('AddAsset')"
          :saving="saving"
          :exclude-ids="existingIds"
          @confirm="stage"
        />
        <el-button icon="FolderOpened" :disabled="saving || !rows.length" @click="grouping = true">
          {{ $t('OpsInventory.ManageGroups') }}
        </el-button>
      </div>
      <InventoryGroups
        v-if="grouping"
        :title="object.name"
        :definition="source.definition"
        :assets="groupAssets"
        :saving="saving"
        @cancel="grouping = false"
        @save="change"
      />
      <InventoryTargetDialog
        v-if="additions"
        v-model="additions"
        :title="$t('AddAsset') + ' · ' + object.name"
        :exclude-ids="existingIds"
        :saving="saving"
        @cancel="discard"
        @confirm="save"
      />
      <p>{{ $t('OpsInventory.DraftTargetsHelp') }}</p>
    </template>
    <el-table :data="pageRows" size="small">
      <el-table-column :label="$t('Asset')" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ label(row) }}</template>
      </el-table-column>
      <el-table-column :label="$t('OpsInventory.ExecutionAccount')" min-width="120">
        <template #default="{ row }">
          <span>{{ row.account }}</span>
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
          <el-button
            link
            type="danger"
            :disabled="rows.length <= 1 || saving"
            @click="remove(row)"
            >{{ $t('Remove') }}</el-button
          >
        </template>
      </el-table-column>
    </el-table>
    <el-pagination
      v-if="rows.length > size"
      v-model:current-page="page"
      size="small"
      :page-size="size"
      :total="rows.length"
      :pager-count="5"
      layout="total, prev, pager, next"
    />
  </div>
</template>

<script>
import { INVENTORIES_URL, refName } from '@/utils/jms/targets'
import InventoryGroups from '../components/InventoryGroups.vue'
import InventoryTargetDialog from '../components/InventoryTargetDialog.vue'
import ExecutionTargetPicker from '@/views/ops/ExecutionTargets/index.vue'
import { appendAssets, targetState } from '../components/targetRows'

export default {
  name: 'InventoryTargets',
  components: { ExecutionTargetPicker, InventoryTargetDialog, InventoryGroups },
  inject: ['opsReloadObject', 'opsRevisionCanEdit'],
  props: { object: { type: Object, required: true } },
  data() {
    return {
      page: 1,
      size: 10,
      saving: false,
      grouping: false,
      additions: null,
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
    groupAssets() {
      return this.rows.map((row) => ({ value: row.ids[0], label: this.label(row) }))
    },
    existingIds() {
      return this.rows.map((row) => row.ids[0])
    },
    pageRows() {
      return this.rows.slice((this.page - 1) * this.size, this.page * this.size)
    }
  },
  watch: {
    'rows.length'(length) {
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
  methods: {
    label(row) {
      return refName(this.source.refs || {}, 'assets', row.ids[0])
    },
    stage(targets) {
      if (this.saving || !this.canEdit) return
      const existing = new Set(this.existingIds)
      const ids = targets.map((asset) => asset.id).filter((id) => !existing.has(id))
      if (!ids.length) return
      this.additions = appendAssets([], ids, targets)
    },
    discard() {
      if (!this.saving) this.additions = null
    },
    save() {
      if (!this.additions?.length) return
      return this.change({
        add: this.additions.map(({ ids, account }) => ({ id: ids[0], account: account.trim() }))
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
        if (data.add) this.additions = null
        if (data.groups) this.grouping = false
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
.target-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  .target-picker {
    width: auto;
    margin-bottom: 0;
  }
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
