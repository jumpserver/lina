<template>
  <sidebar-menu
    class="jobs-nav"
    :collapse="isCollapse"
    :active="activeMenu"
    :aria-label="$t('JobConsole')"
  >
    <section>
      <sidebar-menu-link
        v-for="link in links"
        :key="link.name"
        :to="{ name: link.name }"
        :menu-index="link.name"
        :label="link.meta.title"
        :icon="link.meta.icon"
        :collapse="isCollapse"
        :aria-current="activeMenu === link.name ? 'page' : undefined"
      />
    </section>
    <div class="group-title">
      <button
        v-if="!isCollapse"
        class="group-toggle"
        type="button"
        :aria-expanded="expanded"
        aria-controls="jobs-workspaces"
        @click="expanded = !expanded"
      >
        <TreeChevron class="chevron" />
        <span>{{ $t('Workspace') }}</span>
      </button>
      <router-link
        class="workspace-directory"
        :to="{ name: 'OpsWorkspaceList' }"
        :title="$hideButtonTooltips ? undefined : $t('OpsWorkspace.AllWorkspaces')"
        :aria-label="$t('OpsWorkspace.AllWorkspaces')"
      >
        <svg-icon icon-class="nav-grid" />
      </router-link>
      <button
        v-if="canCreate && !isCollapse"
        type="button"
        :title="$hideButtonTooltips ? undefined : $t('OpsWorkspace.CreateTeam')"
        :aria-label="$t('OpsWorkspace.CreateTeam')"
        @click="creating = true"
      >
        <el-icon><Plus /></el-icon>
      </button>
    </div>
    <el-scrollbar
      v-show="expanded || isCollapse"
      id="jobs-workspaces"
      ref="spaceList"
      class="workspace-list"
      :view-class="isCollapse ? '' : 'sidebar-submenu'"
    >
      <div v-for="item in spaces" :key="item.ref" class="space nest-menu">
        <sidebar-menu-link
          :to="location(item.space, home)"
          :menu-index="item.ref"
          :icon="item.icon"
          :label="item.label"
          :title="isCollapse || $hideButtonTooltips ? undefined : item.label"
          :collapse="isCollapse"
          :aria-current="activeMenu === item.ref ? 'page' : undefined"
          is-nest
        />
        <router-link
          v-if="!isCollapse"
          class="settings"
          aria-current="false"
          :to="location(item.space, 'OpsWorkspaceSettings')"
          :title="$hideButtonTooltips ? undefined : $t('OpsWorkspace.Settings')"
          :aria-label="item.label + ' · ' + $t('OpsWorkspace.Settings')"
        >
          <svg-icon icon-class="nav-setting" />
        </router-link>
      </div>
    </el-scrollbar>
    <section v-if="$router.hasRoute('OpsLibrary')" class="library">
      <sidebar-menu-link
        :to="{ name: 'OpsLibrary' }"
        menu-index="OpsLibrary"
        icon="nav-shapes"
        :label="$t('OpsLibrary.Title')"
        :collapse="isCollapse"
        :aria-current="activeMenu === 'OpsLibrary' ? 'page' : undefined"
      />
    </section>
    <ExecutionQueue
      v-if="$router.hasRoute(inWorkspace ? 'Execution' : 'AllExecutions')"
      :active="activeMenu === 'ExecutionQueue'"
      :joined="!inWorkspace"
      :collapsed="isCollapse"
    />
    <WorkspaceFormDialog v-if="creating" v-model:visible="creating" @saved="onCreated" />
  </sidebar-menu>
</template>

<script>
import { mapGetters } from 'vuex'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import {
  canOpenQuickRun,
  isTeamWorkspace,
  workspacePath,
  workspaceRef,
  workspaceSlug
} from '@/utils/jms/opsWorkspace'
import SidebarMenu from '@/layout/components/NavLeft/SidebarMenu.vue'
import SidebarMenuLink from '@/layout/components/NavLeft/SidebarMenuLink.vue'
import ExecutionQueue from './components/ExecutionQueue.vue'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'

export default {
  name: 'WorkspaceSidebar',
  components: { SidebarMenu, SidebarMenuLink, TreeChevron, WorkspaceFormDialog, ExecutionQueue },
  props: { isCollapse: Boolean },
  data() {
    return { creating: false, expanded: true }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['workspaces', 'current', 'currentRef']),
    links() {
      return ['JobConsoleOverview', 'QuickRunWorkspace', 'FavoriteJobs', 'RecentJobs']
        .filter((name) => this.$router.hasRoute(name))
        .filter(
          (name) =>
            name !== 'QuickRunWorkspace' ||
            (this.workspaces?.some((space) => space.capabilities?.ops?.quick_run) &&
              canOpenQuickRun(this))
        )
        .map((name) => this.$router.resolve({ name }))
    },
    home() {
      return [
        'JobManagement',
        'ScriptList',
        'InventoryList',
        'Execution',
        'OpsWorkspaceSettings'
      ].find((name) => this.$router.hasRoute(name))
    },
    inWorkspace() {
      return Boolean(this.$route.meta.sectionNav) && this.$route.name !== 'QuickRunWorkspace'
    },
    activeMenu() {
      const { name, query } = this.$route
      if (
        ['AllExecutions', 'Execution'].includes(name) &&
        ['queue', 'queued', 'running'].includes(query.tab)
      ) {
        return 'ExecutionQueue'
      }
      if (this.inWorkspace) return this.currentRef
      return ['AllExecutions', 'ScheduledJobs'].includes(name) ? 'JobConsoleOverview' : name
    },
    spaces() {
      const spaces = [...this.workspaces]
      if (this.current && !spaces.some((item) => item.id === this.current.id)) {
        spaces.push(this.current)
      }
      return spaces.map((space) => {
        const team = isTeamWorkspace(space)
        const org =
          this.$store.getters.currentOrgIsRoot && space.org_name ? ' (' + space.org_name + ')' : ''
        return {
          ref: workspaceRef(space),
          space,
          label: team ? space.name + org : this.$t('OpsWorkspace.Personal'),
          icon: team ? 'nav-user-group' : 'nav-user'
        }
      })
    },
    canCreate() {
      return this.$hasPerm('workspaces.add_workspace') && !this.$store.getters.currentOrgIsRoot
    }
  },
  watch: {
    expanded: 'revealWorkspace',
    isCollapse: 'revealWorkspace',
    currentRef: 'revealWorkspace',
    inWorkspace: 'revealWorkspace',
    spaces: 'revealWorkspace'
  },
  mounted() {
    this.revealWorkspace()
  },
  created() {
    this.$store.dispatch('opsWorkspace/load')
  },
  methods: {
    async revealWorkspace() {
      if (!this.inWorkspace || (!this.expanded && !this.isCollapse)) return
      await this.$nextTick()
      const wrap = this.$refs.spaceList?.wrapRef
      wrap?.querySelector('.el-menu-item.is-active')?.scrollIntoView({ block: 'nearest' })
    },
    location(space, name) {
      const { path } = this.$router.resolve({ name })
      const query = { oid: this.$route.query.oid }
      if (this.$store.getters.currentOrgIsRoot && space.org_id) query.workspace_org = space.org_id
      return { path: workspacePath(path, workspaceSlug(space)), query }
    },
    async onCreated(space) {
      this.creating = false
      this.expanded = true
      await this.$store.dispatch('opsWorkspace/load', { force: true })
      this.$router.push(this.location(space, this.home))
    }
  }
}
</script>

<style lang="scss" scoped>
.jobs-nav {
  display: flex;
  flex-direction: column;
  // Keep at least two workspaces reachable even on short landscape screens.
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;

  section,
  .group-title {
    flex: none;
  }

  section + .group-title,
  .library {
    border-top: 1px solid var(--menu-border, var(--panel-border-color));
    margin-top: 8px;
    padding-top: 8px;
  }

  .library,
  .workspace-list + .execution-queue {
    margin-top: auto;
  }

  .workspace-list {
    flex: 1 1 auto;
    min-height: 76px;
    height: auto;
  }

  .group-title {
    display: flex;
    align-items: center;
    justify-content: center;
    padding-right: 8px;
    padding-bottom: 4px;
    --menu-icon-gap: 0;
  }

  &.el-menu--collapse .group-title {
    padding-right: 0;
  }

  button,
  .workspace-directory,
  .settings {
    color: inherit;
    border: none;
    background: transparent;
    cursor: pointer;
  }

  .group-title > .group-toggle {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
    gap: 10px;
    padding-block: 4px;
    text-align: left;

    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .chevron {
      flex: none;
      width: 7px;
      height: 7px;
      margin-inline: calc((var(--menu-icon-size) - 7px) / 2);
      opacity: 0.75;
      transition: transform var(--el-transition-duration);
    }
    &[aria-expanded='true'] .chevron {
      transform: rotate(90deg);
    }
    &:hover {
      opacity: 1;
    }
  }

  .settings,
  .workspace-directory,
  button:not(.group-toggle) {
    display: grid;
    place-items: center;
    flex: none;
    max-width: 26px;
    width: 26px;
    height: 26px;
    padding: 0;
    border-radius: var(--list-corner-radius, 4px);
    &:hover {
      background: var(--sidebar-hover-bg);
    }
    .el-icon {
      font-size: var(--menu-icon-size);
      margin-right: 0;
    }
  }

  .space {
    position: relative;
  }

  &:not(.el-menu--collapse) .space :deep(.el-menu-item) {
    --el-menu-level: 1;
    padding-right: 38px;
  }

  .settings {
    position: absolute;
    z-index: 3;
    top: 50%;
    right: 9px;
    transform: translateY(-50%);
    color: var(--menu-text);
    --menu-icon-gap: 0;
    opacity: 0.65;
  }

  @media (hover: hover) {
    .space:not(:hover, :focus-within, :has(.is-active)) .settings {
      opacity: 0;
    }
  }
}
</style>
