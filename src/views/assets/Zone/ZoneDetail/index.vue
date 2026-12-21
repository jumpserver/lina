<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="TaskDetail"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="TaskDetail" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import { buildZoneHeading } from './heading'
import Detail from './Detail.vue'
import GatewayList from './GatewayList.vue'
import AssetList from './AssetList.vue'

export default {
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    GatewayList,
    AssetList
  },
  data() {
    return {
      TaskDetail: {},
      config: {
        activeMenu: 'Detail',
        url: '/api/v1/assets/zones/',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('GatewayList'),
            name: 'GatewayList',
            hidden: () => !this.$hasPerm('assets.view_gateway')
          },
          {
            title: this.$t('AssetList'),
            name: 'AssetList',
            hidden: () => !this.$hasPerm('assets.view_asset')
          }
        ],
        hasRightSide: true
      }
    }
  },
  computed: {
    heading() {
      return buildZoneHeading(this, this.TaskDetail)
    }
  }
}
</script>
