<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="host"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="host" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildAssetHeading } from '@/views/assets/Asset/AssetDetail/heading'
import { GenericDetailPage, TabPage } from '@/layout/components'
import Accounts from './Accounts'
import Applets from './Applets'
import Detail from './Detail'
import Developments from './Devployments'

export default {
  name: 'AssetHostDetail',
  components: {
    GenericDetailPage,
    Applets,
    TabPage,
    Detail,
    Accounts,
    Developments
  },
  computed: {
    heading() {
      return buildAssetHeading(this, this.host)
    }
  },
  data() {
    return {
      host: {},
      config: {
        // 发布机也是资产，通过资产的api获取，可以与资产详情显示保持一致
        url: '/api/v1/assets/assets',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('AssetAccount'),
            name: 'Accounts'
          },
          {
            title: this.$t('Applets'),
            name: 'Applets'
          },
          {
            title: this.$t('HostDeployment'),
            name: 'Developments'
          }
        ],
        hasRightSide: true,
        actions: {
          canDelete: this.$hasPerm('terminal.delete_applethost'),
          canUpdate: this.$hasPerm('terminal.change_applethost'),
          deleteSuccessRoute: 'Applets',
          updateRoute: () => {
            const platformId = this.host?.platform?.id || 'RemoteAppHost'
            return {
              name: 'AppletHostUpdate',
              params: { id: this.host.id },
              query: { platform: platformId }
            }
          }
        }
      }
    }
  },
  mounted() {}
}
</script>

<style scoped></style>
