<template>
  <TabPage
    v-model:active-menu="activeMenu"
    :submenu="submenu"
    :title="$t('OpsWorkspace.AssetPool')"
  >
    <component :is="activeMenu" :key="activeMenu" v-bind="tabProps" @updated="reloadWorkspaces" />
  </TabPage>
</template>

<script>
import { mapGetters } from 'vuex'
import { TabPage } from '@/layout/components'
import { isUserInList } from '@/utils/jms/opsWorkspace'
import WorkspaceAssetPool from './components/WorkspaceAssetPool.vue'
import WorkspaceAssetRequests from './components/WorkspaceAssetRequests.vue'

// The asset pool of a team workspace, with the user's requests and those to approve.
export default {
  name: 'OpsWorkspacePool',
  components: {
    TabPage,
    WorkspaceAssetPool,
    WorkspaceAssetRequests,
    PendingApprovals: WorkspaceAssetRequests
  },
  data() {
    return {
      activeMenu: 'WorkspaceAssetPool',
      submenu: [
        { title: this.$t('OpsWorkspace.AssetPool'), name: 'WorkspaceAssetPool' },
        {
          title: this.$t('OpsWorkspace.MyRequests'),
          name: 'WorkspaceAssetRequests',
          hidden: () => !this.perms.edit
        },
        {
          title: this.$t('OpsWorkspace.PendingRequests'),
          name: 'PendingApprovals',
          hidden: () => !this.canApprove
        }
      ]
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms']),
    canApprove() {
      // Workspace approvers, else organization administrators with the approve permission.
      const userId = this.$store.state.users.profile.id
      return (
        isUserInList(this.current.asset_approvers, userId) ||
        this.$hasPerm('workspaces.approve_workspaceassetrequest')
      )
    },
    tabProps() {
      // `my_actions` includes the organization administrator override.
      const props = { workspace: this.current, canManage: this.perms.manage }
      switch (this.activeMenu) {
        case 'WorkspaceAssetPool':
          return {
            ...props,
            canRequest: this.perms.edit,
            canAdd: this.$hasPerm('workspaces.add_workspaceassetgrant')
          }
        case 'WorkspaceAssetRequests':
          return { ...props, canRequest: this.perms.edit }
        case 'PendingApprovals':
          return { ...props, mineOnly: false, status: 'pending' }
        default:
          return props
      }
    }
  },
  methods: {
    reloadWorkspaces() {
      return this.$store.dispatch('opsWorkspace/load', { force: true })
    }
  }
}
</script>
