<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="LogDetail"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="LogDetail" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildLoginLogHeading } from '@/views/audits/heading'
import { GenericDetailPage, TabPage } from '@/layout/components'
import Detail from './Detail.vue'

export default {
  components: {
    GenericDetailPage,
    TabPage,
    Detail
  },
  computed: {
    heading() {
      return buildLoginLogHeading(this, this.LogDetail)
    }
  },
  data() {
    return {
      LogDetail: {},
      config: {
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          }
        ],
        actions: {
          hasUpdate: () => false,
          hasDelete: () => false
        },
        hasActivity: false,
        getTitle: (row) => row.username || row.id
      }
    }
  }
}
</script>

<style scoped></style>
