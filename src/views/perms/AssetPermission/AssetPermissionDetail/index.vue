<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="AssetPermission"
    :heading="heading"
    @tab-click="handleTabClick"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="AssetPermission" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import AssetPermissionDetail from './AssetPermissionDetail'
import AssetPermissionUser from './AssetPermissionUser'
import AssetPermissionAsset from './AssetPermissionAsset'
import AssetPermissionAccount from './AssetPermissionAccount'
import { buildAssetPermissionHeading } from './heading'

export default {
  components: {
    GenericDetailPage,
    AssetPermissionDetail,
    AssetPermissionUser,
    AssetPermissionAsset,
    AssetPermissionAccount,
    TabPage
  },
  data() {
    return {
      AssetPermission: {
        name: '',
        users_amount: 0,
        user_groups_amount: 0,
        assets_amount: 0,
        nodes_amount: 0,
        system_users_amount: 0,
        date_start: '',
        date_expired: ''
      },
      config: {
        url: '/api/v1/perms/asset-permissions/',
        activeMenu: 'AssetPermissionDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AssetPermissionDetail'
          },
          {
            title: this.$t('UsersAndUserGroups'),
            name: 'AssetPermissionUser',
            hidden: () =>
              !this.$hasPerm('users.view_user') || !this.$hasPerm('perms.change_assetpermission')
          },
          {
            title: this.$t('AssetAndNode'),
            name: 'AssetPermissionAsset',
            hidden: () =>
              !this.$hasPerm('assets.view_asset') || !this.$hasPerm('perms.change_assetpermission')
          },
          {
            title: this.$t('PermAccount'),
            name: 'AssetPermissionAccount',
            hidden: () =>
              !this.$hasPerm('accounts.view_account') ||
              !this.$hasPerm('perms.change_assetpermission')
          }
        ]
      }
    }
  },
  computed: {
    heading() {
      return buildAssetPermissionHeading(this, this.AssetPermission)
    }
  },
  methods: {
    handleTabClick(tab) {
      if (tab.name !== 'AssetPermissionDetail') {
        this.config['hasRightSide'] = false
      } else {
        this.config['hasRightSide'] = true
      }
    }
  }
}
</script>
