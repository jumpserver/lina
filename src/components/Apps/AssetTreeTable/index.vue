<template>
  <TreeTable
    v-bind="$attrs"
    ref="TreeList"
    v-model:active-menu="treeTabConfig.activeMenu"
    :component="treeComponent"
    :table-config="tableConfig"
    :list-search="listSearch"
    :tree-tab-config="visibleTreeTabConfig"
    :mount-tree="mountTree && visibleTreeTabConfig.submenu.length > 0"
    :tree-initial-max-width="treeInitialMaxWidth"
    :tree-width="treeWidth"
    mobile-tree-overlay
    class="asset-tree-table"
    @list-refresh="syncListScope"
    @tree-init-finish="restoreInitialLabel"
  >
    <template v-if="$slots.table" #table>
      <slot name="table" />
    </template>
    <template v-if="$slots['search-after']" #search-after>
      <slot name="search-after" />
    </template>
    <template #rMenu="slotProps">
      <div>
        <slot name="rMenu" v-bind="slotProps" />
      </div>
    </template>
  </TreeTable>
</template>

<script>
import {
  NODE_TREE_METRICS_URL,
  createTypeTreeMetricsLoader,
  typeTreeStructureUrl
} from '@/components/Tree/metrics'
import TreeTable from '../../Table/TreeTable/index.vue'
import { useTreeListSearch } from '@/components/Tree/listSearch'
import { categorySubtree } from './typeTree'
import { createXTreeSetting, X_TREE_LOAD_MODES } from '@/components/Tree/XTree/config'
import {
  getShowCurrentAssetValue,
  setRouterQuery,
  setUrlParam,
  updateUrlParams
} from '@/utils/common/index'

const NODE_ASSET_SEARCH_URL = '/api/v1/assets/node-assets/tree/search/'
const NODE_TREE_PAGE_SIZE = 100

export default {
  components: {
    TreeTable
  },
  props: {
    url: {
      type: String,
      default: '/api/v1/assets/assets/'
    },
    typeUrl: {
      type: String,
      default: '/api/v1/assets/nodes/category/tree/'
    },
    nodeUrl: {
      type: String,
      default: '/api/v1/assets/nodes/'
    },
    treeUrl: {
      type: String,
      default: '/api/v1/assets/nodes/children/tree/'
    },
    treeAmountUrl: {
      type: String,
      default: NODE_TREE_METRICS_URL
    },
    treeUrlQuery: {
      type: Object,
      default: () => ({})
    },
    treeSetting: {
      type: Object,
      default: () => ({})
    },
    additionalTreeViews: {
      type: Array,
      default: () => []
    },
    tableConfig: {
      type: Object,
      default: () => ({})
    },
    showAssets: {
      type: Boolean,
      default: false
    },
    mountTree: {
      type: Boolean,
      default: true
    },
    treeWidth: String,
    treeInitialMaxWidth: {
      type: Number,
      default: 320
    },
    rememberTreeView: {
      type: Boolean,
      default: true
    }
  },
  setup(props) {
    const url = props.treeSetting.url || props.tableConfig.url || props.url
    const scope = props.treeSetting.searchPreferenceScope || 'list'
    return { listSearch: useTreeListSearch(scope, url) }
  },
  data() {
    const showAssets = this.treeSetting?.showAssets || this.showAssets
    const treeUrlQuery = this.setTreeUrlQuery()
    const isAssetNodeTree = this.treeUrl.includes('/api/v1/assets/nodes/')
    const assetTreeUrl = `${this.treeUrl}${treeUrlQuery ? `?${treeUrlQuery}` : ''}`
    const assetTreeWithAssetsUrl = showAssets
      ? setUrlParam(assetTreeUrl, isAssetNodeTree ? 'include_assets' : 'assets', '1')
      : assetTreeUrl
    const assetTreeLazyUrl = setUrlParam(
      assetTreeWithAssetsUrl,
      isAssetNodeTree ? 'include_asset_count' : 'asset_amount',
      '0'
    )
    const isGlobalOrg = this.$store.getters.currentOrgIsRoot
    const paginateNodeChildren = isAssetNodeTree && !showAssets
    const assetTreeChildrenUrl = paginateNodeChildren
      ? setUrlParam(assetTreeLazyUrl, 'node_page_size', NODE_TREE_PAGE_SIZE)
      : assetTreeLazyUrl
    let assetTreeStructureUrl =
      isAssetNodeTree || showAssets
        ? assetTreeChildrenUrl
        : setUrlParam(assetTreeChildrenUrl, 'all', 'all')
    if (!showAssets && !isAssetNodeTree) {
      assetTreeStructureUrl = setUrlParam(assetTreeStructureUrl, 'compact', '1')
    }
    const assetTreeAmountUrl = isAssetNodeTree ? this.treeAmountUrl : ''
    const searchAssetTree = isAssetNodeTree
      ? ({ keyword, limit, signal, target, requestOptions }) =>
          this.$axios.get(NODE_ASSET_SEARCH_URL, {
            ...requestOptions,
            params: {
              limit,
              search: keyword,
              target: target === 'node' || !showAssets ? 'node' : 'all'
            },
            signal
          })
      : undefined
    const typeTreeParams = new URLSearchParams()
    if (this.treeSetting.typeTreeShowAssets ?? showAssets) typeTreeParams.set('assets', '1')
    if (this.treeSetting.countResource) {
      typeTreeParams.set('count_resource', this.treeSetting.countResource)
    }
    const typeTreeUrl = typeTreeStructureUrl(
      `${this.typeUrl}${typeTreeParams.size ? `?${typeTreeParams}` : ''}`
    )
    const category = this.treeSetting.typeTreeCategory
    const loadTypeTree = async ({ keyword, limit, signal, tree }) => {
      const response = keyword
        ? await this.$axios.get(typeTreeUrl, { params: { search: keyword, limit }, signal })
        : await tree.requestTree(typeTreeUrl, {}, { signal })
      return category ? categorySubtree(tree.getResponseNodes(response), category) : response
    }
    return {
      labelRestored: false,
      treeComponent: 'TabTree',
      treeTabConfig: {
        activeMenu: category ? 'BuiltinTree' : 'CustomTree',
        rememberActiveMenu: !category && this.rememberTreeView,
        treeComponent: 'XTree',
        submenu: [
          {
            title:
              this.treeSetting?.treeTitle ||
              (this.treeSetting?.treeComponent === 'NodeAssetTree'
                ? this.$t('NodeAssetTree')
                : this.$t('NodeTree')),
            name: 'CustomTree',
            icon:
              this.treeSetting?.treeIcon ||
              (this.treeSetting?.treeComponent === 'NodeAssetTree'
                ? 'nav-monitors'
                : 'nav-network'),
            treeComponent: this.treeSetting?.treeComponent || 'XTree',
            treeSetting: createXTreeSetting({
              showAssets,
              listTreeView: this.treeSetting.treeComponent === 'NodeAssetTree' ? 'assets' : 'nodes',
              nodeIndent: 11.2, // 80% of the 14px folder icon.
              isAssetTree: true,
              showAssetScopeListHint: true,
              showMenu: false,
              showRefresh: true,
              showCollapse: this.treeSetting?.showCollapse !== false,
              showCreate: true,
              showUpdate: true,
              showDelete: true,
              hasRightMenu: true,
              showSearch: true,
              url: this.url,
              nodeUrl: this.nodeUrl,
              treeUrl: assetTreeChildrenUrl,
              structureUrl: assetTreeStructureUrl,
              countUrl: assetTreeAmountUrl,
              childrenPagination: paginateNodeChildren,
              initialExpandedKeys: isAssetNodeTree && isGlobalOrg ? [] : null,
              loadMode:
                isAssetNodeTree || showAssets ? X_TREE_LOAD_MODES.LAZY : X_TREE_LOAD_MODES.EAGER,
              search: searchAssetTree,
              callback: {
                onSelected: (event, treeNode, context) =>
                  this.getAssetsUrl(treeNode, context?.assetScope, context?.refresh),
                onSelectionClear: () => this.clearTreeSelectionFilters(),
                onAssetScopeChange: (assetScope, currentNode) => {
                  if (!currentNode) {
                    this.updateAssetScopeUrl(assetScope)
                  }
                },
                beforeRefresh: () => {
                  if (this.treeSetting.selectSyncToRoute === false) return
                  const query = { ...this.$route.query, node_id: '', asset_id: '' }
                  setTimeout(() => {
                    setRouterQuery(this, `?${new URLSearchParams(query)}`, {
                      browserOnly: true
                    })
                  }, 100)
                }
              },
              ...this.treeSetting
            })
          },
          {
            title: this.$t('TypeTree'),
            icon: 'nav-shapes',
            name: 'BuiltinTree',
            treeComponent: 'XTree',
            treeSetting: createXTreeSetting({
              showRefresh: true,
              showCollapse: true,
              amountInLabel:
                typeTreeUrl === this.typeUrl && this.treeSetting.countResource !== 'none',
              loadNodeAmounts: createTypeTreeMetricsLoader(
                this.$axios,
                this.typeUrl,
                this.treeSetting.countResource || 'asset'
              ),
              listTreeView: 'types',
              normalizeListTree: category
                ? (response) => categorySubtree(response.results, category)
                : undefined,
              assetIconMode: 'type',
              amountTypes: ['category', 'type', 'platform'],
              countResource: this.treeSetting.countResource || 'asset',
              countTitle: this.treeSetting.countTitle,
              countIcon: this.treeSetting.countIcon,
              getNodeAmountTitle: this.treeSetting.getNodeAmountTitle,
              showCountToggle: this.treeSetting.showCountToggle,
              showAssets: false,
              showSearch: this.treeSetting.showSearch !== false,
              searchPreferenceScope: this.treeSetting.searchPreferenceScope,
              search: loadTypeTree,
              loadRoot: category ? loadTypeTree : undefined,
              expandRootInGlobalOrg: Boolean(category),
              lazyLoad: false,
              customTreeHeaderName: this.$t('TypeTree'),
              url: this.typeUrl,
              nodeUrl: this.treeSetting?.nodeUrl || this.nodeUrl,
              treeUrl: typeTreeUrl,
              callback: {
                onSelected: (event, treeNode) => this.getAssetsUrl(treeNode),
                onSelectionClear: () => this.updateTableUrl(this.treeSetting.url || this.url)
              },
              edit: {
                drag: {
                  isMove: false
                }
              }
            })
          },
          ...this.additionalTreeViews.map((item) => ({
            ...item,
            treeComponent: item.treeComponent || 'XTree',
            treeSetting: createXTreeSetting({
              searchPreferenceScope: this.treeSetting.searchPreferenceScope,
              listTreeView: item.treeComponent === 'UserTree' ? 'users' : undefined,
              ...item.treeSetting
            })
          })),
          ...(!category && this.listSearch?.supportsLabels && this.$hasPerm('labels.view_label')
            ? [this.createLabelTree()]
            : [])
        ]
      }
    }
  },
  computed: {
    visibleTreeTabConfig() {
      if (this.treeSetting.showAccountScope) {
        // Account lists can be viewed independently of the asset and node catalogs.
        const assets = this.$hasPerm('assets.view_asset')
        const nodes = assets && this.$hasPerm('assets.view_node')
        const submenu = this.treeTabConfig.submenu.filter(({ name }) => {
          if (name === 'CustomTree') return nodes
          if (name === 'BuiltinTree') return assets && !this.treeSetting.notShowBuiltinTree
          return true
        })
        return { ...this.treeTabConfig, submenu }
      }
      // Category tabs have a single tree rooted at the current asset category.
      if (this.treeSetting.typeTreeCategory) {
        return {
          ...this.treeTabConfig,
          submenu: this.treeTabConfig.submenu.filter((item) => item.name === 'BuiltinTree')
        }
      }
      if (!this.treeSetting.notShowBuiltinTree) {
        return this.treeTabConfig
      }
      return {
        ...this.treeTabConfig,
        submenu: this.treeTabConfig.submenu.filter((item) => item.name !== 'BuiltinTree')
      }
    }
  },
  mounted() {
    const treeSetting = this.treeTabConfig.submenu[0].treeSetting
    treeSetting.hasRightMenu = !this.currentOrgIsRoot
    treeSetting.showCreate = this.$hasPerm('assets.add_node')
    treeSetting.showUpdate = this.$hasPerm('assets.change_node')
    treeSetting.showDelete = this.$hasPerm('assets.delete_node')
  },
  methods: {
    createLabelTree() {
      const isPermission = this.treeSetting.showPermissionScope
      const isAccount = this.treeSetting.countResource === 'account'
      const countTitle = isPermission
        ? this.$t('NodeAssetTreeMetricPermission')
        : isAccount
          ? this.$t('TreeAccountScope')
          : this.$t('NodeAssetTreeMetricAsset')
      const { label_key: key, label_value: value, untagged } = this.$route.query
      let focus = null
      if (this.treeSetting.searchPreferenceScope !== 'asset-select') {
        if (untagged === '1') {
          focus = { untagged: true }
        } else if (typeof key === 'string' && key) {
          focus = { key, value: typeof value === 'string' ? value : undefined }
        }
      }
      return {
        title: this.$t('LabelTree'),
        name: 'LabelTree',
        icon: 'nav-tag',
        treeSetting: createXTreeSetting({
          listTreeView: 'labels',
          initialLabel: focus,
          initialAmountFilters: this.treeSetting.initialAmountFilters,
          loadMode: X_TREE_LOAD_MODES.LAZY,
          childrenPagination: true,
          expandRootInGlobalOrg: true,
          readOnly: true,
          hasRightMenu: false,
          showDefaultMenu: false,
          showMenuButton: false,
          showMenu: false,
          showRefresh: true,
          showCollapse: true,
          showSearch: true,
          searchPreferenceScope: this.treeSetting.searchPreferenceScope,
          countTitle,
          countIcon: isPermission ? 'nav-shield' : isAccount ? 'nav-key' : 'nav-monitor',
          getNodeAmountTitle: (node) => {
            const type = node.meta?.type
            if (type === 'label_root') {
              return isPermission ? this.$t('TreeMenu.PermissionRuleCount') : countTitle
            }
            const untagged = type === 'label_untagged'
            if (isPermission) {
              return this.$t(
                untagged ? 'TreeAmountTipUntaggedPermissions' : 'TreeAmountTipLabelPermissions'
              )
            }
            if (isAccount) {
              return this.$t(
                untagged ? 'TreeAmountTipUntaggedAccounts' : 'TreeAmountTipLabelAccounts'
              )
            }
            return this.$t(untagged ? 'TreeAmountTipUntaggedAssets' : 'TreeAmountTipLabelAssets')
          },
          amountTypes: ['label_root', 'label_untagged', 'label_key', 'label_value'],
          // A key and every one of its values share meta.data.key.
          getNodeKey: (node) => node.id,
          getNodeLabel: (node) =>
            node.meta?.type === 'label_untagged' ? this.$t('Untagged') : node.name,
          callback: {
            onSelected: (event, node) => this.getAssetsUrl(node),
            onLabelVisibilityChange: this.refreshLabelSelection,
            onSearchStateChange: ({ truncated, limit }) => {
              if (truncated) this.$message.warning(this.$t('UserTreeSearchTruncated', { limit }))
            }
          }
        })
      }
    },
    async restoreInitialLabel(tree) {
      const focus = tree?.setting?.initialLabel
      if (!focus || this.labelRestored) return
      this.labelRestored = true
      await this.selectLabelPath(tree, focus)
    },
    async refreshLabelSelection(tree, node) {
      const focus = node.meta.data
      // Showing unused labels can push a short branch onto a later page.
      const tab = this.treeTabConfig.submenu.find((item) => item.name === 'LabelTree')
      tab.treeSetting.initialLabel = focus
      this.labelRestored = true
      // A second toggle can supersede this reload. Keep its selection until
      // the latest request can restore the path or choose a visible parent.
      await this.$nextTick()
      if (await tree.reloadListTree()) await this.selectLabelPath(tree, focus, node)
    },
    async selectLabelPath(tree, focus, previous) {
      const root = tree.getNodes()[0]
      // Load only the two pages that contain the linked key and value.
      // A click or a newer load during either request wins over restoration.
      const stale = () =>
        this.treeTabConfig.activeMenu !== 'LabelTree' ||
        root !== tree.getNodes()[0] ||
        tree.getSelectedNodes()[0] !== previous
      if (!root) {
        if (previous && !stale()) {
          tree.clearSelection()
          this.updateTableUrl(this.treeSetting.url || this.url)
        }
        return
      }
      if (!tree.searchMode) await tree.loadVirtualNodeChildren(root)
      if (stale()) return
      let selected = root.children?.find((child) =>
        focus.untagged ? child.meta.type === 'label_untagged' : child.meta.data.key === focus.key
      )
      if (selected && focus.value !== undefined) {
        if (!tree.searchMode) await tree.loadVirtualNodeChildren(selected)
        if (stale()) return
        const value = selected.children?.find((child) => child.meta.data.value === focus.value)
        // Hiding empty labels can remove the leaf and possibly its key.
        if (value || !previous) selected = value
      }
      if (!selected && previous) selected = root
      if (!selected) return
      if (selected !== root && !tree.searchMode) {
        if (previous && selected.meta.type === 'label_key') {
          await tree.setExpandedKeys([root.id, selected.id])
        } else {
          await tree.expandToNode(selected.id)
        }
      }
      if (stale()) return
      tree.selectNode(selected)
      this.getAssetsUrl(selected)
    },
    reloadTable() {
      this.$refs.TreeList.reloadTable()
    },
    getTreeSnapshot() {
      return this.$refs.TreeList?.getTreeSnapshot?.()
    },
    refreshTreeView(treeName) {
      return this.$refs.TreeList?.refreshTreeView?.(treeName)
    },
    getSelectedNodes() {
      return this.$refs.TreeList?.getSelectedNodes?.() || []
    },
    restoreLabelTreeSelection({ name, tree }) {
      // A cached view keeps its own selection. Replace the previous view's
      // URL, leaving the independent filters in the list toolbar intact.
      const current = this.$refs.TreeList?.iTableConfig?.url
      const params = new URLSearchParams(current?.split('?')[1])
      if (name !== 'LabelTree' && !params.has('label_key') && !params.has('untagged')) {
        return
      }
      this.restoreTreeSelection({ tree })
    },
    restoreTreeSelection({ tree }) {
      const selected = tree.getSelectedNodes()[0]
      if (!selected) {
        this.updateTableUrl(this.treeSetting.url || this.url)
        return
      }
      const { metricMode, assetScope } = tree.getTreeSnapshot()
      let scope = assetScope
      if (metricMode?.startsWith('account_')) {
        scope = metricMode === 'account_direct' ? '1' : '0'
      }
      this.getAssetsUrl(selected, scope)
    },
    reloadVisibleTreeMetrics(options) {
      // TabTree retains inactive views. Invalidate their counts as well, but
      // leave the selection and expansion intact until the user switches back.
      if (options?.allViews && this.listSearch) {
        this.listSearch.metricsRevision++
        return
      }
      return this.$refs.TreeList?.reloadVisibleMetrics?.(options)
    },
    invalidateNormalMetrics() {
      return this.$refs.TreeList?.invalidateNormalMetrics?.()
    },
    setPermissionScope(scope) {
      return this.$refs.TreeList?.setPermissionScope?.(scope)
    },
    toggleRowSelection(row, isSelected) {
      return this.$refs.TreeList?.toggleRowSelection(row, isSelected)
    },
    setTreeUrlQuery() {
      return new URLSearchParams(
        Object.entries(this.treeUrlQuery).filter(
          ([, value]) => value !== '' && value !== null && value !== undefined
        )
      ).toString()
    },
    syncListScope(selection) {
      const view = this.visibleTreeTabConfig.submenu.find(
        ({ name }) => name === this.treeTabConfig.activeMenu
      )
      if (selection) {
        return view?.treeSetting.callback?.onSelected?.(null, selection.node, selection)
      }
      const base = view?.getListUrl?.() || this.treeSetting.url || this.url
      this.updateTableUrl(this.appendTreeUrlQuery(base))
    },
    updateTableUrl(url, refresh = false) {
      const treeList = this.$refs.TreeList
      // A move can change the selected node's assets without changing the URL.
      if (refresh && url === treeList?.iTableConfig?.url) {
        if (this.treeSetting.reloadList) this.treeSetting.reloadList()
        else this.reloadTable()
        return
      }
      if (treeList?.handleUrlChange) {
        treeList.handleUrlChange(url)
      } else {
        this.tableConfig.url = url
      }
    },
    appendTreeUrlQuery(url) {
      for (const [key, value] of Object.entries(this.treeUrlQuery)) {
        url = setUrlParam(url, key, value)
      }
      return url
    },
    updateAssetScopeUrl(assetScope) {
      const currentUrl = this.$refs.TreeList?.iTableConfig?.url || this.treeSetting?.url || this.url
      const url = this.applyNodeScopeToUrl(currentUrl, assetScope)
      this.updateTableUrl(url)
      if (this.treeSetting.selectSyncToRoute !== false) {
        setRouterQuery(this, url, { browserOnly: true })
      }
    },
    clearTreeSelectionFilters() {
      const currentUrl = this.$refs.TreeList?.iTableConfig?.url || this.treeSetting.url || this.url
      this.updateTableUrl(
        updateUrlParams(currentUrl, {
          node_id: null,
          asset_id: null,
          include_descendants: null,
          show_current_asset: null
        })
      )
    },
    applyNodeScopeToUrl(url, assetScope) {
      if (this.treeSetting.countResource === 'none') {
        return updateUrlParams(url, { show_current_asset: null, include_descendants: null })
      }
      if (this.treeSetting.showAccountScope) {
        return updateUrlParams(url, {
          show_current_asset: null,
          include_descendants: String(assetScope) === '1' ? false : null
        })
      }
      return setUrlParam(url, 'show_current_asset', assetScope)
    },

    getAssetsUrl(treeNode, selectedAssetScope, refresh = false) {
      let url = this.treeSetting?.url || this.url
      const showCurrentAsset = selectedAssetScope ?? getShowCurrentAssetValue(this.$cookie)
      const nodeType = treeNode.meta?.type

      if (nodeType === 'node') {
        const nodeId = treeNode.meta.data.id
        url = setUrlParam(url, 'node_id', nodeId)
        url = updateUrlParams(url, { asset_id: null })
        url = this.applyNodeScopeToUrl(url, showCurrentAsset)
      } else if (nodeType === 'asset') {
        const assetId = treeNode.meta.data?.id || treeNode.id
        url = updateUrlParams(url, { node_id: null })
        url = setUrlParam(url, 'asset_id', assetId)
        url =
          this.treeSetting.showAccountScope || this.treeSetting.countResource === 'none'
            ? updateUrlParams(url, { show_current_asset: null, include_descendants: null })
            : setUrlParam(url, 'show_current_asset', showCurrentAsset)
      } else if (nodeType === 'category') {
        url = updateUrlParams(url, { category: treeNode.meta.category })
      } else if (nodeType === 'type') {
        url = updateUrlParams(url, { category: treeNode.meta.category, type: treeNode.meta._type })
      } else if (nodeType === 'platform') {
        url = updateUrlParams(url, { platform: treeNode.id })
      } else if (nodeType === 'label_untagged') {
        url = updateUrlParams(url, { untagged: 1 })
      } else if (nodeType === 'label_key' || nodeType === 'label_value') {
        const { key, value } = treeNode.meta.data
        url = updateUrlParams(url, { label_key: key, label_value: value })
      }
      url = this.appendTreeUrlQuery(url)
      this.updateTableUrl(url, refresh)

      if (this.treeSetting.selectSyncToRoute !== false) {
        setRouterQuery(this, url, {
          browserOnly: true,
          clearKeys: ['label_key', 'label_value', 'untagged']
        })
      }
    }
  }
}
</script>

<style lang="scss" scoped>
html:not(.dark) .asset-tree-table.tree-table-content > :deep(.left) {
  border-color: transparent;
}

html.dark .asset-tree-table.tree-table-content > :deep(.left .x-tree__body) {
  background-color: var(--el-bg-color-overlay);
}
</style>
