<template>
  <div class="asset-select">
    <SelectedAssetSidebar
      v-if="sidebar"
      :assets="selectAssetRows"
      :disabled="disabled"
      @add="handleClick"
      @remove="removeAsset"
    />
    <IBox v-else title="selectedAssets" class="asset-card">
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
          <div v-if="item.assets" :key="item.key" class="platform-group-header" :style="style">
            <el-checkbox
              :indeterminate="item.checked > 0 && item.checked < item.assets.length"
              :model-value="item.checked === item.assets.length"
              @change="toggleAssets(item.assets, $event)"
            >
              <span class="platform-title">
                <img
                  :src="getPlatformLogo(item.assets[0])"
                  alt=""
                  class="platform-icon"
                  @error="fallbackPlatformIcon"
                />
                {{ item.platformName }} ({{ item.assets.length }})
              </span>
            </el-checkbox>
          </div>
          <div v-else :key="item.id" class="asset-row" :style="style">
            <el-checkbox
              :model-value="selectedIds.has(item.id)"
              @change="toggleAssets([item], $event)"
            >
              <span :title="item.name" class="asset-name">{{ item.name }}</span>
            </el-checkbox>
            <el-tooltip
              :content="$t('Remove')"
              :disabled="$hideButtonTooltips"
              :trigger-keys="[]"
              :show-after="300"
              :hide-after="0"
              :enterable="false"
              placement="top"
            >
              <el-button
                class="asset-remove"
                text
                type="danger"
                icon="Remove"
                :aria-label="$t('Remove') + ' ' + item.name"
                @click="removeAsset(item)"
              />
            </el-tooltip>
          </div>
        </FixedSizeList>
      </el-auto-resizer>
    </IBox>

    <UserAssetSelectDialog
      v-if="dialogVisible"
      v-model:visible="dialogVisible"
      :base-url="baseUrl"
      :allow-nodes="allowNodes"
      :initial-batch="lastBatch"
      :initial-rows="allowNodes ? selectedRows : undefined"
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
import { FixedSizeList } from 'element-plus'
import UserAssetSelectDialog from '@/components/Apps/GrantedAssets/UserAssetSelectDialog.vue'
import SelectedAssetSidebar from './SelectedAssetSidebar.vue'
import IBox from '@/components/Common/IBox/index.vue'
import { fallbackPlatformIcon, loadPlatformIcon } from '@/utils/jms/index'

export default {
  componentName: 'SelectJobAssetDialog',
  components: { FixedSizeList, UserAssetSelectDialog, SelectedAssetSidebar, IBox },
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
      lastBatch: null,
      selectAssetRows: [],
      selectAssets: [...this.value]
    }
  },
  computed: {
    selectedIds() {
      return new Set(this.selectAssets)
    },
    selectedRows() {
      return this.selectAssetRows.filter((row) => this.selectedIds.has(row.id))
    },
    groupedAssets() {
      const map = {}
      this.selectAssetRows.forEach((a) => {
        const key = a?.type?.value || 'unknown'
        const name = a?.type?.label || a?.type?.value || 'Unknown'
        if (!map[key]) {
          map[key] = { key, platformName: name, assets: [] }
        }
        map[key].assets.push(a)
      })
      return Object.values(map)
        .map((g) => {
          g.assets = g.assets.slice().sort((x, y) => (x.name || '').localeCompare(y.name || ''))
          return g
        })
        .sort((a, b) => a.platformName.localeCompare(b.platformName))
    },
    assetList() {
      return this.groupedAssets.flatMap((group) => {
        const checked = group.assets.filter((row) => this.selectedIds.has(row.id)).length
        return [{ ...group, checked }, ...group.assets]
      })
    }
  },
  methods: {
    fallbackPlatformIcon,
    handleClick() {
      this.dialogVisible = true
    },
    handleConfirm(valueSelected, rowsAdd, batch = null) {
      if (valueSelected === undefined) {
        return
      }
      this.lastBatch = batch
      this.$emit('change', valueSelected)
      const rowsById = new Map(this.selectAssetRows.map((row) => [row.id, row]))
      for (const row of rowsAdd) rowsById.set(row.id, row)
      this.selectAssetRows = valueSelected.map((id) => rowsById.get(id) || { id, name: id })
      this.selectAssets = valueSelected
      this.dialogVisible = false
    },
    handleCancel() {
      this.dialogVisible = false
    },
    getPlatformLogo(platform) {
      return loadPlatformIcon(platform.name, platform.type?.value, platform.icon_url)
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

  .platform-group-header,
  .asset-row {
    display: flex;
    align-items: center;
    padding: 0 8px;
  }

  .asset-row {
    gap: 6px;
    padding-left: 28px;

    &::before {
      content: '';
      position: absolute;
      inset: 0 auto 0 11px;
      border-left: 2px solid var(--color-border);
    }

    &:hover,
    &:focus-within {
      background: var(--el-fill-color-light);
      border-radius: var(--list-corner-radius, 4px);
    }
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

  .platform-title {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-text-secondary);
    font-weight: 800;
    font-size: 12px;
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
