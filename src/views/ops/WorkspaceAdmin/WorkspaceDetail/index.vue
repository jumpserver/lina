<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="workspace"
    :heading="heading"
  >
    <component
      :is="config.activeMenu"
      v-if="workspace.id"
      :key="`${config.activeMenu}:${workspace.id}`"
      v-bind="tabProps"
      @updated="reloadWorkspace"
    />
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage } from '@/layout/components'
import { recordHeading } from '@/layout/components/GenericDetailPage/heading'
import WorkspaceAssetPool from '@/views/ops/Workspace/components/WorkspaceAssetPool.vue'
import WorkspaceAssetRequests from '@/views/ops/Workspace/components/WorkspaceAssetRequests.vue'
import WorkspaceMembers from '@/views/ops/Workspace/components/WorkspaceMembers.vue'
import { ADMIN_REQUEST, WORKSPACES_URL, workspaceUrl } from '../utils'
import WorkspaceAdminInfo from './WorkspaceAdminInfo.vue'

// A team workspace seen by organization administrators, who may not be members.
export default {
  name: 'TeamWorkspaceDetail',
  components: {
    GenericDetailPage,
    WorkspaceAdminInfo,
    WorkspaceAssetPool,
    WorkspaceAssetRequests,
    WorkspaceMembers,
    PendingRequests: WorkspaceAssetRequests,
    RequestHistory: WorkspaceAssetRequests
  },
  data() {
    return {
      workspace: {},
      config: {
        url: WORKSPACES_URL,
        activeMenu: 'WorkspaceAdminInfo',
        hasActivity: false,
        submenu: [
          { title: this.$t('Basic'), name: 'WorkspaceAdminInfo' },
          { title: this.$t('Members'), name: 'WorkspaceMembers' },
          { title: this.$t('OpsWorkspace.AssetPool'), name: 'WorkspaceAssetPool' },
          {
            title: this.$t('OpsWorkspace.PendingRequests'),
            name: 'PendingRequests',
            hidden: () => !this.canApprove
          },
          { title: this.$t('OpsWorkspace.RequestHistory'), name: 'RequestHistory' }
        ]
      }
    }
  },
  computed: {
    canManage() {
      return this.$hasPerm('ops.change_workspace')
    },
    canApprove() {
      // Workspace approvers may approve too, but only administrators reach this page.
      return this.$hasPerm('ops.approve_workspaceassetrequest')
    },
    tabProps() {
      const common = { workspace: this.workspace }
      switch (this.config.activeMenu) {
        case 'WorkspaceMembers':
          return { ...common, canManage: this.canManage }
        case 'WorkspaceAssetPool':
          return {
            ...common,
            canManage: this.canManage,
            canAdd: this.$hasPerm('ops.add_workspaceassetgrant'),
            canRequest: false
          }
        case 'PendingRequests':
          return { ...common, mineOnly: false, status: 'pending', canApprove: this.canApprove }
        case 'RequestHistory':
          return { ...common, mineOnly: false, canApprove: this.canApprove }
        default:
          return { ...common, canManage: this.canManage }
      }
    },
    heading() {
      if (!this.workspace?.id) return null
      const count = this.workspace.members_amount ?? 0
      return recordHeading(
        [
          { key: 'org', text: this.workspace.org_name },
          { key: 'members', text: this.$t('OpsWorkspace.MembersCount', { count }) }
        ],
        [!this.workspace.is_active && { key: 'inactive', text: this.$t('Disabled'), level: 'warn' }]
      )
    }
  },
  methods: {
    async reloadWorkspace() {
      if (!this.workspace.id) return
      const data = await this.$axios.get(workspaceUrl(this.workspace.id), ADMIN_REQUEST)
      this.workspace = { ...this.workspace, ...data }
    }
  }
}
</script>
