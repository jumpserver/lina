<template>
  <Page>
    <GrantedAssets
      ref="grantedAssets"
      allow-favorite-edit
      class="my-assets-table"
      :actions="actions"
      :comment="comment"
      :name="name"
      :table-url="tableUrl"
      user="self"
      @batch-favorite-request="openBatchFavoritePicker"
      @batch-unfavorite-request="removeSelectedFavorites"
      @favorite-assets-request="openFavoriteAssetsDialog"
      @favorite-tree-change="handleFavoriteTreeChange"
      @loaded="handlePageLoaded"
      @selection-change="updateAssistantSelection"
      @query-change="clearAssistantSelection"
      @url-change="clearAssistantSelection"
    />
    <FavoriteFolderDialog
      v-if="favoritePicker"
      :key="favoritePicker.batch ? 'batch' : favoritePicker.assets[0].id"
      :trigger="favoritePicker.trigger"
      :batch="favoritePicker.batch"
      :loading="favoritePicker.loading"
      :saved-folder-id="favoritePicker.savedFolderId"
      :on-folder-changed="refreshFavoriteFolders"
      @select="saveFavorite"
      @close="closeFavoritePicker"
    />
    <FavoriteAssetsToFolderDialog
      v-model:visible="favoriteAssetsDialog.visible"
      :existing-asset-ids="favoriteAssetsDialog.existingIds"
      :folder="favoriteAssetsDialog.folder"
      @confirm="addAssetsToFavoriteFolder"
    />
  </Page>
</template>

<script>
import { getPreference } from '@/api/settings'
import GrantedAssets from '@/components/Apps/GrantedAssets/index.vue'
import {
  FAVORITE_ROOT_ID,
  FAVORITE_TREE_NAME
} from '@/components/Apps/GrantedAssets/treeDataSource'
import { EditableInputFormatter } from '@/components/Table/TableFormatters'
import Page from '@/layout/components/Page/index.vue'
import {
  publishAssetPageContext,
  clearAssetPageContext
} from '@/components/Apps/ChatAi/utils/pageContext'
import { addBasePath, openNewWindow } from '@/utils/common/index'
import FavoriteFolderDialog from './FavoriteFolderDialog.vue'
import FavoriteAssetsToFolderDialog from './FavoriteAssetsToFolderDialog.vue'

export default {
  components: {
    Page,
    GrantedAssets,
    FavoriteFolderDialog,
    FavoriteAssetsToFolderDialog
  },
  data() {
    return {
      tableUrl: `/api/v1/perms/users/self/assets/`,
      preference: {},
      actions: {
        width: '88px',
        align: 'center',
        formatterArgs: {
          hasDelete: false,
          hasClone: false,
          hasUpdate: false,
          extraActions: [
            {
              name: 'connect',
              title: this.$t('Connect'),
              type: 'primary',
              can: ({ row }) => row.is_active,
              callback: ({ row }) => {
                const oid = this.$store.getters.currentOrg ? this.$store.getters.currentOrg.id : ''
                const url = addBasePath(
                  `/luna/session/${encodeURIComponent(row.id)}${oid ? `?org=${encodeURIComponent(oid)}` : ''}`
                )
                if (this.preference?.basic?.connect_default_open_method === 'new') {
                  openNewWindow(url)
                } else {
                  window.open(url, '_blank')
                }
              }
            },
            {
              name: 'favor',
              type: 'info',
              buttonStyle: { '--el-button-text-color': 'var(--el-color-info)' },
              iconStyle: { fontSize: '12px' },
              title: ({ row }) =>
                this.$t(this.getFavorite(row) ? 'RemoveFavorite' : 'FavoriteAssetDialogTitle'),
              can: ({ row }) => !this.pendingFavorites.has(row.id),
              icon: ({ row }) => {
                return this.getFavorite(row) ? 'action-star-filled' : 'action-star'
              },
              callback: ({ row, trigger }) => this.toggleFavorite(row, trigger)
            }
          ]
        }
      },
      pageAssets: new Map(),
      pendingFavorites: new Set(),
      legacyFavorites: null,
      favoritePicker: null,
      favoriteAssetsDialog: {
        existingIds: [],
        folder: null,
        visible: false
      },
      name: {
        formatter: EditableInputFormatter,
        formatterArgs: {
          canEdit: true,
          showEditBtn: true,
          parseJSON: false,
          onEnter: ({ row, col, oldValue, newValue }) => {
            this.updateAssetCustomAttr(row, col, oldValue, newValue)
          }
        }
      },
      comment: {
        formatter: EditableInputFormatter,
        formatterArgs: {
          canEdit: true,
          showEditBtn: true,
          parseJSON: false,
          onEnter: ({ row, col, oldValue, newValue }) => {
            this.updateAssetCustomAttr(row, col, oldValue, newValue)
          }
        }
      }
    }
  },
  mounted() {
    this.preference = getPreference().then((resp) => {
      this.preference = resp
    })
  },
  watch: {
    '$route.fullPath'() {
      clearAssetPageContext(this)
    },
    '$store.getters.currentOrg.id'() {
      this.legacyFavorites = null
      this.pageAssets.clear()
      this.favoritePicker = null
      this.favoriteAssetsDialog = { folder: null, visible: false, existingIds: [] }
      clearAssetPageContext(this)
    }
  },
  deactivated() {
    this.closeFavoritePicker()
    clearAssetPageContext(this)
  },
  beforeUnmount() {
    clearAssetPageContext(this)
  },
  methods: {
    clearAssistantSelection() {
      clearAssetPageContext(this)
    },
    updateAssistantSelection(rows) {
      publishAssetPageContext(this, this.$route, this.$store.getters.currentOrg, rows)
    },
    normalizeListResponse(response) {
      return Array.isArray(response) ? response : response?.results || []
    },
    getFavorite(row) {
      return row.favorite === undefined ? this.legacyFavorites?.items.get(row.id) : row.favorite
    },
    handlePageLoaded({ data = [] }) {
      this.closeFavoritePicker()
      this.pageAssets = new Map(data.map((row) => [row.id, row]))
      if (data.length && data[0].favorite === undefined) this.loadLegacyFavorites()
    },
    loadLegacyFavorites() {
      // Older Core releases omit the per-row state. Load their compact list
      // once, without blocking the connect button or scanning it per cell.
      if (this.legacyFavorites) return this.legacyFavorites
      this.legacyFavorites = { items: new Map() }
      const favorites = this.legacyFavorites
      favorites.ready = this.$axios
        .get('/api/v1/assets/favorite-assets/', { params: { compact: 1 } })
        .then((response) => {
          if (this.legacyFavorites !== favorites) return
          for (const item of this.normalizeListResponse(response)) {
            const id = this.getFavoriteAssetId(item)
            // A batch edit can finish before this snapshot arrives.
            if (!favorites.items.has(id)) favorites.items.set(id, item)
          }
        })
        .catch((error) => {
          if (this.legacyFavorites !== favorites) return
          this.legacyFavorites = null
          if (!error.response) this.$message.error(this.$t('LoadFailed'))
        })
      return favorites
    },
    closeFavoritePicker() {
      const picker = this.favoritePicker
      this.favoritePicker = null
      if (picker?.savedFolderId && !picker.loading) this.finishFavoritePicker(picker)
    },
    finishFavoritePicker(picker) {
      // Deselecting rows remounts the toolbar. Keep its anchor until the picker closes.
      if (picker.batch) {
        for (const asset of picker.assets) {
          this.$refs.grantedAssets?.toggleRowSelection(asset, false)
        }
      }
      if (this.$refs.grantedAssets?.activeTreeName === FAVORITE_TREE_NAME) {
        this.$refs.grantedAssets.reloadTable()
      }
    },
    async toggleFavorite(asset, trigger) {
      if (!asset?.id || this.pendingFavorites.has(asset.id)) return
      const sameTrigger = this.favoritePicker?.trigger === trigger
      this.closeFavoritePicker()
      this.pendingFavorites.add(asset.id)
      try {
        if (asset.favorite === undefined) {
          const favorites = this.loadLegacyFavorites()
          const page = this.pageAssets
          await favorites.ready
          if (this.legacyFavorites !== favorites || this.pageAssets !== page) return
        }
        if (this.getFavorite(asset)) {
          await this.removeFavorite(asset)
          return
        }
        if (!sameTrigger) this.openFavoritePicker([asset], trigger, false)
      } finally {
        this.pendingFavorites.delete(asset.id)
      }
    },
    openBatchFavoritePicker(assets, trigger) {
      this.openFavoritePicker(assets, trigger, true)
    },
    openFavoritePicker(assets, trigger, batch) {
      if (!trigger?.isConnected || !assets?.length) return
      this.favoritePicker = { assets, trigger, batch, loading: false, savedFolderId: '' }
    },
    refreshFavoriteFolders() {
      // Keep the table and the batch action anchor mounted while choosing a folder.
      return this.$refs.grantedAssets?.refreshFavoriteTree()
    },
    async openFavoriteAssetsDialog(folder) {
      const id = folder?.meta?.data?.id
      if (!id) return
      this.favoriteAssetsDialog = { folder, visible: false, existingIds: [] }
      const dialog = this.favoriteAssetsDialog
      const response = await this.$axios.get('/api/v1/assets/favorite-assets/', {
        params: { folder: id, compact: 1 }
      })
      if (dialog !== this.favoriteAssetsDialog) return
      dialog.existingIds = this.normalizeListResponse(response).map(this.getFavoriteAssetId)
      dialog.visible = true
    },
    async addAssetsToFavoriteFolder(assetIds) {
      const folderId = this.favoriteAssetsDialog.folder?.meta?.data?.id
      if (!folderId || !assetIds?.length) {
        return
      }
      try {
        await this.$axios.post(`/api/v1/assets/favorite-folders/${folderId}/assets/`, {
          assets: assetIds
        })
        this.$message.success(this.$t('CollectionSucceed'))
        this.legacyFavorites = null
        await this.refreshFavoriteTreeAndTable()
      } catch (error) {
        this.$message.error(`${this.$t('UpdateErrorMsg')} ${error}`)
      }
    },
    async saveFavorite(folderId) {
      const picker = this.favoritePicker
      if (!picker || picker.loading || !folderId || picker.savedFolderId === folderId) return
      const { assets, batch } = picker
      const ids = assets.map((asset) => asset.id)
      const folder = folderId === FAVORITE_ROOT_ID ? null : folderId
      picker.loading = true
      ids.forEach((id) => this.pendingFavorites.add(id))
      try {
        let favorite
        if (batch) {
          await this.$axios.post('/api/v1/assets/favorite-assets/batch/', { assets: ids, folder })
          favorite = { folder }
        } else {
          favorite = await this.$axios.post('/api/v1/assets/favorite-assets/', {
            asset: ids[0],
            folder
          })
        }
        const toolbar = batch && picker.trigger.closest('.table-action__toolbar')
        picker.savedFolderId = folderId
        assets.forEach((asset) => this.setFavorite(asset, favorite))
        // Updating a selected row remounts the More Actions button.
        if (toolbar) {
          await this.$nextTick()
          picker.trigger = toolbar.querySelector('button.moreActions') || picker.trigger
        }
        this.$message.success(this.$t('CollectionSucceed'))
        await this.refreshFavoriteFolders()
      } catch (error) {
        if (!error.response) this.$message.error(this.$t('UpdateErrorMsg'))
      } finally {
        picker.loading = false
        ids.forEach((id) => this.pendingFavorites.delete(id))
        if (this.favoritePicker !== picker && picker.savedFolderId) {
          this.finishFavoritePicker(picker)
        }
      }
    },
    async removeFavorite(asset) {
      try {
        await this.$axios.delete('/api/v1/assets/favorite-assets/', { params: { asset: asset.id } })
      } catch (error) {
        if (!error.response) this.$message.error(this.$t('DeleteErrorMsg'))
        return
      }
      this.setFavorite(asset, null)
      this.$message.success(this.$t('UnFavoriteSucceed'))
      await this.refreshFavoriteTreeAndTable()
    },
    async removeSelectedFavorites(assets) {
      const assetIds = assets?.map((asset) => asset?.id).filter(Boolean) || []
      if (assetIds.length === 0) {
        return
      }
      await this.$axios.delete('/api/v1/assets/favorite-assets/batch/', {
        data: { assets: assetIds }
      })
      assets.forEach((asset) => {
        this.setFavorite(asset, null)
        this.$refs.grantedAssets?.toggleRowSelection(asset, false)
      })
      this.$message.success(this.$t('UnFavoriteSucceed'))
      await this.refreshFavoriteTreeAndTable()
    },
    setFavorite(asset, favorite) {
      if (asset.favorite !== undefined) {
        // Cross-page selections retain the original row even after a page reload.
        const current = this.pageAssets.get(asset.id)
        if (current) current.favorite = favorite
        asset.favorite = favorite
      } else {
        this.legacyFavorites?.items.set(asset.id, favorite)
      }
    },
    getFavoriteAssetId(favorite) {
      return String(favorite?.asset_info?.id || favorite?.asset?.id || favorite?.asset || '')
    },
    async handleFavoriteTreeChange({ operation }) {
      this.legacyFavorites = null
      if (
        operation !== 'reconcile' &&
        this.$refs.grantedAssets?.activeTreeName === FAVORITE_TREE_NAME
      ) {
        this.$refs.grantedAssets?.reloadTable()
      }
    },
    async refreshFavoriteTreeAndTable() {
      await this.refreshFavoriteFolders()
      if (this.$refs.grantedAssets?.activeTreeName === FAVORITE_TREE_NAME) {
        this.$refs.grantedAssets.reloadTable()
      }
    },
    async updateAssetCustomAttr(row, col, oldValue, newValue) {
      if (String(oldValue ?? '') === String(newValue ?? '')) {
        return
      }
      const colProp = col.prop

      try {
        const saved = await this.$axios.post('/api/v1/assets/my-asset/', {
          asset: row.id,
          [colProp]: newValue
        })
        row[colProp] = saved?.[colProp] ?? newValue
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch (error) {
        if (!error?.response) this.$message.error(this.$t('UpdateErrorMsg'))
      }
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.row_disabled),
:deep(.row_disabled:hover),
:deep(.row_disabled:hover > td) {
  cursor: not-allowed;
  background-color: rgba(192, 196, 204, 0.28) !important;
}

:deep(.my-assets-table .table-actions) {
  .el-button .action-content .pre-icon .fa {
    margin-right: 0;
  }
}
</style>
