<template>
  <TabPage v-if="perms.isTeam" v-model:active-menu="activeMenu" :submenu="submenu">
    <component :is="activeMenu" :key="activeMenu" v-bind="tabProps" @updated="reloadWorkspaces" />
  </TabPage>
  <Page v-else>
    <IBox class="ops-workspace-personal">
      <h3>{{ $t('OpsWorkspace.PersonalTitle') }}</h3>
      <p>{{ $t('OpsWorkspace.PersonalHelp') }}</p>
      <p>{{ $t('OpsWorkspace.TeamHelp') }}</p>
      <el-button v-if="canCreate" type="primary" @click="showCreateDialog = true">
        <el-icon><Plus /></el-icon>{{ $t('OpsWorkspace.CreateTeam') }}
      </el-button>
    </IBox>
    <WorkspaceFormDialog v-if="showCreateDialog" v-model:visible="showCreateDialog" />
  </Page>
</template>

<script>
import { mapGetters } from 'vuex'
import IBox from '@/components/Common/IBox/index.vue'
import { Page, TabPage } from '@/layout/components'
import WorkspaceAssetPool from './components/WorkspaceAssetPool.vue'
import WorkspaceAssetRequests from './components/WorkspaceAssetRequests.vue'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'
import WorkspaceInfo from './components/WorkspaceInfo.vue'
import WorkspaceMembers from './components/WorkspaceMembers.vue'
import { isUserInList } from '@/utils/jms/opsWorkspace'

export default {
  name: 'OpsWorkspaceSettings',
  components: {
    IBox,
    Page,
    TabPage,
    WorkspaceAssetPool,
    WorkspaceAssetRequests,
    WorkspaceFormDialog,
    WorkspaceInfo,
    WorkspaceMembers,
    PendingApprovals: WorkspaceAssetRequests
  },
  data() {
    return {
      activeMenu: 'WorkspaceInfo',
      showCreateDialog: false,
      submenu: [
        { title: this.$t('Basic'), name: 'WorkspaceInfo' },
        { title: this.$t('Members'), name: 'WorkspaceMembers' },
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
    canManage() {
      // `my_actions` includes the organization administrator override.
      return this.perms.manage
    },
    canApprove() {
      // Workspace approvers, else organization administrators with the approve permission.
      const userId = this.$store.state.users.profile.id
      return (
        isUserInList(this.current.asset_approvers, userId) ||
        this.$hasPerm('ops.approve_workspaceassetrequest')
      )
    },
    tabProps() {
      const props = { workspace: this.current, canManage: this.canManage }
      switch (this.activeMenu) {
        case 'WorkspaceAssetPool':
          return {
            ...props,
            canRequest: this.perms.edit,
            canAdd: this.$hasPerm('ops.add_workspaceassetgrant')
          }
        case 'WorkspaceAssetRequests':
          return { ...props, canRequest: this.perms.edit }
        case 'PendingApprovals':
          return { ...props, mineOnly: false, status: 'pending', canApprove: true }
        default:
          return props
      }
    },
    canCreate() {
      return this.$hasPerm('ops.add_workspace') && !this.$store.getters.currentOrgIsRoot
    }
  },
  methods: {
    reloadWorkspaces() {
      return this.$store.dispatch('opsWorkspace/load', { force: true })
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-personal {
  max-width: 720px;

  h3 {
    margin: 0 0 12px;
    font-size: 16px;
    font-weight: 500;
  }

  p {
    margin: 0 0 12px;
    color: var(--el-text-color-regular);
    line-height: 1.6;
  }
}
</style>
