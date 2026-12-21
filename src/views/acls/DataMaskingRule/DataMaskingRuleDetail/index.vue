<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="instance"
    :heading="heading"
  >
    <keep-alive>
      <component
        :is="config.activeMenu"
        :object="instance"
        object-app-model="acls.DataMaskingRule"
      />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import AssetJsonTab from '@/components/Apps/ManyJsonTabs/AssetJsonTab.vue'
import UserJsonTab from '@/components/Apps/ManyJsonTabs/UserJsonTab.vue'
import { GenericDetailPage } from '@/layout/components'
import { buildAclHeading } from '@/views/acls/heading'
import Detail from './Detail.vue'

export default {
  components: {
    GenericDetailPage,
    Detail,
    UserJsonTab,
    AssetJsonTab
  },
  data() {
    return {
      instance: {},
      config: {
        url: `/api/v1/acls/data-masking-rules/`,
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
        hasRightSide: true
      }
    }
  },
  computed: {
    heading() {
      return buildAclHeading(this, this.instance, {
        meta: [{ key: 'method', text: this.instance?.masking_method?.label }]
      })
    }
  }
}
</script>

<style scoped></style>
