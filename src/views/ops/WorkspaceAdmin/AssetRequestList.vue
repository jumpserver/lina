<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <WorkspaceAssetRequests
      :key="activeMenu"
      :can-approve="canApprove"
      :mine-only="false"
      :status="activeMenu === 'pending' ? 'pending' : ''"
    />
  </TabPage>
</template>

<script>
import { TabPage } from '@/layout/components'
import WorkspaceAssetRequests from '@/views/ops/Workspace/components/WorkspaceAssetRequests.vue'

// Asset requests of every team workspace in the organization, for approvers.
export default {
  name: 'WorkspaceAssetRequestList',
  components: { TabPage, WorkspaceAssetRequests },
  data() {
    return {
      activeMenu: 'pending',
      submenu: [
        { title: this.$t('OpsWorkspace.PendingRequests'), name: 'pending' },
        { title: this.$t('OpsWorkspace.RequestHistory'), name: 'all' }
      ]
    }
  },
  computed: {
    canApprove() {
      return this.$hasPerm('ops.approve_workspaceassetrequest')
    }
  }
}
</script>
