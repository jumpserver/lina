<template>
  <AssetTreeTable
    ref="AssetTreeTable"
    :additional-tree-views="additionalTreeViews"
    :header-actions="headerActions"
    :table-config="tableConfig"
    :tree-setting="treeSetting"
    :url="tableUrl"
    @active-tree-ready="handleTreeViewChange"
    @selection-change="handleSelectionChange"
    @tab-click="handleTreeViewChange"
  >
    <template #rMenu="{ close, data }">
      <template v-if="canAddFavoriteAssets(data)">
        <div class="x-tree-tools__divider" role="separator" />
        <TreeContextMenuItem
          id="m_add_favorite_assets"
          icon="action-star"
          :label="$t('AddFavoriteAssetsToFolder')"
          @click="handleAddFavoriteAssets(data, close)"
        />
      </template>
    </template>
  </AssetTreeTable>
</template>

<script>
import AssetTreeTable from '@/components/Apps/AssetTreeTable'
import TreeContextMenuItem from '@/components/Tree/TreeContextMenuItem.vue'
import {
  AccountInfoFormatter,
  DetailFormatter,
  PlatformFormatter
} from '@/components/Table/TableFormatters'
import { connectivityMeta } from '@/components/Apps/AccountListTable/const'
import {
  AUTHORIZATION_TREE_NAME,
  FAVORITE_ROOT_ID,
  FAVORITE_TREE_NAME,
  TYPE_TREE_NAME,
  addUserAssetUrlParams,
  createUserAuthorizationTreeDataSource,
  createUserFavoriteTreeDataSource,
  createUserTypeTreeDataSource,
  getAuthorizationAssetsUrl,
  getFavoriteAssetsUrl,
  getTypeAssetsUrl
} from './treeDataSource'

export default {
  name: 'GrantedAssets',
  components: {
    AssetTreeTable,
    TreeContextMenuItem
  },
  props: {
    user: {
      type: String,
      required: true
    },
    tableUrl: {
      type: String,
      required: true
    },
    allowFavoriteEdit: {
      type: Boolean,
      default: false
    },
    onSelected: {
      type: Function,
      default: null
    },
    actions: {
      type: Object,
      default: null
    },
    getShowUrl: {
      type: Function,
      default: ({ row }) => `/api/v1/perms/users/self/assets/${row.id}/accounts/`
    },
    name: {
      type: Object,
      default: () => ({
        formatter: DetailFormatter,
        formatterArgs: {
          route: 'AssetDetail',
          can: true
        }
      })
    },
    comment: {
      type: Object,
      default: () => ({})
    }
  },
  emits: [
    'batch-favorite-request',
    'batch-unfavorite-request',
    'favorite-assets-request',
    'favorite-tree-change',
    'selection-change',
    'tree-view-change'
  ],
  data() {
    const authorizationTreeDataSource = createUserAuthorizationTreeDataSource(
      this.$axios,
      this.user
    )
    const canEditFavorites = this.allowFavoriteEdit && this.user === 'self'
    const favoriteTreeDataSource = createUserFavoriteTreeDataSource(this.$axios, this.user, {
      editable: canEditFavorites,
      movable: canEditFavorites,
      newFolderName: this.$t('FavoriteFolderDefaultName'),
      onMutated: (operation, folder) => this.handleFavoriteTreeMutated(operation, folder)
    })
    const typeTreeDataSource = createUserTypeTreeDataSource(this.$axios, this.user)
    const assetFields = ['id', 'name', 'address', 'comment', 'labels', 'connectivity', 'platform']
    const workbenchParams = {
      display: 1,
      include_favorite: 1,
      fields: [...assetFields, 'icon_url', 'is_active', 'org_id', 'org_name'].join(',')
    }
    const onSearchStateChange = ({ truncated, limit }) => {
      if (truncated) {
        this.$message.warning(this.$t('NodeAssetTreeSearchNodesTruncated', { limit }))
      }
    }
    const commonTreeSetting = {
      childrenPagination: true,
      countResource: 'asset',
      defaultMetricMode: 'asset_all',
      fillHeight: true,
      metricModes: ['asset_all'],
      notShowBuiltinTree: true,
      selectSyncToRoute: false,
      showAssetOrder: false,
      showAssets: false,
      showCollapse: true,
      showMetrics: false,
      showNodeActions: false,
      showPermissionScope: false,
      showRefresh: true,
      showSearch: true,
      treeComponent: 'NodeAssetTree'
    }

    return {
      activeTreeName: AUTHORIZATION_TREE_NAME,
      selectedRows: [],
      treeSetting: {
        ...commonTreeSetting,
        listTreeView: 'authorization',
        dataSource: authorizationTreeDataSource,
        readOnly: true,
        settingsCacheKey: `user-authorization-tree:${this.user}`,
        treeIcon: 'nav-monitors',
        treeTitle: this.$t('AssetTree'),
        callback: {
          onSelected: (event, node) => this.handleAuthorizationSelected(node),
          onSearchStateChange
        }
      },
      additionalTreeViews: [
        {
          icon: 'nav-shapes',
          name: TYPE_TREE_NAME,
          title: this.$t('TypeTree'),
          treeComponent: 'XTree',
          treeSetting: {
            ...commonTreeSetting,
            amountInLabel: true,
            amountPredicate: (node) =>
              String(node?.id) === 'ROOT' ||
              ['category', 'type', 'platform'].includes(node?.meta?.type),
            assetIconMode: 'type',
            amountTypes: ['category', 'type', 'platform'],
            childrenPagination: false,
            listTreeView: 'types',
            dataSource: typeTreeDataSource,
            edit: {
              drag: {
                isMove: false
              }
            },
            initialExpandedKeys: ({ nodes }) =>
              nodes.flatMap((root) => [
                root.id,
                ...(root.children || [])
                  .filter((child) => child.meta?.type === 'category')
                  .map((child) => child.id)
              ]),
            lazyLoad: false,
            readOnly: true,
            settingsCacheKey: `user-type-tree:${this.user}`,
            treeIcon: 'nav-shapes',
            treeTitle: this.$t('TypeTree'),
            callback: {
              onSearchStateChange,
              onSelected: (event, node) => this.handleTypeSelected(node)
            }
          }
        },
        {
          icon: 'action-star',
          name: FAVORITE_TREE_NAME,
          getListUrl: () => this.favoriteTableUrl,
          title: this.$t('FavoriteTree'),
          treeComponent: 'NodeAssetTree',
          treeSetting: {
            ...commonTreeSetting,
            beforeRemove: this.confirmFavoriteFolderRemove,
            listTreeView: 'favorites',
            dataSource: favoriteTreeDataSource,
            getNodeAmountTitle: () => this.$t('TreeAmountTipFavorites'),
            edit: { drag: { isMove: canEditFavorites } },
            disableMove: (node) => !this.isEditableFavoriteFolderNode(node),
            showDragHandle: canEditFavorites,
            showMenuButton: canEditFavorites,
            alignContextMenuToRow: true,
            expandRootInGlobalOrg: true,
            getNodeLabel: (node) =>
              node?.meta?.data?.is_root
                ? this.$t('FavoriteTreeRoot')
                : node?.name || node?.meta?.data?.value || '',
            hasRightMenu: canEditFavorites,
            readOnly: !canEditFavorites,
            settingsCacheKey: `user-favorite-tree:${this.user}`,
            showCreate: (node) => this.isFavoriteFolderNode(node),
            showDelete: (node) => this.isEditableFavoriteFolderNode(node),
            showMenu: (node) => this.isFavoriteFolderNode(node),
            showUpdate: (node) => this.isEditableFavoriteFolderNode(node),
            callback: {
              beforeManualRefresh: canEditFavorites ? this.reconcileFavorites : undefined,
              onSearchStateChange,
              onSelected: (event, node, context) => this.handleFavoriteSelected(node, context)
            }
          }
        }
      ],
      tableConfig: {
        url: this.tableUrl,
        ...(canEditFavorites
          ? {
              axiosConfig: { raw: 1, params: workbenchParams },
              // Search tags are submitted explicitly, never on each keystroke.
              searchDelay: 0,
              preserveSortOnSearch: true
            }
          : {}),
        hasTree: true,
        columnsExtra: ['view_account'],
        columnsExclude: ['spec_info'],
        columns: [...assetFields, 'view_account', 'actions'],
        columnsShow: {
          min: ['name', 'address', 'accounts'],
          default: ['name', 'address', 'platform', 'view_account', 'actions']
        },
        columnsMeta: {
          name: {
            minWidth: '140px',
            ...this.name
          },
          address: {
            minWidth: '160px'
          },
          platform: {
            minWidth: '120px',
            formatter: PlatformFormatter
          },
          labels: {
            formatterArgs: {
              showEditBtn: false
            }
          },
          actions: {
            ...this.actions
          },
          view_account: {
            label: this.$t('Accounts'),
            formatter: AccountInfoFormatter,
            width: '100px'
          },
          connectivity: connectivityMeta,
          comment: { ...this.comment }
        }
      },
      headerActions: {
        hasBulkDelete: false,
        hasBulkUpdate: false,
        hasCreate: false,
        hasExport: false,
        hasImport: false,
        hasLeftActions: canEditFavorites,
        hasMoreActions: canEditFavorites,
        extraMoreActions: canEditFavorites
          ? [
              {
                name: 'batchFavorite',
                title: this.$t('BatchFavorite'),
                icon: 'action-star',
                can: ({ selectedRows }) => selectedRows.length > 0,
                callback: ({ selectedRows, trigger }) =>
                  this.$emit('batch-favorite-request', [...selectedRows], trigger)
              },
              {
                name: 'batchUnfavorite',
                title: this.$t('BatchUnfavorite'),
                icon: 'action-star-minus',
                can: ({ selectedRows }) => selectedRows.length > 0,
                callback: ({ selectedRows }) =>
                  this.$emit('batch-unfavorite-request', [...selectedRows])
              }
            ]
          : []
      }
    }
  },
  computed: {
    favoriteTableUrl() {
      return `/api/v1/perms/users/${this.user}/nodes/favorite/assets/`
    }
  },
  methods: {
    handleSelectionChange(rows) {
      this.selectedRows = Array.isArray(rows) ? [...rows] : []
      this.$emit('selection-change', this.selectedRows)
    },
    isFavoriteFolderNode(node) {
      return node?.meta?.type === 'node'
    },
    isEditableFavoriteFolderNode(node) {
      const folder = node?.meta?.data
      return (
        this.isFavoriteFolderNode(node) &&
        !!folder?.id &&
        !folder.is_root &&
        folder.id !== FAVORITE_ROOT_ID
      )
    },
    canAddFavoriteAssets(node) {
      return (
        this.allowFavoriteEdit &&
        this.user === 'self' &&
        this.activeTreeName === FAVORITE_TREE_NAME &&
        this.isEditableFavoriteFolderNode(node)
      )
    },
    handleAddFavoriteAssets(node, close) {
      close?.()
      this.$emit('favorite-assets-request', node)
    },
    handleTreeViewChange(payload) {
      const name = payload?.name || payload?.item?.name
      if (!name) {
        return
      }
      if (name === this.activeTreeName) {
        return
      }
      this.activeTreeName = name
      const url = name === FAVORITE_TREE_NAME ? this.favoriteTableUrl : this.tableUrl
      this.$refs.AssetTreeTable?.updateTableUrl(url)
      this.$emit('tree-view-change', name)
    },
    handleAuthorizationSelected(node) {
      if (this.onSelected) {
        this.onSelected(node, this)
        return
      }
      const id = node?.meta?.data?.id
      // A different path triggers OPTIONS and column initialization before
      // the table can show loading. Only change the query for real nodes.
      const useNodeFilter =
        this.user === 'self' && id && id !== 'ungrouped' && node.meta.type === 'node'
      const url = useNodeFilter
        ? addUserAssetUrlParams(this.tableUrl, { node_id: id })
        : getAuthorizationAssetsUrl(this.tableUrl, node)
      this.$refs.AssetTreeTable?.updateTableUrl(url)
    },
    handleFavoriteSelected(node, { refresh } = {}) {
      this.$refs.AssetTreeTable?.updateTableUrl(
        getFavoriteAssetsUrl(this.favoriteTableUrl, node),
        refresh
      )
    },
    handleTypeSelected(node) {
      this.$refs.AssetTreeTable?.updateTableUrl(getTypeAssetsUrl(this.tableUrl, node))
    },
    async confirmFavoriteFolderRemove(node, { amount } = {}) {
      if (Number.isFinite(amount) && amount > 0) {
        this.$message.warning(this.$t('FavoriteFolderDeleteBlocked'))
        return false
      }
      try {
        await this.$confirm(
          this.$t('FavoriteFolderDeleteConfirm', { name: node?.name || '' }),
          this.$t('Delete'),
          { type: 'warning' }
        )
        return true
      } catch {
        return false
      }
    },
    handleFavoriteTreeMutated(operation, folder) {
      this.$emit('favorite-tree-change', { folder, operation })
    },
    async reconcileFavorites() {
      await this.$axios.post('/api/v1/assets/favorite-assets/reconcile/', {})
      this.handleFavoriteTreeMutated('reconcile')
    },
    refreshFavoriteTree() {
      return this.$refs.AssetTreeTable?.refreshTreeView(FAVORITE_TREE_NAME)
    },
    reloadTable() {
      return this.$refs.AssetTreeTable?.reloadTable()
    },
    toggleRowSelection(row, isSelected) {
      return this.$refs.AssetTreeTable?.toggleRowSelection(row, isSelected)
    }
  }
}
</script>

<style scoped>
.row_disabled,
.row_disabled:hover,
.row_disabled:hover > td {
  cursor: not-allowed;
  background-color: rgba(192, 196, 204, 0.28) !important;
}
</style>
