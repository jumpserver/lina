<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="CommandFilterACL"
    :heading="heading"
  >
    <keep-alive>
      <component
        :is="config.activeMenu"
        :object="CommandFilterACL"
        object-app-model="acls.CommandFilterACL"
      />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import { buildAclHeading } from '@/views/acls/heading'
import UserJsonTab from '@/components/Apps/ManyJsonTabs/UserJsonTab.vue'
import AssetJsonTab from '@/components/Apps/ManyJsonTabs/AssetJsonTab.vue'
import Detail from './Detail.vue'

export default {
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    UserJsonTab,
    AssetJsonTab
  },
  data() {
    return {
      CommandFilterACL: {},
      config: {
        url: '/api/v1/acls/command-filter-acls',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('MenuUsers'),
            name: 'UserJsonTab'
          },
          {
            title: this.$t('AssetManagement'),
            name: 'AssetJsonTab'
          }
        ],
        actions: {}
      }
    }
  },
  computed: {
    heading() {
      return buildAclHeading(this, this.CommandFilterACL)
    }
  }
}
</script>

<style scoped></style>
