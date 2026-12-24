<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive>
      <component :is="activeMenu" :key="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { defineAsyncComponent, markRaw } from 'vue'
import { TabPage } from '@/layout/components'

// Quick runs of the current workspace: a command, or a file transfer (`?tab=file`).
export default {
  name: 'OpsQuickRun',
  components: {
    TabPage,
    command: markRaw(defineAsyncComponent(() => import('@/views/ops/Adhoc/QuickJob.vue'))),
    file: markRaw(defineAsyncComponent(() => import('@/views/ops/File/index.vue')))
  },
  data() {
    return {
      activeMenu: 'command',
      submenu: [
        {
          title: this.$t('Command'),
          name: 'command',
          hidden: () =>
            !this.$hasPerm(['ops.view_jobtemplate', 'ops.add_jobtemplate', 'ops.add_jobexecution'])
        },
        {
          title: this.$t('FileTransfer'),
          name: 'file',
          hidden: () => !this.$hasPerm('rbac.view_filemanager')
        }
      ]
    }
  }
}
</script>
