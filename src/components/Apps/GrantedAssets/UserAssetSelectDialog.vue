<template>
  <AssetDialog
    v-if="visible"
    ref="assetDialog"
    v-bind="$attrs"
    :additional-tree-views="additionalTreeViews"
    :base-url="assetsUrl"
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
  >
    <template #before-table><slot name="before-table" /></template>
  </AssetDialog>
</template>

<script>
import { shallowReactive } from 'vue'
import AssetDialog from '@/components/Apps/AssetSelect/dialog.vue'
import { hasUUID } from '@/utils/common/index'
import { addNodeRows, countSelectedByNode, loadNodeAssets, uncheckNode } from './nodeSelection'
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

    const rows = new Map(this.initialRows?.map((row) => [row.id, row]))
    const checked = new Set(this.value)
    return {
      rows: shallowReactive(rows),
      excludedIds: new Set([...rows.keys()].filter((id) => !checked.has(id))),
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
    assetsUrl() {
      return this.allowNodes
        ? addUserAssetUrlParams(this.baseUrl, { include_node_paths: 1 })
        : this.baseUrl
    },
    selectedRows() {
      const rows = new Map(this.rows)
      for (const id of this.excludedIds) rows.delete(id)
      return rows
    },
    selectedCounts() {
      return countSelectedByNode(this.selectedRows.values())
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
      return addUserAssetUrlParams(copyUrlQuery(this.assetsUrl, this.favoriteBaseUrl), {
        authorized_only: 1
      })
    }
  },
  beforeUnmount() {
    this.nodeRequest?.abort()
  },
  methods: {
    nodeCheckboxProps(node, total) {
      const count = this.selectedCounts.get(node.meta.data.tree_key) || 0
      return {
        modelValue: count > 0 && count === total,
        indeterminate: count > 0 && count !== total,
        disabled: !!this.nodeRequest,
        title: this.$t('AssetScopeWithDescendants')
      }
    },
    toggleAsset(row, checked) {
      const current = this.rows.get(row.id)
      if (checked) {
        if (!current) this.rows.set(row.id, { ...row, manual: true })
        this.excludedIds.delete(row.id)
      } else if (!current?.selectedPaths?.length) {
        this.rows.delete(row.id)
      } else {
        if (current.manual) this.rows.set(row.id, { ...current, manual: false })
        this.excludedIds.add(row.id)
      }
    },
    async toggleNode(node, checked) {
      if (this.nodeRequest) return
      if (!checked) {
        uncheckNode(this.rows, node.meta.data.tree_key)
        return
      }
      const controller = new AbortController()
      this.nodeRequest = controller
      try {
        const assets = await loadNodeAssets(this.$axios, this.assetsUrl, node, controller.signal)
        if (controller.signal.aborted) return
        if (!assets.length) {
          this.$message.warning(`${node.name} (${this.$t('NoData')})`)
          return
        }
        addNodeRows(this.rows, node, assets)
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
      const url = name === FAVORITE_TREE_NAME ? this.favoriteAssetsUrl : this.assetsUrl
      this.$refs.assetDialog?.updateTableUrl(url)
    },
    handleAuthorizationSelected(node) {
      this.$refs.assetDialog?.updateTableUrl(getAuthorizationAssetsUrl(this.assetsUrl, node))
    },
    handleFavoriteSelected(node) {
      this.$refs.assetDialog?.updateTableUrl(getFavoriteAssetsUrl(this.favoriteAssetsUrl, node))
    },
    handleTypeSelected(node) {
      this.$refs.assetDialog?.updateTableUrl(getTypeAssetsUrl(this.assetsUrl, node))
    },
    handleConfirm(assetIds, assetRows) {
      this.$emit('confirm', assetIds, assetRows)
    },
    handleCancel() {
      this.$emit('update:visible', false)
      this.$emit('cancel')
    }
  }
}
</script>
