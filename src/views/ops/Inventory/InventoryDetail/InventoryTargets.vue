<template>
  <el-alert v-if="loadFailed" :title="$t('LoadFailed')" type="error" :closable="false" />
  <div v-else v-loading="saving || loading" class="inventory-targets">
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
        <el-button
          icon="FolderOpened"
          :disabled="saving || loading || (!rows.length && !groups.size)"
          @click="grouping = true"
        >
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
    <div v-if="groups.size" class="group-list" role="group" :aria-label="$t('OpsInventory.Groups')">
      <span class="group-label">{{ $t('OpsInventory.Groups') }}</span>
      <button type="button" :aria-pressed="selectedGroup === null" @click="selectedGroup = null">
        {{ $t('All') }} <span>{{ rows.length }}</span>
      </button>
      <button
        v-for="[name, members] in groups"
        :key="name"
        type="button"
        :aria-pressed="selectedGroup === name"
        @click="selectedGroup = selectedGroup === name ? null : name"
      >
        <span class="group-name" :title="name">@{{ name }}</span>
        <span>{{ members.length }}</span>
      </button>
    </div>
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
      selectedGroup: null,
      loading: false,
      loadFailed: false,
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
    groups() {
      const groups = new Map((this.source.definition?.groups || []).map(({ name }) => [name, []]))
      // A row can belong to multiple groups, including legacy range memberships.
      for (const row of this.rows) {
        for (const { group } of [row, ...row.extraGroups]) {
          if (!group) continue
          if (!groups.has(group)) groups.set(group, [])
          groups.get(group).push(row)
        }
      }
      return groups
    },
    filteredRows() {
      return this.groups.get(this.selectedGroup) || this.rows
    },
    groupAssets() {
      return this.rows.map((row) => ({ value: row.ids[0], label: this.label(row) }))
    },
    existingIds() {
      return this.rows.map((row) => row.ids[0])
    },
    pageRows() {
      return this.filteredRows.slice((this.page - 1) * this.size, this.page * this.size)
    }
  },
  watch: {
    groups(groups) {
      if (!groups.has(this.selectedGroup)) this.selectedGroup = null
    },
    selectedGroup() {
      this.page = 1
    },
    'filteredRows.length'(length) {
      this.page = Math.min(this.page, Math.ceil(length / this.size) || 1)
    },
    'object.definition': {
      immediate: true,
      async handler(definition, previous, onCleanup) {
        this.loading = false
        this.loadFailed = false
        this.snapshot = null
        const summary = this.object.summary || {}
        if (!definition?.default_account && !summary.nodes && !summary.selectors) return
        const request = new AbortController()
        onCleanup(() => request.abort())
        this.loading = true
        try {
          const snapshot = await this.$axios.get(this.url, {
            params: { static: true },
            signal: request.signal
          })
          if (!request.signal.aborted) this.snapshot = snapshot
        } catch {
          if (!request.signal.aborted) this.loadFailed = true
        } finally {
          if (!request.signal.aborted) this.loading = false
        }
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
        if (data.add) {
          this.selectedGroup = null
          this.additions = null
        }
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
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  .target-picker {
    width: auto;
    margin-bottom: 0;
  }
}
.group-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin: 10px 0;
  max-height: 160px;
  overflow: auto;

  .group-label {
    margin-right: 4px;
    color: var(--el-text-color-secondary);
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    padding: 5px 9px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-lighter);
    font: inherit;
    cursor: pointer;

    &:hover,
    &[aria-pressed='true'] {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary-light-5);
      background: var(--el-color-primary-light-9);
    }
  }

  .group-name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  span:last-child {
    font-size: 12px;
    opacity: 0.8;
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
