<template>
  <div>
    <AssetTreeTable
      ref="assetTree"
      :show-tree="showTree"
      :help-tip="helpMessage"
      :table-config="list"
      :tree-setting="treeSetting"
      @url-change="list.url = $event"
      @active-tree-ready="restoreTreeSelection"
      @tree-init-finish="restoreInitialSelection"
    >
      <template #rMenu="{ data }">
        <TreeMenu
          v-if="data?.meta?.type === 'node'"
          :tree="treeRef"
          :node="data"
          :assets="menuAssets"
        />
      </template>
      <template #table>
        <slot name="table" v-bind="list">
          <BaseList
            v-bind="list"
            :extra-query="{ order: '-date_updated' }"
            :add-extra-more-actions="addExtraMoreActions"
            :header-actions="headerActions"
            :quick-filters="quickFilters"
          />
        </slot>
      </template>
    </AssetTreeTable>
  </div>
</template>

<script>
import { AssetTreeTable } from '@/components'
import { NODE_TREE_METRICS_URL, nodeAssetMetricsPayload } from '@/components/Tree/metrics'
import TreeMenu from './components/TreeMenu'
import BaseList from './components/BaseList'
import { assetQuickFilters } from './components/const'
import { useAssetListTree } from './components/useAssetListTree'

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
  props: {
    showTree: { type: Boolean, default: true },
    tabName: { type: String, default: 'all' }
  },
  setup(props) {
    return useAssetListTree('all', '/api/v1/assets/assets/', props.tabName)
  },
  data() {
    return {
      quickFilters: assetQuickFilters(this),
      treeRef: null,
      menuAssets: {},
      showPlatform: false,
      category: 'all',
      treeSetting: {
        initialNode: this.initialNode,
        searchPreferenceScope: this.tabName === 'all' ? 'list' : this.tabName,
        treeTitle: this.$t('AssetTree'),
        treeIcon: 'nav-monitors',
        url: '/api/v1/assets/assets/',
        readOnly: this.$store.getters.currentOrgIsRoot,
        showMenu: true,
        showMenuButton: true,
        showDragHandle: true,
        disableMove: isOrgRootNode,
        alignContextMenuToRow: true,
        showAssetScope: true,
        showDefaultMenu: true,
        disableUpdate: isOrgRootNode,
        disableDelete: (node) => isOrgRootNode(node) || this.menuAssets.hasAny !== false,
        checkingDelete: (node) => !isOrgRootNode(node) && this.menuAssets.checkingTotal,
        prepareMenu: this.prepareNodeMenu,
        reloadList: () => {
          this.list.reloadRevision = (this.list.reloadRevision || 0) + 1
        },
        selectSyncToRoute: false,
        menu: []
      },
      headerActions: {
        hasImport: false
      },
      addExtraMoreActions: [],
      helpMessage: this.$t('AssetListHelpMessage')
    }
  },
  mounted() {
    this.treeRef = this.assetTree.$refs.TreeList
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
    }
  }
}
</script>
