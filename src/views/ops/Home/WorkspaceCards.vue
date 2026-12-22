<template>
  <div v-loading="!loaded" class="ops-workspace-cards">
    <router-link
      v-for="workspace in workspaces"
      :key="workspace.id"
      :to="enterRoute(workspace)"
      class="ops-workspace-card"
    >
      <div class="ops-workspace-card__head">
        <span class="ops-workspace-card__icon" :class="{ 'is-team': isTeam(workspace) }">
          <svg-icon :icon-class="isTeam(workspace) ? 'nav-user-group' : 'nav-user'" />
        </span>
        <span class="ops-workspace-card__name" :title="workspaceName(workspace)">
          {{ workspaceName(workspace) }}
        </span>
        <span v-if="isTeam(workspace) && workspace.my_role" class="ops-workspace-card__role">
          {{ workspace.my_role.label }}
        </span>
      </div>
      <p class="ops-workspace-card__comment">
        {{ isTeam(workspace) ? workspace.comment || '' : $t('OpsWorkspace.PersonalHelp') }}
      </p>
      <div v-if="isTeam(workspace)" class="ops-workspace-card__meta">
        <svg-icon icon-class="nav-user" />
        {{ $t('OpsWorkspace.MembersCount', { count: workspace.members_amount ?? 0 }) }}
      </div>
    </router-link>
    <button
      v-if="canCreate"
      type="button"
      class="ops-workspace-card ops-workspace-card--create"
      @click="showCreateDialog = true"
    >
      <el-icon class="ops-workspace-card__plus"><Plus /></el-icon>
      <span class="ops-workspace-card__name">{{ $t('OpsWorkspace.CreateTeam') }}</span>
      <span class="ops-workspace-card__comment">{{ $t('OpsWorkspace.CreateTeamHelp') }}</span>
    </button>
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { isTeamWorkspace, workspaceRef } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from '@/views/ops/Workspace/components/WorkspaceFormDialog.vue'

// The user's personal workspace and the team workspaces of the organization they belong to.
export default {
  name: 'WorkspaceCards',
  components: { WorkspaceFormDialog },
  data() {
    return { showCreateDialog: false }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['workspaces', 'loaded']),
    canCreate() {
      return this.$hasPerm('workspaces.add_workspace') && !this.$store.getters.currentOrgIsRoot
    }
  },
  methods: {
    isTeam: isTeamWorkspace,
    workspaceName(workspace) {
      if (!isTeamWorkspace(workspace)) return this.$t('OpsWorkspace.Personal')
      // The global organization lists team workspaces of every organization.
      if (this.$store.getters.currentOrgIsRoot && workspace.org_name) {
        return `${workspace.name} (${workspace.org_name})`
      }
      return workspace.name
    },
    enterRoute(workspace) {
      return { name: 'OpsWorkspaceOverview', params: { workspaceId: workspaceRef(workspace) } }
    },
    onCreated(workspace) {
      // New workspaces are team workspaces.
      this.$router.push({ name: 'OpsWorkspaceOverview', params: { workspaceId: workspace.id } })
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  min-height: 120px;
}

.ops-workspace-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 132px;
  padding: 16px;
  color: var(--el-text-color-regular);
  text-align: start;
  font: inherit;
  background-color: var(--page-background-color, #fff);
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    border-color: var(--el-color-primary-light-5);
    box-shadow: var(--el-box-shadow-lighter);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
}

.ops-workspace-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.ops-workspace-card__icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: var(--el-color-primary);
  font-size: 16px;
  background-color: var(--el-color-primary-light-9);
  border-radius: var(--list-corner-radius, 4px);

  &.is-team {
    color: var(--el-color-success);
    background-color: var(--el-color-success-light-9);
  }
}

.ops-workspace-card__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ops-workspace-card__role {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.ops-workspace-card__comment {
  display: -webkit-box;
  flex: 1;
  margin: 0;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.ops-workspace-card__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.ops-workspace-card--create {
  align-items: center;
  justify-content: center;
  text-align: center;
  border-style: dashed;

  .ops-workspace-card__name {
    flex: none;
  }

  .ops-workspace-card__comment {
    flex: none;
  }
}

.ops-workspace-card__plus {
  color: var(--el-color-primary);
  font-size: 20px;
}
</style>
