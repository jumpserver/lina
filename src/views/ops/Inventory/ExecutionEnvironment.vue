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

export default {
  name: 'ExecutionEnvironment',
  components: {
    TabPage,
    inventories: markRaw(defineAsyncComponent(() => import('./InventoryList.vue'))),
    'variable-sets': markRaw(
      defineAsyncComponent(() => import('@/views/ops/VariableSet/VariableSetList.vue'))
    ),
    credentials: markRaw(
      defineAsyncComponent(() => import('@/views/ops/Credential/CredentialList.vue'))
    )
  },
  data() {
    const submenu = [
      {
        title: this.$t('OpsInventory.Title'),
        name: 'inventories',
        hidden: () => !this.$hasPerm('ops.view_inventory')
      },
      {
        title: this.$t('OpsVariableSet.Title'),
        name: 'variable-sets',
        hidden: () => !this.$hasPerm('ops.view_variableset')
      },
      {
        title: this.$t('OpsCredential.Title'),
        name: 'credentials',
        hidden: () => !this.$hasPerm('ops.view_credential')
      }
    ]
    return { submenu, activeMenu: submenu.find((tab) => !tab.hidden())?.name || '' }
  }
}
</script>
