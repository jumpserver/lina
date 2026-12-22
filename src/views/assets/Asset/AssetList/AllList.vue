<template>
  <div>
    <AssetTreeTable
      ref="AssetTreeTable"
      :help-tip="helpMessage"
      :table-config="tableConfig"
      :tree-setting="treeSetting"
      @url-change="handleTreeUrlChange"
    >
      <template #rMenu="{ data }">
        <TreeMenu :tree="treeRef" :node="data" :assets="menuAssets" />
      </template>
      <template #table>
        <BaseList
          v-bind="tableConfig"
          ref="baseList"
          :add-extra-more-actions="addExtraMoreActions"
          :header-actions="headerActions"
          :quick-filters="quickFilters"
        />
      </template>
    </AssetTreeTable>
  </div>
</template>

<script>
import { AssetTreeTable } from '@/components'
import { NODE_TREE_METRICS_URL, nodeAssetMetricsPayload } from '@/components/Tree/metrics'
import { mapGetters } from 'vuex'
import TreeMenu from './components/TreeMenu'
import BaseList from './components/BaseList'
import { assetQuickFilters } from './components/const'
import { setRouterQuery, setUrlParam } from '@/utils/common/index'

function isOrgRootNode(node) {
  // Search results can start below the org root. Use the node key, not the rendered level.
  const data = node?.meta?.data
  return Boolean(data?.is_root || /^\d+$/.test(data?.key ?? node?.id))
}

export default {
  components: {
    AssetTreeTable,
    TreeMenu,
    BaseList
  },
  data() {
    const tableUrl = '/api/v1/assets/assets/'
    return {
      quickFilters: assetQuickFilters(this),
      treeRef: null,
      menuAssets: {},
      showPlatform: false,
      category: 'all',
      treeSetting: {
        treeTitle: this.$t('AssetTree'),
        treeIcon: 'nav-monitors',
        url: '/api/v1/assets/assets/',
        readOnly: this.$store.getters.currentOrgIsRoot,
        showMenu: true,
        showMenuButton: true,
        showDragHandle: true,
        disableMove: isOrgRootNode,
        contextMenuArrow: true,
        showAssetScope: true,
        showCountToggle: false,
        showDefaultMenu: true,
        disableUpdate: isOrgRootNode,
        disableDelete: (node) => isOrgRootNode(node) || this.menuAssets.hasAny !== false,
        checkingDelete: (node) => !isOrgRootNode(node) && this.menuAssets.checkingTotal,
        prepareMenu: this.prepareNodeMenu,
        selectSyncToRoute: false,
        menu: []
      },
      tableConfig: {
        url: tableUrl,
        category: 'all',
        extraQuery: { order: '-date_updated' }
      },
      headerActions: {
        hasImport: false
      },
      addExtraMoreActions: [],
      helpMessage: this.$t('AssetListHelpMessage')
    }
  },
  computed: {
    ...mapGetters(['currentOrgIsRoot'])
  },
  mounted() {
    this.treeRef = this.$refs.AssetTreeTable.$refs.TreeList
  },
  methods: {
    async prepareNodeMenu({ node, amount, scope, leaf }, signal) {
      // Removal only considers direct assets. Deletion and tasks include descendants.
      const direct = scope === '1'
      const known = Number.isFinite(amount)
      this.menuAssets = {
        hasDirect: known && (direct || leaf || amount === 0) ? amount > 0 : undefined,
        hasAny: known && (!direct || leaf || amount > 0) ? amount > 0 : undefined
      }
      const assets = this.menuAssets
      // Counts may still be loading or cover a different scope.
      const hasAssets = async (includeDescendants) => {
        const payload = nodeAssetMetricsPayload([node.meta.data.id], { includeDescendants })
        const { results } = await this.$axios.post(NODE_TREE_METRICS_URL, payload, { signal })
        const count = results?.[0]?.count
        if (!signal.aborted && Number.isFinite(count)) return count > 0
      }
      try {
        if (assets.hasAny === undefined) {
          assets.checkingTotal = true
          const any = await hasAssets(true)
          if (any === undefined) return
          assets.hasAny = any
          assets.checkingTotal = false
          if (leaf || !any) assets.hasDirect = any
        }
        if (assets.hasDirect === undefined && this.$hasPerm('assets.change_assetnodes')) {
          const directAssets = await hasAssets(false)
          if (directAssets !== undefined) assets.hasDirect = directAssets
        }
      } catch {
        // An interrupted or failed lookup must never enable deletion.
      } finally {
        assets.checkingTotal = false
      }
    },
    handleTreeUrlChange(url) {
      this.tableConfig = {
        ...this.tableConfig,
        url
      }
      setRouterQuery(this, url, { browserOnly: true })
    },
    getAssetsUrl(treeNode) {
      let url = '/api/v1/assets/assets/'
      const nodeType = treeNode.meta?.type
      if (nodeType === 'node') {
        const nodeId = treeNode.meta.data.id
        url = setUrlParam(url, 'node', nodeId)
        url = setUrlParam(url, 'asset', '')
      } else if (nodeType === 'asset') {
        const assetId = treeNode.meta.data?.id || treeNode.id
        url = setUrlParam(url, 'node', '')
        url = setUrlParam(url, 'asset', assetId)
      } else if (nodeType === 'category') {
        url = setUrlParam(url, 'category', treeNode.meta.category)
      } else if (nodeType === 'type') {
        url = setUrlParam(url, 'category', treeNode.meta.category)
        url = setUrlParam(url, 'type', treeNode.meta._type)
      } else if (nodeType === 'platform') {
        url = setUrlParam(url, 'platform', treeNode.id)
      }
      this.tableConfig['url'] = url
      setRouterQuery(this, url, { browserOnly: true })
    }
  }
}
</script>
