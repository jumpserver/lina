<template>
  <ResourceSelect
    ref="picker"
    class="ops-pool-asset-picker"
    :value="selectedIds"
    v-bind="selectProps"
    :disabled="disabled"
    :before-confirm="onConfirm"
    summary-count-only
  >
    <template #trigger="{ open }">
      <SelectedAssetSidebar :assets="rows" :disabled="disabled" @add="open" @remove="removeAsset" />
    </template>
    <template #header-extra>
      <p class="ops-pool-asset-picker__note">{{ $t('OpsWorkspace.PoolAssetsHelp') }}</p>
    </template>
  </ResourceSelect>
</template>

<script>
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect/index.vue'
import SelectedAssetSidebar from '@/views/ops/Adhoc/components/SelectedAssetSidebar.vue'
import { poolAssetSelectProps } from '../poolAssets'

// Picks targets from the asset pool of the current team workspace (quick jobs, file transfer).
export default {
  name: 'WorkspacePoolAssetPicker',
  components: { ResourceSelect, SelectedAssetSidebar },
  props: {
    action: { type: String, default: 'execute' },
    disabled: { type: Boolean, default: false }
  },
  emits: ['change'],
  data() {
    return {
      rows: []
    }
  },
  computed: {
    selectProps() {
      return poolAssetSelectProps(this.$t, this.action)
    },
    selectedIds() {
      return this.rows.map((row) => row.id)
    }
  },
  deactivated() {
    this.$refs.picker?.closeDialog()
  },
  methods: {
    onConfirm(value, resources = []) {
      const rowsById = new Map(this.rows.map((row) => [row.id, row]))
      for (const row of resources) {
        const id = row.id ?? row.value
        rowsById.set(id, { ...row, id })
      }
      this.rows = value.map((id) => rowsById.get(id) || { id, name: id })
      this.emitChange()
    },
    removeAsset(row) {
      this.rows = this.rows.filter((item) => item.id !== row.id)
      this.emitChange()
    },
    emitChange() {
      this.$emit('change', [...this.selectedIds], this.rows)
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-pool-asset-picker {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.ops-pool-asset-picker__note {
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
}
</style>
