<template>
  <Page hide-heading>
    <WorkspaceSectionSelect
      :label="$t('OpsWorkspace.Settings')"
      :active="activeMenu"
      :options="sections"
      :clear-query-keys="['approvalScope', 'approvalStatus']"
    />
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
    <el-empty
      v-else-if="activeMenu === 'members' && !perms.isTeam"
      :description="$t('OpsWorkspace.PersonalMembersHelp')"
    >
      <div class="personal-member-actions">
        <el-select
          v-if="teams.length"
          filterable
          :placeholder="$t('OpsWorkspace.Switch')"
          :aria-label="$t('OpsWorkspace.Switch')"
          @change="openTeamMembers"
        >
          <el-option
            v-for="team in teamOptions"
            :key="team.id"
            :value="team.id"
            :label="team.label"
          />
        </el-select>
        <el-button
          @click="
            $router.push({
              name: 'OpsWorkspaceList',
              query: canViewTeams ? { tab: 'team' } : {}
            })
          "
        >
          {{ canViewTeams ? $t('OpsWorkspace.TeamWorkspaces') : $t('OpsWorkspace.AllWorkspaces') }}
        </el-button>
        <el-button v-if="canCreate" type="primary" @click="showCreateDialog = true">
          {{ $t('OpsWorkspace.CreateTeam') }}
        </el-button>
      </div>
    </el-empty>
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
    <AssetApprovals
      v-else-if="activeMenu === 'approvals'"
      :workspace="perms.isTeam ? current : null"
    />
    <template v-else-if="activeMenu === 'rules'">
      <el-alert :title="$t('OpsWorkspace.AutoApprovalRulesHelp')" type="info" :closable="false" />
      <AutoApprovalRuleList />
    </template>
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </Page>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import WorkspaceSectionSelect from './WorkspaceSectionSelect.vue'
import { mapGetters } from 'vuex'
import { QuickActions } from '@/components'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import { Page } from '@/layout/components'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import {
  APPROVAL_PAGE_PERMS,
  isTeamWorkspace,
  isUserInList,
  JOB_CONSOLE_HOME,
  PERSONAL_WORKSPACE_REF,
  shouldShowApprovals
} from '@/utils/jms/opsWorkspace'
import AssetApprovals from '../Approvals/index.vue'
import WorkspaceAssetPool from './components/WorkspaceAssetPool.vue'
import WorkspaceAssetRequests from './components/WorkspaceAssetRequests.vue'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'
import WorkspaceInfo from './components/WorkspaceInfo.vue'
import WorkspaceMembers from './components/WorkspaceMembers.vue'

// Team resources follow the current workspace. The approvals inbox also covers teams
// the approver has not joined, so it is available from the personal workspace too.
export default {
  name: 'OpsWorkspaceSettings',
  components: {
    AssetApprovals,
    AutoApprovalRuleList: defineAsyncComponent(
      () => import('../WorkspaceAdmin/AutoApprovalRuleList.vue')
    ),
    DetailCard,
    QuickActions,
    Page,
    TwoCol,
    WorkspaceAssetPool,
    WorkspaceAssetRequests,
    WorkspaceFormDialog,
    WorkspaceInfo,
    WorkspaceSectionSelect,
    WorkspaceMembers
  },
  data() {
    return { showCreateDialog: false }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms', 'workspaces', 'approvalCount']),
    sections() {
      const items = [
        { value: 'settings', label: this.$t('Basic') },
        { value: 'members', label: this.$t('Members') }
      ]
      if (this.perms.isTeam) {
        items.push({ value: 'pool', label: this.$t('OpsWorkspace.AssetPool') })
        if (this.perms.edit) {
          items.push({
            value: 'requests',
            label: this.$t('OpsWorkspace.MyRequests')
          })
        }
      }
      if (this.showApprovals) {
        items.push({
          value: 'approvals',
          label: this.$t('OpsWorkspace.AssetApprovals')
        })
      }
      if (this.$hasPerm('workspaces.view_workspaceassetautoapprovalrule')) {
        items.push({
          value: 'rules',
          label: this.$t('OpsWorkspace.AutoApprovalRules')
        })
      }
      return items
    },
    activeMenu() {
      const name = this.$route.query.tab
      return this.sections.some((item) => item.value === name) ? name : 'settings'
    },
    teams() {
      return this.workspaces.filter(isTeamWorkspace)
    },
    teamOptions() {
      return this.teams.map((team) => ({
        id: team.id,
        label:
          this.$store.getters.currentOrgIsRoot && team.org_name
            ? `${team.name} (${team.org_name})`
            : team.name
      }))
    },
    canViewTeams() {
      return this.$hasPerm('workspaces.view_workspace')
    },
    showApprovals() {
      // A notification can arrive before the pending count loads. Keep the inbox open
      // after the final request is processed too. The API filters requests by user.
      if (this.$route.query.tab === 'approvals') return true
      const userId = this.$store.state.users.profile.id
      return shouldShowApprovals({
        hasPerm: APPROVAL_PAGE_PERMS.some((perm) => this.$hasPerm(perm)),
        count: this.approvalCount,
        isApprover:
          isUserInList(this.current?.asset_approvers, userId) ||
          this.teams.some((team) => isUserInList(team.asset_approvers, userId))
      })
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
    openTeamMembers(id) {
      return this.$router.push({
        name: 'OpsWorkspaceSettings',
        query: { oid: this.$route.query.oid, workspace: id, tab: 'members' }
      })
    },
    reloadWorkspaces() {
      return this.$store.dispatch('opsWorkspace/load', { force: true })
    },
    onCreated(workspace) {
      if (this.activeMenu === 'members') return this.openTeamMembers(workspace.id)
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

<style lang="scss" scoped>
.personal-member-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;

  .el-select {
    width: 220px;
    max-width: 100%;
  }

  .el-button {
    margin: 0;
  }
}
</style>
