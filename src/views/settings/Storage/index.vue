<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu" :content-centered="false">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { storageTabs } from '@/views/settings/menuTabs'
import TabPage from '@/layout/components/TabPage'
import ReplayStorage from './ObjectStorage.vue'
import CommandStorage from './CommandStorage.vue'

export default {
  components: {
    TabPage,
    ReplayStorage,
    CommandStorage
  },
  data() {
    return {
      loading: true,
      activeMenu: 'ReplayStorage',
      submenu: storageTabs(this)
    }
  },
  computed: {
    componentData() {
      return {}
    }
  }
}
</script>
