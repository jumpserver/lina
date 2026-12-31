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
import CredentialInfo from './CredentialInfo.vue'

export default {
  components: {
    GenericDetailPage,
    CredentialInfo
  },
  data() {
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      object: {},
      config: {
        getTitle: (row) => row.name,
        url: '/api/v1/ops/credentials',
        activeMenu: 'CredentialInfo',
        submenu: [{ title: this.$t('Basic'), name: 'CredentialInfo' }],
        actions: {
          updateRoute: 'CredentialUpdate',
          canUpdate: () => canEdit && this.$hasPerm('ops.change_credential'),
          canDelete: canEdit && this.$hasPerm('ops.delete_credential'),
          deleteCallback: deleteFrom(this, 'credentials')
        }
      }
    }
  }
}
</script>
