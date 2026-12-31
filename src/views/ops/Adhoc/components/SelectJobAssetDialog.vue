<template>
  <div class="asset-select">
    <SelectedAssetSidebar
      v-if="sidebar"
      :assets="selectAssetRows"
      :disabled="disabled"
      @add="handleClick"
      @remove="removeAsset"
    />
    <IBox v-else title="selectedAssets" class="asset-card" data-tooltip-boundary>
      <template #header>
        <div class="asset-card-header">
          <span class="asset-card-title"
            >{{ $t('selectedAssets') }} ({{ selectAssets.length }})</span
          >
          <el-button v-if="selectAssetRows.length" link @click="handleClick">
            {{ $t('pleaseSelectAssets') }}
          </el-button>
        </div>
      </template>
      <div
        v-if="!selectAssetRows.length"
        class="empty-assets"
        role="button"
        tabindex="0"
        :aria-label="$t('pleaseSelectAssets')"
        @click="handleClick()"
        @keydown.enter.prevent="handleClick()"
        @keydown.space.prevent="handleClick()"
      >
        <el-icon class="icon"><Plus /></el-icon>
        <span class="title">{{ $t('pleaseSelectAssets') }}</span>
        <span class="subtitle">{{ $t('clickToAdd') }}</span>
      </div>
      <el-auto-resizer v-else v-slot="{ height }" class="asset-list">
        <FixedSizeList
          :height="height"
          :item-size="30"
          :total="assetList.length"
          v-slot="{ index, style, item = assetList[index] }"
        >
          <div
            :key="item.key"
            :class="{ 'asset-group': item.assets }"
            class="asset-row"
            :style="[style, { '--depth': item.depth }]"
          >
            <template v-if="item.assets">
              <el-checkbox
                :aria-label="item.name"
                :indeterminate="item.checked > 0 && item.checked < item.assets.length"
                :model-value="item.checked === item.assets.length"
                @change="toggleAssets(item.assets, $event)"
              />
              <button
                type="button"
                class="group-title"
                :aria-expanded="item.expanded"
                @click="toggleGroup(item.key)"
              >
                <TreeChevron class="group-arrow" />
                <TreeFolderIcon v-if="item.node" :expanded="item.expanded" />
                <PlatformIcon v-else :src="getPlatformLogo(item.assets[0])" class="platform-icon" />
                <span :title="item.name" class="asset-name">{{ item.name }}</span>
                <span class="group-count">({{ item.checked }}/{{ item.assets.length }})</span>
              </button>
            </template>
            <el-checkbox
              v-else
              :model-value="selectedIds.has(item.asset.id)"
              @change="toggleAssets([item.asset], $event)"
            >
              <span :title="item.asset.name" class="asset-name">{{ item.asset.name }}</span>
            </el-checkbox>
            <el-button
              v-button-tooltip="item.node ? $t('QuickJobRemoveNode') : $t('Remove')"
              class="asset-remove"
              text
              type="danger"
              icon="Remove"
              :aria-label="(item.node ? $t('QuickJobRemoveNode') : $t('Remove')) + ' ' + item.name"
              @click="item.assets ? removeGroup(item) : removeAsset(item.asset)"
            />
          </div>
        </FixedSizeList>
      </el-auto-resizer>
    </IBox>

    <UserAssetSelectDialog
      v-if="dialogVisible"
      v-model:visible="dialogVisible"
      :base-url="baseUrl"
      :allow-nodes="allowNodes"
      :initial-rows="allowNodes ? selectAssetRows : undefined"
      :page-size="defaultPageSize"
      settings-cache-key="job-asset-select-dialog"
      :title="dialogTitle"
      :value="selectAssets"
      @cancel="handleCancel"
      @confirm="handleConfirm"
    />
  </div>
</template>

<script>
import { shallowRef } from 'vue'
import { FixedSizeList } from 'element-plus'
import UserAssetSelectDialog from '@/components/Apps/GrantedAssets/UserAssetSelectDialog.vue'
import { removeNodeRows } from '@/components/Apps/GrantedAssets/nodeSelection'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import TreeFolderIcon from '@/components/Tree/TreeFolderIcon.vue'
import SelectedAssetSidebar from './SelectedAssetSidebar.vue'
import IBox from '@/components/Common/IBox/index.vue'
import { loadPlatformIcon } from '@/utils/jms/index'

export default {
  componentName: 'SelectJobAssetDialog',
  components: {
    TreeChevron,
    TreeFolderIcon,
    FixedSizeList,
    UserAssetSelectDialog,
    SelectedAssetSidebar,
    IBox
  },
  emits: ['change'],
  props: {
    allowNodes: Boolean,
    sidebar: Boolean,
    disabled: Boolean,
    baseUrl: {
      type: String,
      default: '/api/v1/perms/users/self/assets/'
    },
    defaultPageSize: {
      type: Number,
      default: 10
    },
    dialogTitle: {
      type: String,
      default: ''
    },
    value: {
      type: Array,
      default: () => []
    }
  },
  data() {
    return {
      dialogVisible: false,
      collapsed: new Set(),
      selectAssetRows: shallowRef([]),
      selectAssets: [...this.value]
    }
  },
  computed: {
    selectedIds() {
      return new Set(this.selectAssets)
    },
    groupedAssets() {
      const groups = new Map()
      for (const row of this.selectAssetRows) {
        // Manual picks outside a batch keep their platform grouping.
        const fromNode = !!row.selectedPaths?.length
        const paths = fromNode ? row.selectedPaths : [[this.platformGroup(row)]]
        const seen = new Set()
        for (const path of paths) {
          let level = groups
          let group
          for (const { key, name } of path) {
            group = level.get(key)
            if (!group) {
              group = {
                key,
                name,
                node: fromNode,
                children: new Map(),
                direct: [],
                assets: []
              }
              level.set(key, group)
            }
            if (!seen.has(key)) group.assets.push(row)
            seen.add(key)
            level = group.children
          }
          group.direct.push(row)
        }
      }
      const byName = (a, b) => (a.name || '').localeCompare(b.name || '')
      const sort = (level) =>
        [...level.values()].sort(byName).map((group) => ({
          ...group,
          children: sort(group.children),
          direct: group.direct.sort(byName)
        }))
      return sort(groups)
    },
    assetList() {
      const list = []
      const append = (group, depth) => {
        const expanded = !this.collapsed.has(group.key)
        const checked = group.assets.reduce((n, row) => n + Number(this.selectedIds.has(row.id)), 0)
        list.push({ ...group, depth, expanded, checked })
        if (!expanded) return
        for (const child of group.children) append(child, depth + 1)
        for (const asset of group.direct) {
          list.push({ asset, name: asset.name, key: group.key + '/' + asset.id, depth: depth + 1 })
        }
      }
      for (const group of this.groupedAssets) append(group, 0)
      return list
    }
  },
  methods: {
    handleClick() {
      this.dialogVisible = true
    },
    handleConfirm(valueSelected, rowsAdd) {
      if (valueSelected === undefined) {
        return
      }
      const rowsById = new Map(this.selectAssetRows.map((row) => [row.id, row]))
      for (const row of rowsAdd) rowsById.set(row.id, row)
      const retained = new Set(valueSelected)
      // Rows unchecked in the sidebar are still available for the next run.
      if (this.allowNodes) {
        for (const { id } of this.selectAssetRows) {
          if (!this.selectedIds.has(id)) retained.add(id)
        }
      }
      this.selectAssetRows = [...retained].map((id) => rowsById.get(id) || { id, name: id })
      this.selectAssets = valueSelected
      this.$emit('change', valueSelected)
      this.dialogVisible = false
    },
    handleCancel() {
      this.dialogVisible = false
    },
    platformGroup(row) {
      return {
        key: 'platform:' + (row.type?.value || 'unknown'),
        name: row.type?.label || row.type?.value || this.$t('Assets')
      }
    },
    getPlatformLogo(platform) {
      return loadPlatformIcon(platform.name, platform.type?.value, platform.icon_url)
    },
    toggleGroup(key) {
      if (this.collapsed.has(key)) this.collapsed.delete(key)
      else this.collapsed.add(key)
    },
    removeGroup(group) {
      const rows = new Map(this.selectAssetRows.map((row) => [row.id, row]))
      if (group.node) {
        removeNodeRows(rows, group.key)
      } else {
        for (const { id } of group.assets) rows.delete(id)
      }
      this.selectAssetRows = [...rows.values()]
      this.selectAssets = this.selectAssets.filter((id) => rows.has(id))
      this.$emit('change', this.selectAssets)
    },
    toggleAssets(assets, checked) {
      const ids = new Set(this.selectAssets)
      for (const { id } of assets) {
        if (checked) ids.add(id)
        else ids.delete(id)
      }
      this.selectAssets = [...ids]
      this.$emit('change', this.selectAssets)
    },
    removeAsset(asset) {
      this.selectAssets = this.selectAssets.filter((id) => id !== asset.id)
      this.selectAssetRows = this.selectAssetRows.filter((r) => r.id !== asset.id)
      this.$emit('change', this.selectAssets)
    }
  }
}
</script>

<style lang="scss" scoped>
.asset-select {
  display: flex;
  flex-direction: column;
  height: 100%;
  color: var(--color-text-primary);

  .asset-card {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;

    // 卡片体撑满剩余高度并内部滚动，替代固定的 calc(100vh - 200px)
    :deep(.el-card__body) {
      flex: 1;
      min-height: 0;
      padding: 10px 16px;
      overflow: hidden;
    }

    :deep(.el-checkbox) {
      flex: 1;
      min-width: 0;
      margin-right: 0;

      .el-checkbox__label {
        min-width: 0;
        padding-left: 4px;
      }
    }
  }

  .asset-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
  }

  .asset-card-title {
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .asset-row {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 0 2px 0 min(calc(4px + var(--depth) * 14px), 30%);
    border-radius: var(--list-corner-radius, 4px);

    &:hover,
    &:focus-within {
      background: var(--el-fill-color-light);
    }
  }

  .asset-group {
    :deep(.el-checkbox) {
      flex: none;
    }

    @media (hover: hover) and (pointer: fine) {
      &:not(:hover, :focus-within) .asset-remove {
        opacity: 0;
      }
    }
  }

  .group-title {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 4px;
    min-width: 0;
    height: 100%;
    padding: 0;
    background: none;
    border: 0;
    color: var(--el-text-color-primary);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;

    &:focus-visible {
      outline: 1px solid var(--el-color-primary);
      border-radius: var(--list-corner-radius, 4px);
    }

    &[aria-expanded='true'] .group-arrow {
      transform: rotate(90deg);
    }
  }

  .group-arrow {
    flex: none;
    width: 9px;
    height: 9px;
    color: var(--el-text-color-regular);
  }

  .group-count {
    flex: none;
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
  }

  .asset-name {
    display: block;
    line-height: 1.5;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .asset-remove {
    flex: none;
    width: 26px;
    height: 26px;
    padding: 0;
    font-size: 17px;
    color: var(--el-color-danger);
    border-radius: var(--list-corner-radius, 4px);

    &:hover,
    &:focus-visible {
      background-color: var(--el-color-danger-light-9);
    }
  }

  .platform-icon {
    width: 18px;
    height: 18px;
  }
}

.empty-assets {
  border: 2px dashed var(--color-input-border);
  border-radius: 6px;
  padding: 12px 16px;
  text-align: center;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.25s,
    color 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--color-text-secondary);
  height: 100%;

  .icon {
    font-size: 36px;
    line-height: 1;
    margin-bottom: 6px;
    color: var(--color-disabled);
    transition: color 0.2s;
  }

  .title {
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 6px;
  }

  .subtitle {
    font-size: 12px;
    opacity: 0.75;
  }
}

.empty-assets:hover:not(.is-disabled) {
  border-color: var(--color-primary);
  background: var(--color-disabled-background);
  color: var(--color-primary);

  .icon {
    color: var(--color-primary);
  }
}

.empty-assets.is-disabled {
  cursor: not-allowed;
  opacity: 0.55;
  background: var(--color-disabled-background);

  .disabled-tip {
    color: var(--color-disabled);
  }
}
</style>
