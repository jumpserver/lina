<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { taskTabs } from '@/views/settings/menuTabs'
import TabPage from '@/layout/components/TabPage/index.vue'
import TaskList from './TaskList.vue'
import Clean from './Clean.vue'

export default {
  name: 'Index',
  components: { TabPage, TaskList, Clean },
  data() {
    return {
      activeMenu: 'TaskList',
      submenu: taskTabs(this)
    }
  }
}
</script>
