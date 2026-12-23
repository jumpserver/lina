<template>
  <Page>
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
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </Page>
</template>

<script>
import { mapGetters } from 'vuex'
import { QuickActions } from '@/components'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import { Page } from '@/layout/components'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { JOB_CONSOLE_HOME, PERSONAL_WORKSPACE_REF } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'
import WorkspaceInfo from './components/WorkspaceInfo.vue'

// Settings of the current workspace: details and the operator quick run setting of a team
// workspace, or how the personal workspace differs from team workspaces.
export default {
  name: 'OpsWorkspaceSettings',
  components: { DetailCard, Page, QuickActions, TwoCol, WorkspaceFormDialog, WorkspaceInfo },
  data() {
    return {
      showCreateDialog: false
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms']),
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
