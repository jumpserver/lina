<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="CommandGroup"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="CommandGroup" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import { buildCommandGroupHeading } from '@/views/acls/heading'
import Detail from './Detail.vue'

export default {
  components: {
    GenericDetailPage,
    TabPage,
    Detail
  },
  data() {
    return {
      CommandGroup: {},
      config: {
        url: '/api/v1/acls/command-groups',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          }
        ]
      }
    }
  },
  computed: {
    heading() {
      return buildCommandGroupHeading(this, this.CommandGroup)
    }
  }
}
</script>
