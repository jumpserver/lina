<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="AdhocDetail"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="AdhocDetail" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildTemplateHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import AdhocDetail from '@/views/ops/Template/Adhoc/AdhocDetail/AdhocDetail'

export default {
  components: {
    GenericDetailPage,
    AdhocDetail
  },
  computed: {
    heading() {
      return buildTemplateHeading(this, this.AdhocDetail)
    }
  },
  data() {
    return {
      AdhocDetail: {},
      config: {
        getTitle(row) {
          return row['name']
        },
        url: '/api/v1/ops/scripts',
        activeMenu: 'AdhocDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AdhocDetail'
          }
        ],
        hasRightSide: false
      }
    }
  }
}
</script>

<style scoped></style>
