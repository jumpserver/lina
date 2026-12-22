<template>
  <AssetDialog
    v-if="visible"
    ref="assetDialog"
    v-bind="$attrs"
    :additional-tree-views="additionalTreeViews"
    :base-url="baseUrl"
    :can-select="canSelect"
    :node-selection="nodeSelection"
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
import { isDescendant, loadNodeAssetIds, nodeAssetIds } from './nodeSelection'
import {
  FAVORITE_TREE_NAME,
  TYPE_TREE_NAME,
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
    nodeValue: Array,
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
    const favoriteTreeDataSource = createUserFavoriteTreeDataSource(this.$axios, user)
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

    return {
      selectedNodes: [...(this.nodeValue || [])],
      nodeRequest: null,
      treeSetting: {
        ...commonTreeSetting,
        nodeCheckbox: this.nodeValue && {
          visible: (node) => node.meta?.type === 'node' && hasUUID(String(node.meta.data?.id)),
          props: this.nodeCheckboxProps,
          change: this.toggleNode
        },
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
    inheritedIds() {
      return nodeAssetIds(this.selectedNodes)
    },
    nodeSelection() {
      if (!this.nodeValue) return null
      return {
        nodes: this.selectedNodes,
        assetIds: this.inheritedIds,
        remove: this.removeNode,
        loading: !!this.nodeRequest
      }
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
      return copyUrlQuery(this.baseUrl, this.favoriteBaseUrl)
    }
  },
  beforeUnmount() {
    this.nodeRequest?.abort()
  },
  methods: {
    nodeCheckboxProps(node) {
      const key = node.meta.data.tree_key
      const inherited = this.selectedNodes.some((n) => isDescendant(key, n.key))
      return {
        modelValue: inherited || this.selectedNodes.some((n) => n.key === key),
        disabled: inherited || !!this.nodeRequest,
        indeterminate: this.selectedNodes.some((n) => isDescendant(n.key, key)),
        title: this.$t('AssetScopeWithDescendants')
      }
    },
    removeNode(id) {
      this.selectedNodes = this.selectedNodes.filter((n) => n.id !== id)
    },
    async toggleNode(node, checked) {
      const { id, tree_key: key } = node.meta.data
      if (!checked) return this.removeNode(id)
      if (this.nodeRequest) return
      const controller = new AbortController()
      this.nodeRequest = controller
      try {
        const assetIds = await loadNodeAssetIds(this.$axios, this.baseUrl, node, controller.signal)
        if (controller.signal.aborted) return
        if (!assetIds.length) {
          this.$message.warning(`${node.name} (${this.$t('NoData')})`)
          return
        }
        this.selectedNodes = [
          ...this.selectedNodes.filter((n) => !isDescendant(n.key, key)),
          { id, key, name: node.name, assetIds }
        ]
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
      if (!this.nodeValue) return this.$emit('confirm', assetIds, assetRows)
      this.$emit('confirm', assetIds, assetRows, this.selectedNodes)
    },
    handleCancel() {
      this.$emit('update:visible', false)
      this.$emit('cancel')
    }
  }
}
</script>
