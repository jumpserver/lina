<template>
  <AssetTreeTable
    ref="TreeTablePage"
    :show-tree="showTree"
    :table-config="tableConfig"
    :tree-setting="treeSetting"
    @active-tree-ready="$refs.TreeTablePage.restoreTreeSelection($event)"
    @url-change="handleTreeUrlChange"
  >
    <template #table>
      <AccountListTable v-bind="tableConfig" ref="table" activation-refresh="never" />
    </template>
  </AssetTreeTable>
</template>

<script>
import AssetTreeTable from '@/components/Apps/AssetTreeTable/index.vue'
import AccountListTable from '@/components/Apps/AccountListTable/AccountList.vue'
import { DetailFormatter } from '@/components/Table/TableFormatters'
import { setRouterQuery } from '@/utils/common/index'
import { assetTreeQueryKeys } from '@/views/assets/Asset/AssetList/components/useAssetListTree'
import { createAccountTreeSetting } from './assetTreeDataSource'

export default {
  name: 'AssetAccountList',
  components: {
    AssetTreeTable,
    AccountListTable
  },
  props: {
    showTree: { type: Boolean, default: true },
    extraQuery: { type: Object, default: () => ({}) }
  },
  data() {
    return {
      tableConfig: {
        url: '/api/v1/accounts/accounts/',
        extraQuery: this.extraQuery,
        hasLeftActions: true,
        hasImport: true,
        columnsMeta: {
          asset: {
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: true,
              can: this.$hasPerm('assets.view_asset'),
              getTitle: ({ row }) => row.asset.name,
              getDrawerTitle: ({ row }) => row.asset.name,
              getRoute: ({ row }) => ({
                name: 'AssetDetail',
                params: { id: row.asset.id },
                query: { tab: 'Basic' }
              })
            }
          }
        }
      },
      treeSetting: createAccountTreeSetting(this, {
        treeIcon: 'nav-key',
        url: '/api/v1/accounts/accounts/',
        settingsCacheKey: 'account-list',
        notShowBuiltinTree: false
      })
    }
  },
  methods: {
    handleTreeUrlChange(url) {
      this.tableConfig = {
        ...this.tableConfig,
        url
      }
      setRouterQuery(this, url, {
        browserOnly: true,
        clearKeys: [...assetTreeQueryKeys, 'include_descendants']
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.asset-table :deep(.row-clicked, .asset-user-table .row-background-color) {
  background-color: #f5f7fa;
}

.asset-table {
  &:hover {
    cursor: pointer;
  }

  & :deep(.table-content) {
    margin-left: 21px;
  }

  & :deep(.el-table__row) {
    height: 40px;

    & > td {
      padding: 0;
    }
  }
}

.noDataR {
  width: 100%;
  height: 40vh;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  flex-direction: column;

  .hintWrap {
    color: #d4d6e6;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    flex-direction: column;
  }
}

.asset-user-table {
  padding-left: 20px;
}
</style>
