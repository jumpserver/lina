<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <template v-if="activeMenu === 'settings'">
      <WorkspaceInfo
        v-if="perms.isTeam"
        :workspace="current"
        :can-manage="perms.manage"
        @updated="reloadWorkspaces"
        @deleted="onDeleted"
      />
      <TwoCol v-else>
        <DetailCard :items="personalItems" />
        <template #right>
          <QuickActions :title="$t('OpsWorkspace.TeamWorkspaces')" :actions="personalActions" />
        </template>
      </TwoCol>
    </template>
    <WorkspaceMembers
      v-else-if="activeMenu === 'members'"
      key="members"
      :workspace="current"
      :can-manage="perms.manage"
      @updated="reloadWorkspaces"
    />
    <WorkspaceAssetPool
      v-else-if="activeMenu === 'pool'"
      key="pool"
      :workspace="current"
      :can-manage="perms.manage"
      :can-request="perms.edit"
      :can-add="$hasPerm('workspaces.add_workspaceassetgrant')"
      @updated="reloadWorkspaces"
    />
    <WorkspaceAssetRequests
      v-else-if="activeMenu === 'requests'"
      key="requests"
      :workspace="current"
      :can-request="perms.edit"
    />
    <WorkspaceAssetRequests
      v-else-if="activeMenu === 'pending'"
      key="pending"
      :workspace="current"
      :mine-only="false"
      status="pending"
    />
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </TabPage>
</template>

<script>
import { mapGetters } from 'vuex'
import { QuickActions } from '@/components'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import { TabPage } from '@/layout/components'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { isUserInList, JOB_CONSOLE_HOME, PERSONAL_WORKSPACE_REF } from '@/utils/jms/opsWorkspace'
import WorkspaceAssetPool from './components/WorkspaceAssetPool.vue'
import WorkspaceAssetRequests from './components/WorkspaceAssetRequests.vue'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'
import WorkspaceInfo from './components/WorkspaceInfo.vue'
import WorkspaceMembers from './components/WorkspaceMembers.vue'

/**
 * The current workspace, as tabs: its settings (or how the personal workspace differs
 * from team workspaces), and for team workspaces the members, the asset pool, the user's
 * asset requests and those to approve. `/jobs/members` and `/jobs/pool` open their tab.
 */
export default {
  name: 'OpsWorkspaceSettings',
  components: {
    DetailCard,
    QuickActions,
    TabPage,
    TwoCol,
    WorkspaceAssetPool,
    WorkspaceAssetRequests,
    WorkspaceFormDialog,
    WorkspaceInfo,
    WorkspaceMembers
  },
  data() {
    const notTeam = () => !this.perms.isTeam
    return {
      activeMenu: 'settings',
      showCreateDialog: false,
      submenu: [
        { title: this.$t('Basic'), name: 'settings' },
        { title: this.$t('Members'), name: 'members', hidden: notTeam },
        { title: this.$t('OpsWorkspace.AssetPool'), name: 'pool', hidden: notTeam },
        {
          title: this.$t('OpsWorkspace.MyRequests'),
          name: 'requests',
          hidden: () => notTeam() || !this.perms.edit
        },
        {
          title: this.$t('OpsWorkspace.PendingRequests'),
          name: 'pending',
          hidden: () => notTeam() || !this.canApprove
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
    canCreate() {
      return this.$hasPerm('workspaces.add_workspace') && !this.$store.getters.currentOrgIsRoot
    },
    personalItems() {
      const user = this.$store.getters.currentUser || {}
      return [
        { key: this.$t('Name'), value: this.$t('OpsWorkspace.Personal') },
        { key: this.$t('OpsWorkspace.Owners'), value: user.name || user.username || '-' },
        { key: this.$t('Description'), value: this.$t('OpsWorkspace.PersonalHelp') }
      ]
    },
    personalActions() {
      return [
        {
          title: this.$t('OpsWorkspace.CreateTeam'),
          has: this.canCreate,
          attrs: {
            type: 'primary',
            label: this.$t('Create'),
            showTip: true,
            tip: this.$t('OpsWorkspace.TeamHelp')
          },
          callbacks: {
            click: () => {
              this.showCreateDialog = true
            }
          }
        },
        {
          title: this.$t('OpsWorkspace.AllWorkspaces'),
          attrs: { type: 'primary', label: this.$t('View') },
          callbacks: { click: () => this.$router.push({ name: 'OpsWorkspaceList' }) }
        }
      ]
    }
  },
  methods: {
    reloadWorkspaces() {
      return this.$store.dispatch('opsWorkspace/load', { force: true })
    },
    onCreated(workspace) {
      // New workspaces are team workspaces: open the overview of the new one.
      this.$store.dispatch('opsWorkspace/switchTo', { ref: workspace.id, path: JOB_CONSOLE_HOME })
    },
    onDeleted() {
      this.$store.dispatch('opsWorkspace/switchTo', {
        ref: PERSONAL_WORKSPACE_REF,
        path: JOB_CONSOLE_HOME
      })
    }
  }
}
</script>
