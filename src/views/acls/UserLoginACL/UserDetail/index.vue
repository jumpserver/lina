<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="instance"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="instance" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage } from '@/layout/components'
import { buildAclHeading } from '@/views/acls/heading'
import Detail from './Detail.vue'

export default {
  components: {
    GenericDetailPage,
    Detail
  },
  data() {
    return {
      instance: {},
      config: {
        url: `/api/v1/acls/login-acls/`,
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          }
        ],
        hasRightSide: false
      }
    }
  },
  computed: {
    heading() {
      return buildAclHeading(this, this.instance)
    }
  }
}
</script>

<style scoped></style>
