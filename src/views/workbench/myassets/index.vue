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
      @batch-favorite-request="openBatchFavoriteDialog"
      @batch-unfavorite-request="removeSelectedFavorites"
      @favorite-assets-request="openFavoriteAssetsDialog"
      @favorite-tree-change="handleFavoriteTreeChange"
      @loaded="handlePageLoaded"
      @selection-change="updateAssistantSelection"
      @query-change="clearAssistantSelection"
      @url-change="clearAssistantSelection"
    />
    <FavoriteFolderDialog
      v-model:folder-id="favoriteDialog.folderId"
      v-model:visible="favoriteDialog.visible"
      :asset-count="favoriteDialog.assets.length"
      :batch="favoriteDialog.batch"
      :favorite="favoriteDialog.favorite"
      :folders="favoriteFolders"
      :loading="favoriteDialog.loading"
      @confirm="saveFavorite"
      @folder-created="handleFavoriteFolderCreated"
      @folder-deleted="handleFavoriteFolderDeleted"
      @folders-refreshed="handleFavoriteFoldersRefreshed"
      @folder-updated="handleFavoriteFolderUpdated"
      @remove="removeFavorite"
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
              icon: ({ row }) => {
                return this.getFavorite(row) ? 'action-star-filled' : 'action-star'
              },
              callback: ({ row }) => this.openFavoriteDialog(row)
            }
          ]
        }
      },
      pageAssets: new Map(),
      legacyFavorites: null,
      favoriteFolders: [],
      favoriteDialog: {
        asset: null,
        assets: [],
        batch: false,
        favorite: null,
        folderId: '',
        loading: false,
        visible: false
      },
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
      this.favoriteDialog.visible = false
      this.favoriteAssetsDialog = { folder: null, visible: false, existingIds: [] }
      clearAssetPageContext(this)
    }
  },
  deactivated() {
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
    async openFavoriteDialog(asset) {
      this.favoriteDialog = {
        asset,
        assets: [asset],
        batch: false,
        favorite: null,
        folderId: '',
        loading: false,
        visible: false
      }
      const dialog = this.favoriteDialog
      if (asset.favorite === undefined) {
        const favorites = this.loadLegacyFavorites()
        const page = this.pageAssets
        await favorites.ready
        if (
          this.legacyFavorites !== favorites ||
          this.favoriteDialog !== dialog ||
          this.pageAssets !== page
        ) {
          return
        }
      }
      dialog.favorite = this.getFavorite(asset) || null
      dialog.folderId = this.getFavoriteFolderId(dialog.favorite)
      dialog.visible = true
    },
    openBatchFavoriteDialog(assets) {
      if (!assets?.length) {
        return
      }
      this.favoriteDialog = {
        asset: null,
        assets: [...assets],
        batch: true,
        favorite: null,
        folderId: '',
        loading: false,
        visible: true
      }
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
      const dialog = this.favoriteDialog
      if (dialog.batch) {
        await this.saveBatchFavorite(folderId)
        return
      }
      const assetId = dialog.asset?.id
      if (!assetId || !folderId) {
        return
      }
      const targetFolderId = folderId === FAVORITE_ROOT_ID ? null : folderId
      dialog.loading = true
      try {
        const favorite = await this.$axios.post('/api/v1/assets/favorite-assets/', {
          asset: assetId,
          folder: targetFolderId
        })
        this.setFavorite(dialog.asset, favorite)
        dialog.visible = false
        this.$message.success(this.$t('CollectionSucceed'))
        await this.refreshFavoriteTreeAndTable()
      } finally {
        dialog.loading = false
      }
    },
    async saveBatchFavorite(folderId) {
      const dialog = this.favoriteDialog
      const assets = dialog.assets
      const assetIds = assets.map((asset) => asset?.id).filter(Boolean)
      if (!folderId || assetIds.length === 0) {
        return
      }
      const targetFolderId = folderId === FAVORITE_ROOT_ID ? null : folderId
      dialog.loading = true
      try {
        await this.$axios.post('/api/v1/assets/favorite-assets/batch/', {
          assets: assetIds,
          folder: targetFolderId
        })
        dialog.visible = false
        this.$message.success(this.$t('CollectionSucceed'))
        assets.forEach((asset) => {
          this.setFavorite(asset, { folder: targetFolderId })
          this.$refs.grantedAssets?.toggleRowSelection(asset, false)
        })
        await this.refreshFavoriteTreeAndTable()
      } finally {
        dialog.loading = false
      }
    },
    async removeFavorite() {
      const dialog = this.favoriteDialog
      const assetId = dialog.asset?.id
      if (!assetId) {
        return
      }
      dialog.loading = true
      const url = `/api/v1/assets/favorite-assets/?asset=${assetId}`
      try {
        await this.$axios.delete(url)
        this.setFavorite(dialog.asset, null)
        dialog.visible = false
        this.$message.success(this.$t('UnFavoriteSucceed'))
        await this.refreshFavoriteTreeAndTable()
      } finally {
        dialog.loading = false
      }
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
    getFavoriteFolderId(favorite) {
      if (!favorite) {
        return ''
      }
      return String(favorite?.folder?.id || favorite?.folder || FAVORITE_ROOT_ID)
    },
    async handleFavoriteFolderCreated(folder) {
      this.favoriteFolders = [
        ...this.favoriteFolders.filter((item) => String(item.id) !== String(folder.id)),
        folder
      ]
      await this.$refs.grantedAssets?.refreshFavoriteTree()
    },
    async handleFavoriteFolderDeleted(folder) {
      const deletedFolderIds = new Set([String(folder?.id || '')])
      let changed = true
      while (changed) {
        changed = false
        this.favoriteFolders.forEach((item) => {
          const id = String(item.id)
          const parentId = String(item.parent?.id || item.parent || '')
          if (!deletedFolderIds.has(id) && deletedFolderIds.has(parentId)) {
            deletedFolderIds.add(id)
            changed = true
          }
        })
      }
      this.favoriteFolders = this.favoriteFolders.filter(
        (item) => !deletedFolderIds.has(String(item.id))
      )
      if (deletedFolderIds.has(String(this.favoriteDialog.folderId))) {
        this.favoriteDialog.folderId = ''
      }
      await this.$refs.grantedAssets?.refreshFavoriteTree()
      if (this.$refs.grantedAssets?.activeTreeName === FAVORITE_TREE_NAME) {
        this.$refs.grantedAssets.reloadTable()
      }
    },
    handleFavoriteFoldersRefreshed(folders) {
      this.favoriteFolders = [...folders]
    },
    async handleFavoriteFolderUpdated(folder) {
      this.favoriteFolders = this.favoriteFolders.map((item) =>
        String(item.id) === String(folder.id) ? folder : item
      )
      await this.$refs.grantedAssets?.refreshFavoriteTree()
    },
    async handleFavoriteTreeChange({ operation }) {
      this.legacyFavorites = null
      if (
        operation === 'reconcile' ||
        this.$refs.grantedAssets?.activeTreeName === FAVORITE_TREE_NAME
      ) {
        this.$refs.grantedAssets?.reloadTable()
      }
    },
    async refreshFavoriteTreeAndTable() {
      await this.$refs.grantedAssets?.refreshFavoriteTree()
      if (this.$refs.grantedAssets?.activeTreeName === FAVORITE_TREE_NAME) {
        this.$refs.grantedAssets.reloadTable()
      }
    },
    updateAssetCustomAttr(row, col, oldValue, newValue) {
      if (oldValue.toString() === newValue.toString()) {
        return
      }
      const colProp = col.prop

      this.$axios
        .post('/api/v1/assets/my-asset/', {
          asset: row.id,
          [colProp]: newValue
        })
        .catch((e) => {
          this.$message.error(e?.response?.request?.responseText || this.$t('BadRequestErrorMsg'))
          return Promise.reject(e)
        })
        .then(() => {
          row[colProp] = newValue
          this.$message.success(this.$t('UpdateSuccessMsg'))
        })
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
  .el-button .el-tooltip__trigger .pre-icon .fa {
    margin-right: 0;
  }
}
</style>
