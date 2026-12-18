<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="execution"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="execution" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildDiscoveredAccountHeading } from '@/views/accounts/heading'
import { GenericDetailPage } from '@/layout/components'
import Info from './info.vue'

export default {
  name: 'AccountDiscoverDetail',
  components: {
    GenericDetailPage,
    Info
  },
  computed: {
    heading() {
      return buildDiscoveredAccountHeading(this, this.execution)
    }
  },
  data() {
    return {
      execution: { id: '' },
      config: {
        activeMenu: 'Info',
        url: '/api/v1/accounts/gathered-accounts',
        actions: {
          hasUpdate: false,
          hasDelete: false
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Info'
          }
        ],
        getTitle: (row) => row.username || row.id
      }
    }
  }
}
</script>

<style scoped></style>
