<template>
  <div>
    <GenericDetailPage
      ref="detail"
      v-bind="config"
      v-model:active-menu="config.activeMenu"
      v-model:object="account"
      :heading="heading"
      :extra-actions="connectionActions"
    >
      <keep-alive>
        <component :is="config.activeMenu" :object="account" />
      </keep-alive>
    </GenericDetailPage>
    <AccountConnectFormatter
      v-if="protocolAnchor && canConnect"
      :row="account"
      :col="connectColumn"
      :menu-anchor="protocolAnchor"
      @close="protocolAnchor = null"
    />
    <AccountCreateUpdate
      v-if="AccountVisible"
      v-model:visible="AccountVisible"
      :account="account"
      :asset="account.asset"
      :title="$tc('UpdateAccount')"
      @add="addAccountSuccess"
    />
  </div>
</template>

<script>
import Detail from './Detail.vue'
import { GenericDetailPage, TabPage } from '@/layout/components'
import AccountCreateUpdate from '@/components/Apps/AccountListTable/AccountCreateUpdate.vue'
import AccountConnectFormatter from '@/components/Table/TableFormatters/AccountConnectFormatter.vue'
import { buildAccountHeading } from './heading'

export default {
  components: {
    TabPage,
    Detail,
    GenericDetailPage,
    AccountCreateUpdate,
    AccountConnectFormatter
  },
  data() {
    return {
      AccountVisible: false,
      protocolAnchor: null,
      account: {},
      config: {
        url: '/api/v1/accounts/accounts',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          }
        ],
        actions: {
          canUpdate: () =>
            !this.$store.getters.currentOrgIsRoot && this.$hasPerm('accounts.change_account'),
          canDelete: () => this.$hasPerm('accounts.delete_account'),
          updateCallback: () => {
            this.AccountVisible = true
          }
        }
      }
    }
  },
  computed: {
    connectColumn() {
      const source = this.$context.getScope('overlay')
      return source?.getListColumn?.('connect') || {}
    },
    canConnect() {
      if (!this.account.asset?.id || !this.$store.getters.currentUserIsSuperAdmin) return false
      const can = this.connectColumn.formatterArgs?.can
      return typeof can === 'function' ? can({ row: this.account }) === true : can !== false
    },
    connectionActions() {
      return [
        {
          name: 'connect',
          title: this.$t('Connect'),
          icon: 'action-connect',
          can: this.canConnect,
          callback: (_, trigger) => {
            this.protocolAnchor = trigger
          }
        }
      ]
    },
    heading() {
      return buildAccountHeading(this, this.account)
    }
  },
  methods: {
    addAccountSuccess() {
      this.$refs.detail.getObject()
      this.$refs.detail.emitDrawerAction('reload', 'reload-table')
    },
    getPageTitle({ row }) {
      return `${row.username}@${row.asset.name}`
    }
  }
}
</script>
