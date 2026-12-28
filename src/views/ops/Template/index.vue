<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <component :is="activeMenu" />
  </TabPage>
</template>

<script>
import { templateTabs } from '@/views/ops/menuTabs'
import { TabPage } from '@/layout/components'
import Adhoc from '@/views/ops/Template/Adhoc'
import Playbook from '@/views/ops/Template/Playbook'

export default {
  name: 'Index',
  components: {
    TabPage,
    Adhoc,
    Playbook
  },
  data() {
    return {
      activeMenu: 'Adhoc',
      submenu: templateTabs(this)
    }
  }
}
</script>
