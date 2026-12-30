<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu" :content-centered="false">
    <keep-alive v-if="activeMenu">
      <component :is="activeMenu" :key="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { TabPage } from '@/layout/components'
import store from '@/store'
import { virtualAppTabs } from '../menuTabs'
import Basic from './Basic.vue'
import VirtualApp from '../Applet/VirtualApp/VirtualAppList.vue'
import AppProvider from '../Applet/AppProvider/AppProviderList.vue'

// A stale list link must not consume the first click on that tab after enabling the feature.
function resolveDisabledTab(to) {
  if (
    to.query.tab &&
    to.query.tab !== 'Basic' &&
    !store.getters.publicSettings.VIRTUAL_APP_ENABLED
  ) {
    return { path: to.path, query: { ...to.query, tab: 'Basic' }, hash: to.hash, replace: true }
  }
}

export default {
  name: 'VirtualApps',
  components: { TabPage, Basic, VirtualApp, AppProvider },
  beforeRouteEnter: resolveDisabledTab,
  beforeRouteUpdate: resolveDisabledTab,
  data() {
    return { activeMenu: virtualAppTabs(this)[0]?.name || '' }
  },
  computed: {
    submenu() {
      return virtualAppTabs(this)
    }
  },
  watch: {
    submenu(items) {
      if (!items.some((item) => item.name === this.activeMenu)) {
        this.activeMenu = items[0]?.name || ''
      }
    }
  }
}
</script>
