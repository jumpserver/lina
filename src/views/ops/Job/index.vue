<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <component :is="activeMenu" />
  </TabPage>
</template>

<script>
import { jobTabs } from '@/views/ops/menuTabs'
import Adhoc from './components/Adhoc.vue'
import Playbook from './components/PlayBook.vue'
import TabPage from '@/layout/components/TabPage/index.vue'

export default {
  components: {
    Adhoc,
    TabPage,
    Playbook
  },
  data() {
    return {
      activeMenu: 'Adhoc',
      submenu: jobTabs(this)
    }
  }
}
</script>
