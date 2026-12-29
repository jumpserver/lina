<template>
  <div>
    <RemoveAccount
      v-if="showDeleteAccountDialog"
      v-model:visible="showDeleteAccountDialog"
      :accounts="gatherAccounts"
    />
    <DiscoveryActionDialog
      v-if="actionDialog"
      v-bind="actionDialog"
      @cancel="actionDialog = null"
      @confirm="confirmDiscovery"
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
import { getErrorResponseMsg } from '@/utils/common'
import DiscoveryActionDialog from './DiscoveryActionDialog.vue'
import { statusMap } from '@/components/Table/TableFormatters/DiscoverConfirmFormatter.vue'
import {
  gatherAccountHeaderActions,
  gatherAccountTableConfig,
  needsDiscoveryConfirmation
} from '@/views/accounts/const'
import AccountDiscoverDialog from '@/views/assets/Asset/AssetList/components/AccountDiscoverDialog.vue'
import RemoveAccount from '@/components/Apps/AccountListTable/RemoveAccount.vue'
import { createAccountTreeSetting } from '@/views/accounts/Account/assetTreeDataSource'

export default {
  components: {
    AssetTreeTable,
    DiscoveryActionDialog,
    AccountDiscoverDialog,
    RemoveAccount
  },
  data() {
    return {
      pendingActions: new Map(),
      actionDialog: null,
      showDeleteAccountDialog: false,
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
        }
      ],
      quickFilters: [],
      tableConfig: gatherAccountTableConfig(this),
      headerActions: gatherAccountHeaderActions(this)
    }
  },
  computed: {
    confirmingAction() {
      return Array.from(this.pendingActions.values()).some(needsDiscoveryConfirmation)
    }
  },
  methods: {
    handleDiscovery(row, action) {
      if (this.pendingActions.has(row.id) || this.actionDialog) return
      if (needsDiscoveryConfirmation(action)) {
        if (this.confirmingAction) return
        this.actionDialog = { row, action }
        return
      }
      return this.runDiscovery(row, action)
    },
    confirmDiscovery(deleteRemote) {
      if (!this.actionDialog || this.actionDialog.error) return
      const { row, action } = this.actionDialog
      this.actionDialog = null
      return this.runDiscovery(row, action, deleteRemote)
    },
    async runDiscovery(row, action, deleteRemote = false) {
      this.pendingActions.set(row.id, action)
      const config = { disableFlashErrorMsg: true }
      try {
        if (action === 'delete') {
          await this.$axios.delete(`/api/v1/accounts/gathered-accounts/${row.id}/`, {
            ...config,
            params: { is_delete_account: false, is_delete_remote: deleteRemote }
          })
        } else {
          await this.$axios.post(
            '/api/v1/accounts/account-risks/handle/',
            {
              asset: row.asset.id,
              username: row.username,
              action,
              risk: ''
            },
            config
          )
        }
        if (action === 'delete_remote' || action === 'delete') {
          this.afterDeleteGatheredAccount()
        } else {
          // The list reload is debounced. Retire the old buttons before the next click.
          const ignored = action === 'ignore'
          if (!ignored) row.present = true
          row.status = { value: ignored ? statusMap.ignored : statusMap.confirmed }
          this.$refs.AssetTreeTable?.reloadTable()
        }
      } catch (error) {
        // Authentication, cancellation and session locking own their dialogs.
        if ([401, 412, 423].includes(error.response?.status)) return
        const message = getErrorResponseMsg(error) || this.$t('ServerError')
        if (this.actionDialog || (this.confirmingAction && !needsDiscoveryConfirmation(action))) {
          this.$message.error(`${row.username} (${row.asset.name}) — ${message}`)
        } else {
          this.actionDialog = { row, action, error: message }
        }
        if ([400, 404].includes(error.response?.status)) this.$refs.AssetTreeTable?.reloadTable()
      } finally {
        this.pendingActions.delete(row.id)
      }
    },
    afterDeleteGatheredAccount() {
      this.$refs.AssetTreeTable?.reloadTable()
      this.$refs.AssetTreeTable?.reloadVisibleTreeMetrics({ allViews: true })
    }
  }
}
</script>
