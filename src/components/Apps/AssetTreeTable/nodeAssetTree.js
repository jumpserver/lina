import { createNodeAssetTreeDataSource } from '@/components/Tree/NodeAssetTree/dataSource'

// Account and permission lists share the same mixed tree. Each page owns its
// filters, metric provider, saved preferences and optional asset commands.
export function createNodeAssetListSetting(
  vm,
  { dataSource = createNodeAssetTreeDataSource(vm.$axios), menu = [], ...settings }
) {
  return {
    treeComponent: 'NodeAssetTree',
    treeTitle: vm.$t('AssetTree'),
    assetIconMode: 'platform',
    showAssets: true,
    showDisplayContent: true,
    showMetrics: false,
    showPermissionScope: false,
    showSearch: true,
    showCollapse: true,
    showRefresh: true,
    childrenPagination: true,
    notShowBuiltinTree: true,
    // Keep selection local so filtering the list does not remount the tree.
    selectSyncToRoute: false,
    dataSource,
    menu,
    showDefaultMenu: false,
    showMenu: menu.length ? (node) => node?.meta?.type === 'asset' : false,
    readOnly: !menu.length,
    edit: { drag: { isMove: false } },
    ...settings
  }
}
