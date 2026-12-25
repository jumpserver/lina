<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive><component :is="activeMenu" :key="activeMenu" /></keep-alive>
  </TabPage>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import { TabPage } from '@/layout/components'

export default {
  name: 'WorkspaceResources',
  components: {
    TabPage,
    scripts: defineAsyncComponent(() => import('./Adhoc.vue')),
    projects: defineAsyncComponent(() => import('./Playbook.vue')),
    inventories: defineAsyncComponent(() => import('../Inventory/InventoryList.vue')),
    'variable-sets': defineAsyncComponent(() => import('../VariableSet/VariableSetList.vue')),
    credentials: defineAsyncComponent(() => import('../Credential/CredentialList.vue'))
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
      },
      {
        name: 'inventories',
        title: this.$t('OpsInventory.Title'),
        hidden: () => !this.$hasPerm('ops.view_inventory')
      },
      {
        name: 'variable-sets',
        title: this.$t('OpsVariableSet.Title'),
        hidden: () => !this.$hasPerm('ops.view_variableset')
      },
      {
        name: 'credentials',
        title: this.$t('OpsCredential.Title'),
        hidden: () => !this.$hasPerm('ops.view_credential')
      }
    ]
    // Preserve the default tab for old inventory links and post-save redirects.
    const defaults = this.$route.name === 'InventoryList' ? submenu.slice(2) : submenu
    return { submenu, activeMenu: defaults.find((item) => !item.hidden())?.name || '' }
  }
}
</script>
