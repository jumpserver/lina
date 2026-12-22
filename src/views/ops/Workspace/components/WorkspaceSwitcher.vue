<template>
  <div class="ops-workspace-switcher">
    <el-dropdown
      trigger="click"
      placement="bottom-end"
      :disabled="disabled"
      popper-class="ops-workspace-switcher__menu"
      @command="onCommand"
    >
      <el-button
        class="ops-workspace-switcher__trigger"
        :disabled="disabled"
        :aria-label="$t('OpsWorkspace.Switch')"
      >
        <svg-icon :icon-class="perms.isTeam ? 'nav-user-group' : 'nav-user'" />
        <span class="ops-workspace-switcher__name" :title="currentName">{{ currentName }}</span>
        <span v-if="perms.isTeam && current.my_role" class="ops-workspace-switcher__role">
          {{ current.my_role.label }}
        </span>
        <el-icon class="el-icon--right"><ArrowDown /></el-icon>
      </el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="item in workspaces"
            :key="item.id"
            :command="item.id"
            :class="{ 'is-current': item.id === current.id }"
          >
            <svg-icon
              class="ops-workspace-switcher__icon"
              :icon-class="isTeam(item) ? 'nav-user-group' : 'nav-user'"
            />
            <span class="ops-workspace-switcher__item-name">{{ workspaceName(item) }}</span>
            <span v-if="isTeam(item) && item.my_role" class="ops-workspace-switcher__item-role">
              {{ item.my_role.label }}
            </span>
          </el-dropdown-item>
          <el-dropdown-item v-if="canCreate" divided :command="CREATE">
            <el-icon><Plus /></el-icon>
            {{ $t('OpsWorkspace.CreateTeam') }}
          </el-dropdown-item>
          <el-dropdown-item v-if="hasSettingsRoute" :divided="!canCreate" :command="SETTINGS">
            <el-icon><Setting /></el-icon>
            {{ $t('OpsWorkspace.Settings') }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <WorkspaceFormDialog v-if="showCreateDialog" v-model:visible="showCreateDialog" />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { DRAWER_QUERY_KEYS } from '@/components/Drawer/route'
import { isTeamWorkspace } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from './WorkspaceFormDialog.vue'

const CREATE = '__create__'
const SETTINGS = '__settings__'

export default {
  name: 'WorkspaceSwitcher',
  components: { WorkspaceFormDialog },
  props: {
    disabled: { type: Boolean, default: false }
  },
  data() {
    return {
      CREATE,
      SETTINGS,
      showCreateDialog: false
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['workspaces', 'current', 'perms']),
    currentName() {
      return this.workspaceName(this.current)
    },
    canCreate() {
      return this.$hasPerm('ops.add_workspace') && !this.$store.getters.currentOrgIsRoot
    },
    hasSettingsRoute() {
      return this.$router.hasRoute('OpsWorkspaceSettings')
    }
  },
  created() {
    this.$store.dispatch('opsWorkspace/load')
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
    onCommand(command) {
      if (command === CREATE) {
        this.showCreateDialog = true
        return
      }
      if (command === SETTINGS) {
        this.$router.push({ name: 'OpsWorkspaceSettings' })
        return
      }
      this.switchTo(command)
    },
    async switchTo(workspaceId) {
      if (workspaceId === this.current.id) return
      // Records of a detail page or drawer belong to the workspace being left.
      const route = this.$route
      const query = { ...route.query }
      DRAWER_QUERY_KEYS.forEach((key) => delete query[key])
      if (route.params?.id && route.meta?.activeMenu) {
        await this.$router.push(route.meta.activeMenu)
      } else if (Object.keys(query).length !== Object.keys(route.query).length) {
        await this.$router.replace({ query })
      }
      await this.$store.dispatch('opsWorkspace/switch', workspaceId)
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-switcher {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  margin-inline-start: 8px;
}

.ops-workspace-switcher__trigger {
  max-width: 280px;
  border-radius: var(--list-corner-radius, 4px);

  > :deep(span) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
}

.ops-workspace-switcher__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ops-workspace-switcher__role {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>

<style lang="scss">
.ops-workspace-switcher__menu {
  .el-dropdown-menu__item {
    gap: 6px;
    min-width: 200px;
    border-radius: var(--list-corner-radius, 4px);

    &.is-current {
      color: var(--el-color-primary);
      font-weight: 500;
    }
  }

  .ops-workspace-switcher__item-name {
    flex: 1;
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ops-workspace-switcher__item-role {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }
}
</style>
