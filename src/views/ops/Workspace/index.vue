<template>
  <Page :title="$t('OpsWorkspace.Settings')">
    <WorkspaceInfo
      v-if="perms.isTeam"
      :workspace="current"
      :can-manage="perms.manage"
      @updated="reloadWorkspaces"
      @deleted="onDeleted"
    />
    <IBox v-else class="ops-workspace-personal">
      <h3>{{ $t('OpsWorkspace.PersonalTitle') }}</h3>
      <p>{{ $t('OpsWorkspace.PersonalHelp') }}</p>
      <p>{{ $t('OpsWorkspace.TeamHelp') }}</p>
      <el-button v-if="canCreate" type="primary" @click="showCreateDialog = true">
        <el-icon><Plus /></el-icon>{{ $t('OpsWorkspace.CreateTeam') }}
      </el-button>
    </IBox>
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </Page>
</template>

<script>
import { mapGetters } from 'vuex'
import IBox from '@/components/Common/IBox/index.vue'
import { Page } from '@/layout/components'
import { JOB_CENTER_PATH } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'
import WorkspaceInfo from './components/WorkspaceInfo.vue'

// Settings of the workspace: details and the operator quick run setting of a team
// workspace, or how the personal workspace differs from team workspaces.
export default {
  name: 'OpsWorkspaceSettings',
  components: { IBox, Page, WorkspaceFormDialog, WorkspaceInfo },
  data() {
    return {
      showCreateDialog: false
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms']),
    canCreate() {
      return this.$hasPerm('workspaces.add_workspace') && !this.$store.getters.currentOrgIsRoot
    }
  },
  methods: {
    reloadWorkspaces() {
      return this.$store.dispatch('opsWorkspace/load', { force: true })
    },
    onCreated(workspace) {
      // New workspaces are team workspaces.
      this.$router.push({ name: 'OpsWorkspaceOverview', params: { workspaceId: workspace.id } })
    },
    async onDeleted() {
      await this.$router.push(JOB_CENTER_PATH)
      await this.reloadWorkspaces()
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
