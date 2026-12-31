<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="applet"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="applet" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildAppletHeading } from '@/views/settings/heading'
import { GenericDetailPage, TabPage } from '@/layout/components'
import Detail from './Detail'
import OfflineImages from './OfflineImages.vue'
import Publications from './Publications'

export default {
  name: 'VirtualAppDetail',
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    OfflineImages,
    Publications
  },
  computed: {
    heading() {
      return buildAppletHeading(this, this.applet)
    }
  },
  data() {
    return {
      applet: {},
      config: {
        getTitle: (row) => row.display_name || row.name,
        url: '/api/v1/terminal/virtual-apps',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('OfflineImages'),
            name: 'OfflineImages',
            hidden: () => !this.$hasPerm('terminal.view_virtualapp')
          },
          {
            title: this.$t('AppProvider'),
            name: 'Publications'
          }
        ],
        hasRightSide: true,
        actions: {
          hasUpdate: true,
          canUpdate: () => this.$hasPerm('terminal.change_virtualapp'),
          canDelete: () => {
            return this.$hasPerm('terminal.delete_virtualapp')
          },
          updateRoute: 'VirtualAppUpdate',
          deleteSuccessRoute: { name: 'VirtualApps', query: { tab: 'VirtualApp' } }
        },
        titlePrefix: this.$tc('VirtualAppDetail')
      }
    }
  },
  mounted() {}
}
</script>

<style scoped></style>
