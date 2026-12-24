<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <component :is="activeMenu" />
  </TabPage>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import { TabPage } from '@/layout/components'

export default {
  name: 'ScriptsAndPlaybooks',
  components: {
    TabPage,
    scripts: defineAsyncComponent(() => import('./Adhoc.vue')),
    projects: defineAsyncComponent(() => import('./Playbook.vue'))
  },
  data() {
    const submenu = [
      {
        name: 'scripts',
        title: this.$t('Script'),
        hidden: () => !this.$hasPerm('ops.view_script')
      },
      {
        name: 'projects',
        title: this.$t('PlaybookProject'),
        hidden: () => !this.$hasPerm('ops.view_project')
      }
    ]
    return { submenu, activeMenu: submenu.find((item) => !item.hidden())?.name || '' }
  }
}
</script>
