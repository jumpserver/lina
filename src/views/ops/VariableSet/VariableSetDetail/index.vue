<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="object"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="object" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage } from '@/layout/components'
import { deleteFrom } from '@/views/ops/Binding/deleteGuard'
import VariableSetInfo from './VariableSetInfo.vue'

export default {
  components: {
    GenericDetailPage,
    VariableSetInfo
  },
  data() {
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      object: {},
      config: {
        getTitle: (row) => row.name,
        url: '/api/v1/ops/variable-sets',
        activeMenu: 'VariableSetInfo',
        submenu: [{ title: this.$t('Basic'), name: 'VariableSetInfo' }],
        actions: {
          updateRoute: 'VariableSetUpdate',
          canUpdate: () => canEdit && this.$hasPerm('ops.change_variableset'),
          canDelete: canEdit && this.$hasPerm('ops.delete_variableset'),
          deleteCallback: deleteFrom(this, 'variable-sets')
        }
      }
    }
  }
}
</script>
