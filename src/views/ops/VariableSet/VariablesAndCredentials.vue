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

// Variable sets and credentials of the workspace (`?tab=credentials`); job templates bind both.
export default {
  name: 'OpsVariablesAndCredentials',
  components: {
    TabPage,
    'variable-sets': markRaw(defineAsyncComponent(() => import('./VariableSetList.vue'))),
    credentials: markRaw(
      defineAsyncComponent(() => import('@/views/ops/Credential/CredentialList.vue'))
    )
  },
  data() {
    return {
      activeMenu: 'variable-sets',
      submenu: [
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
    }
  }
}
</script>
