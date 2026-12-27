<template>
  <div>
    <RemoveAccount
      v-if="showDeleteAccountDialog"
      v-model:visible="showDeleteAccountDialog"
      :accounts="gatherAccounts"
    />
    <DeleteDialog
      v-if="deleteDialog.visible"
      v-model:visible="deleteDialog.visible"
      :account="deleteDialog.account"
      :closeable="false"
      @deleted="afterDeleteGatheredAccount"
    />
    <AssetTreeTable
      ref="AssetTreeTable"
      :header-actions="headerActions"
      :quick-filters="quickFilters"
      :quick-summary="quickSummary"
      :table-config="tableConfig"
      :tree-setting="treeSetting"
      @active-tree-ready="$refs.AssetTreeTable.restoreTreeSelection($event)"
    />
    <AccountDiscoverDialog
      v-model:visible="discoveryDialog.visible"
      :asset="discoveryDialog.asset"
    />
  </div>
</template>

<script>
import { AssetTreeTable } from '@/components'
import DeleteDialog from '@/views/accounts/AccountDiscover/DeleteDialog.vue'
import { gatherAccountHeaderActions, gatherAccountTableConfig } from '@/views/accounts/const'
import AccountDiscoverDialog from '@/views/assets/Asset/AssetList/components/AccountDiscoverDialog.vue'
import RemoveAccount from '@/components/Apps/AccountListTable/RemoveAccount.vue'
import { createAccountTreeSetting } from '@/views/accounts/Account/assetTreeDataSource'

export default {
  components: {
    AssetTreeTable,
    DeleteDialog,
    AccountDiscoverDialog,
    RemoveAccount
  },
  data() {
    return {
      showDeleteAccountDialog: false,
      deleteDialog: {
        visible: false,
        account: {}
      },
      discoveryDialog: {
        asset: '',
        visible: false
      },
      gatherAccounts: [],
      treeSetting: createAccountTreeSetting(this, {
        url: '/api/v1/accounts/gathered-accounts/',
        settingsCacheKey: 'account-discovery',
        notShowBuiltinTree: false,
        typeTreeShowAssets: false,
        countResource: 'gathered_account',
        countIcon: 'nav-key-search',
        countTitle: this.$t('TreeMenu.DiscoveredAccountCount'),
        countHelp: {
          direct: this.$t('TreeDiscoveredAccountsDirectHelp'),
          all: this.$t('TreeDiscoveredAccountsAllHelp'),
          asset: this.$t('TreeAmountTipDiscoveredAccounts')
        },
        menu: [
          {
            id: 'discover',
            icon: 'search',
            name: this.$t('DiscoverAccounts'),
            callback: (node) => {
              this.discoveryDialog.asset = node.meta.data.resource_id
              this.discoveryDialog.visible = true
            }
          }
        ]
      }),
      quickSummary: [
        {
          title: this.$t('DateLastWeek'),
          help: this.$t('QuickFilterHelp.CreatedWithinDays', { days: 7 }),
          hasCount: true,
          filter: {
            days: '7'
          }
        },
        {
          title: this.$t('DateLastMonth'),
          help: this.$t('QuickFilterHelp.CreatedWithinDays', { days: 30 }),
          filter: {
            days: '30'
          }
        },
        {
          title: this.$t('Pending'),
          help: this.$t('QuickFilterHelp.DiscoveryPending'),
          filter: {
            status: '0'
          }
        }
      ],
      quickFilters: [],
      tableConfig: gatherAccountTableConfig(this),
      headerActions: gatherAccountHeaderActions(this)
    }
  },
  mounted() {},
  methods: {
    afterDeleteGatheredAccount() {
      this.$refs.AssetTreeTable.reloadTable()
      this.$refs.AssetTreeTable.reloadVisibleTreeMetrics({ allViews: true })
    }
  }
}
</script>
