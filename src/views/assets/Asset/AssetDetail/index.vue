<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="asset"
    :heading="heading"
    :extra-actions="connectionActions"
    has-right-side
  >
    <keep-alive v-if="config.activeMenu">
      <component :is="config.activeMenu" :exclude="'Account'" :object="asset" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import Detail from './Detail.vue'
import Account from './Account.vue'
import PermUserList from './PermUser.vue'
import AssetSession from './AssetSession.vue'
import AssetCommand from './AssetCommand.vue'
import { buildAssetHeading } from './heading'
import { addBasePath } from '@/utils/common/index'
import {
  publishAssetPageContext,
  clearAssetPageContext
} from '@/components/Apps/ChatAi/utils/pageContext'
import * as _ from 'lodash-es'

export default {
  name: 'AssetListDetail',
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    Account,
    PermUserList,
    AssetSession,
    AssetCommand
  },
  data() {
    return {
      asset: {},
      config: {
        url: '/api/v1/assets/assets',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('Accounts'),
            name: 'Account',
            hidden: () => !this.$hasPerm('accounts.view_account')
          },
          {
            title: this.$t('PermUserList'),
            name: 'PermUserList',
            hidden: () => !this.$hasPerm('perms.view_assetpermission')
          },
          {
            title: this.$t('SessionList'),
            name: 'AssetSession',
            hidden: () => !this.$hasPerm('terminal.view_session')
          },
          {
            title: this.$t('Commands'),
            name: 'AssetCommand',
            hidden: () => !this.$hasPerm('terminal.view_command')
          }
        ],
        actions: {
          // Local drawers can open over a page for a different resource.
          canUpdate: () =>
            !this.$store.getters.currentOrgIsRoot && this.$hasPerm('assets.change_asset'),
          canDelete: () => this.$hasPerm('assets.delete_asset'),
          updateRoute: () => {
            const category = this.asset.category.value || 'host'
            const routerName = _.capitalize(category) + 'Update'
            return {
              name: routerName,
              params: { id: this.asset.id },
              query: {
                platform: this.asset.platform.id,
                type: this.asset.type.value
              }
            }
          }
        }
      }
    }
  },
  watch: {
    asset: {
      handler(asset) {
        publishAssetPageContext(this, this.$route, this.$store.getters.currentOrg, [asset], true)
      },
      deep: true
    },
    '$route.fullPath'() {
      clearAssetPageContext(this)
    },
    '$store.getters.currentOrg.id'() {
      clearAssetPageContext(this)
    }
  },
  deactivated() {
    clearAssetPageContext(this)
  },
  beforeUnmount() {
    clearAssetPageContext(this)
  },
  computed: {
    connectionActions() {
      if (!this.asset.id || !this.$hasPerm('rbac.view_webterminal')) return []
      return [
        {
          name: 'connect',
          title: this.$t('Connect'),
          icon: 'action-connect',
          can: this.asset.is_active && !this.$store.getters.currentOrgIsRoot,
          callback: () => {
            const id = encodeURIComponent(this.asset.id)
            const org = encodeURIComponent(this.$store.getters.currentOrg.id)
            window.open(addBasePath(`/luna/session/${id}?org=${org}`), '_blank', 'noopener')
          }
        }
      ]
    },
    heading() {
      return buildAssetHeading(this, this.asset)
    }
  }
}
</script>
