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
import AppletHosts from './AppletHosts'
import Detail from './Detail'

export default {
  name: 'AppletDetail',
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    AppletHosts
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
        url: '/api/v1/terminal/applets',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('AppletHosts'),
            name: 'AppletHosts',
            hidden: !this.$hasPerm('terminal.view_appletpublication')
          }
        ],
        hasRightSide: true,
        actions: {
          hasUpdate: false,
          canDelete: () => {
            return this.$hasPerm('terminal.delete_applet')
          },
          deleteSuccessRoute: 'Applets'
        },
        titlePrefix: this.$tc('AppletDetail')
      }
    }
  }
}
</script>
