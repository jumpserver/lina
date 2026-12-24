<template>
  <AssetDialog
    v-if="visible"
    ref="assetDialog"
    v-bind="$attrs"
    :additional-tree-views="additionalTreeViews"
    :base-url="baseUrl"
    :can-select="canSelect"
    :batch-selection="batchSelection"
    :page-size="pageSize"
    :plain-text-cells="plainTextCells"
    :remember-tree-view="false"
    :show-selected-items="showSelectedItems"
    :title="dialogTitle"
    :tree-setting="treeSetting"
    :value="value"
    :visible="visible"
    @cancel="handleCancel"
    @confirm="handleConfirm"
    @tree-view-change="handleTreeViewChange"
    @update:visible="$emit('update:visible', $event)"
  />
</template>

<script>
import AssetDialog from '@/components/Apps/AssetSelect/dialog.vue'
import { hasUUID } from '@/utils/common/index'
import { isDescendant, loadNodeAssets } from './nodeSelection'
import {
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

const DEFAULT_FAVORITE_ASSETS_URL = '/api/v1/perms/users/self/nodes/favorite/assets/'

function copyUrlQuery(sourceUrl, targetUrl) {
  const source = new URL(sourceUrl, location.origin)
  const target = new URL(targetUrl, location.origin)
  const sourceKeys = new Set(source.searchParams.keys())

  sourceKeys.forEach((key) => target.searchParams.delete(key))
  source.searchParams.forEach((value, key) => target.searchParams.append(key, value))
  return `${target.pathname}${target.search}`
}

export default {
  name: 'UserAssetSelectDialog',
  components: { AssetDialog },
  inheritAttrs: false,
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    value: {
      type: Array,
      default: () => []
    },
    allowNodes: Boolean,
    initialBatch: Object,
    initialRows: Array,
    title: {
      type: String,
      default: ''
    },
    baseUrl: {
      type: String,
      default: '/api/v1/perms/users/self/assets/'
    },
    favoriteBaseUrl: {
      type: String,
      default: DEFAULT_FAVORITE_ASSETS_URL
    },
    canSelect: {
      type: Function,
      default: () => true
    },
    pageSize: {
      type: Number,
      default: 10
    },
    plainTextCells: {
      type: Boolean,
      default: true
    },
    showSelectedItems: {
      type: Boolean,
      default: true
    },
    settingsCacheKey: {
      type: String,
      default: 'user-asset-select-dialog'
    }
  },
  emits: ['cancel', 'confirm', 'update:visible'],
  data() {
    const user = 'self'
    const authorizationTreeDataSource = createUserAuthorizationTreeDataSource(this.$axios, user)
    const favoriteTreeDataSource = createUserFavoriteTreeDataSource(this.$axios, user, {
      authorizedOnly: true
    })
    const typeTreeDataSource = createUserTypeTreeDataSource(this.$axios, user)
    const commonTreeSetting = {
      childrenPagination: true,
      countResource: 'asset',
      defaultMetricMode: 'asset_all',
      fillHeight: true,
      hasRightMenu: false,
      metricModes: ['asset_all'],
      notShowBuiltinTree: true,
      readOnly: true,
      selectSyncToRoute: false,
      showAssetOrder: false,
      showAssets: false,
      showAssetScope: false,
      showCollapse: true,
      showMenu: false,
      showMetrics: false,
      showNodeActions: false,
      showPermissionScope: false,
      showRefresh: true,
      showSearch: false,
      treeComponent: 'NodeAssetTree',
      edit: {
        drag: {
          isMove: false
        }
      }
    }

    const selectedNodes = []
    const manualRows = new Map(this.initialRows?.map((row) => [row.id, row]))
    const excludedIds = new Set()
    if (this.initialBatch) {
      // The sidebar may have unchecked or removed assets since the last confirmation.
      const checkedIds = new Set(this.value)
      for (const node of this.initialBatch.nodes) {
        if (!node.assets.some((row) => checkedIds.has(row.id))) continue
        selectedNodes.push(node)
        for (const { id } of node.assets) {
          if (!checkedIds.has(id)) excludedIds.add(id)
          if (!this.initialBatch.manualIds.has(id)) manualRows.delete(id)
        }
      }
    }
    return {
      selectedNodes,
      manualRows,
      excludedIds,
      nodeRequest: null,
      treeSetting: {
        ...commonTreeSetting,
        nodeCheckbox: this.allowNodes
          ? {
              visible: (node) => node.meta?.type === 'node' && hasUUID(String(node.meta.data?.id)),
              props: this.nodeCheckboxProps,
              change: this.toggleNode
            }
          : undefined,
        dataSource: authorizationTreeDataSource,
        settingsCacheKey: `${this.settingsCacheKey}:authorization-tree`,
        treeIcon: 'nav-monitors',
        treeTitle: this.$t('AuthorizationTree'),
        callback: {
          onSelected: (event, node) => this.handleAuthorizationSelected(node)
        }
      },
      additionalTreeViews: [
        {
          icon: 'action-star',
          name: FAVORITE_TREE_NAME,
          getListUrl: () => this.favoriteAssetsUrl,
          title: this.$t('FavoriteTree'),
          treeComponent: 'NodeAssetTree',
          treeSetting: {
            ...commonTreeSetting,
            dataSource: favoriteTreeDataSource,
            countPreview: { icon: 'action-star', label: this.$t('FavoriteTreeRoot') },
            getNodeAmountTitle: () => this.$t('TreeAmountTipFavorites'),
            expandRootInGlobalOrg: true,
            getNodeLabel: (node) =>
              node?.meta?.data?.is_root
                ? this.$t('FavoriteTreeRoot')
                : node?.name || node?.meta?.data?.value || '',
            settingsCacheKey: `${this.settingsCacheKey}:favorite-tree`,
            treeIcon: 'action-star',
            treeTitle: this.$t('FavoriteTree'),
            callback: {
              onSelected: (event, node) => this.handleFavoriteSelected(node)
            }
          }
        },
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
            dataSource: typeTreeDataSource,
            expandRootInGlobalOrg: true,
            lazyLoad: false,
            settingsCacheKey: `${this.settingsCacheKey}:type-tree`,
            treeIcon: 'nav-shapes',
            treeTitle: this.$t('TypeTree'),
            callback: {
              onSelected: (event, node) => this.handleTypeSelected(node)
            }
          }
        }
      ]
    }
  },
  computed: {
    // Keep manual picks independent so removing one batch preserves other sources.
    nodeAssets() {
      const rows = new Map()
      for (const node of this.selectedNodes) {
        for (const row of node.assets) rows.set(row.id, row)
      }
      return rows
    },
    activeNodes() {
      return this.selectedNodes.filter((node) =>
        node.assets.some((row) => !this.excludedIds.has(row.id))
      )
    },
    selectedRows() {
      const rows = new Map(this.nodeAssets)
      for (const id of this.excludedIds) rows.delete(id)
      for (const [id, row] of this.manualRows) rows.set(id, row)
      return rows
    },
    batchSelection() {
      if (!this.allowNodes) return null
      return { rows: this.selectedRows, toggle: this.toggleAsset, loading: !!this.nodeRequest }
    },
    dialogTitle() {
      return (
        this.title ||
        this.$t('ResourceSelectDialogTitle', {
          resource: this.$t('Asset')
        })
      )
    },
    favoriteAssetsUrl() {
      return addUserAssetUrlParams(copyUrlQuery(this.baseUrl, this.favoriteBaseUrl), {
        authorized_only: 1
      })
    }
  },
  beforeUnmount() {
    this.nodeRequest?.abort()
  },
  methods: {
    nodeCheckboxProps(node) {
      const key = node.meta.data.tree_key
      const selected = this.activeNodes.find((n) => n.key === key)
      const inherited = this.activeNodes.some((n) => isDescendant(key, n.key))
      const partial = selected?.assets.some((row) => this.excludedIds.has(row.id))
      return {
        modelValue: inherited || (!!selected && !partial),
        disabled: inherited || !!this.nodeRequest,
        indeterminate: partial || this.activeNodes.some((n) => isDescendant(n.key, key)),
        title: this.$t('AssetScopeWithDescendants')
      }
    },
    toggleAsset(row, checked) {
      if (checked) {
        this.excludedIds.delete(row.id)
        if (!this.nodeAssets.has(row.id)) this.manualRows.set(row.id, row)
      } else {
        this.manualRows.delete(row.id)
        if (this.nodeAssets.has(row.id)) this.excludedIds.add(row.id)
      }
    },
    async toggleNode(node, checked) {
      const { id, tree_key: key } = node.meta.data
      if (!checked) {
        this.selectedNodes = this.selectedNodes.filter((n) => n.id !== id)
        return
      }
      if (this.nodeRequest) return
      const controller = new AbortController()
      this.nodeRequest = controller
      try {
        const assets = await loadNodeAssets(this.$axios, this.baseUrl, node, controller.signal)
        if (controller.signal.aborted) return
        if (!assets.length) {
          this.$message.warning(`${node.name} (${this.$t('NoData')})`)
          return
        }
        this.selectedNodes = [
          ...this.activeNodes.filter((n) => n.id !== id && !isDescendant(n.key, key)),
          { id, key, assets }
        ]
        for (const row of assets) this.excludedIds.delete(row.id)
      } catch {
        if (!controller.signal.aborted) this.$message.error(this.$t('LoadFailed'))
      } finally {
        this.nodeRequest = null
      }
    },
    handleTreeViewChange(payload) {
      const name = payload?.name || payload?.item?.name
      if (!name) {
        return
      }
      const url = name === FAVORITE_TREE_NAME ? this.favoriteAssetsUrl : this.baseUrl
      this.$refs.assetDialog?.updateTableUrl(url)
    },
    handleAuthorizationSelected(node) {
      this.$refs.assetDialog?.updateTableUrl(getAuthorizationAssetsUrl(this.baseUrl, node))
    },
    handleFavoriteSelected(node) {
      this.$refs.assetDialog?.updateTableUrl(getFavoriteAssetsUrl(this.favoriteAssetsUrl, node))
    },
    handleTypeSelected(node) {
      this.$refs.assetDialog?.updateTableUrl(getTypeAssetsUrl(this.baseUrl, node))
    },
    handleConfirm(assetIds, assetRows) {
      if (this.allowNodes && this.activeNodes.length) {
        this.$emit('confirm', assetIds, assetRows, {
          nodes: this.activeNodes,
          manualIds: new Set(this.manualRows.keys())
        })
        return
      }
      this.$emit('confirm', assetIds, assetRows)
    },
    handleCancel() {
      this.$emit('update:visible', false)
      this.$emit('cancel')
    }
  }
}
</script>
