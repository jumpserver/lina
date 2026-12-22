<template>
  <div class="ops-workspace-shell">
    <PageHeading class="ops-workspace-shell__heading">
      <!-- Sub-pages show their own heading with the notices; show them only once. -->
      <template v-if="!isTabRoot" #globalNotification />
      <nav class="ops-workspace-crumb" :aria-label="$t('JobCenter')">
        <router-link class="ops-workspace-crumb__home" :to="homePath">
          {{ $t('JobCenter') }}
        </router-link>
        <span class="ops-workspace-crumb__sep" aria-hidden="true">/</span>
        <el-dropdown
          trigger="click"
          placement="bottom-start"
          popper-class="ops-workspace-crumb__menu"
          @command="onJump"
        >
          <button
            type="button"
            class="ops-workspace-crumb__current"
            :aria-label="$t('OpsWorkspace.Switch')"
          >
            <svg-icon :icon-class="isTeam ? 'nav-user-group' : 'nav-user'" />
            <span class="ops-workspace-crumb__name" :title="currentName">{{ currentName }}</span>
            <el-icon class="ops-workspace-crumb__arrow"><ArrowDown /></el-icon>
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="item in menuWorkspaces"
                :key="item.id"
                :command="item"
                :class="{ 'is-current': item.id === workspace?.id }"
              >
                <svg-icon :icon-class="isTeamWorkspace(item) ? 'nav-user-group' : 'nav-user'" />
                <span class="ops-workspace-crumb__item-name">{{ workspaceName(item) }}</span>
                <span
                  v-if="isTeamWorkspace(item) && item.my_role"
                  class="ops-workspace-crumb__role"
                >
                  {{ item.my_role.label }}
                </span>
              </el-dropdown-item>
              <el-dropdown-item divided :command="HOME">
                <el-icon><Grid /></el-icon>
                {{ $t('OpsWorkspace.AllWorkspaces') }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <span v-if="isTeam && workspace.my_role" class="ops-workspace-crumb__role">
          {{ workspace.my_role.label }}
        </span>
      </nav>
      <template #rightSide>
        <div v-if="workspace" class="ops-workspace-shell__actions">
          <el-button v-if="canOpen('QuickAdhoc')" type="primary" @click="open('QuickAdhoc')">
            <svg-icon icon-class="nav-bolt" />
            <span>{{ $t('OpsWorkspace.QuickRun') }}</span>
          </el-button>
          <el-button v-if="canOpen('OpsFileTransfer')" @click="open('OpsFileTransfer')">
            <svg-icon icon-class="nav-transfer" />
            <span>{{ $t('OpsWorkspace.TransferFiles') }}</span>
          </el-button>
        </div>
      </template>
    </PageHeading>

    <div v-if="state === 'loading'" v-loading="true" class="ops-workspace-shell__body" />
    <div v-else-if="state !== 'ready'" class="ops-workspace-shell__body ops-workspace-unavailable">
      <el-empty
        :description="state === 'error' ? $t('LoadFailed') : $t('OpsWorkspace.UnavailableHelp')"
      >
        <template #image>
          <svg-icon icon-class="nav-user-group" class="ops-workspace-unavailable__icon" />
        </template>
        <el-button v-if="state === 'error'" @click="lookupWorkspace">{{ $t('Retry') }}</el-button>
        <el-button type="primary" @click="$router.push(homePath)">
          {{ $t('OpsWorkspace.BackToJobCenter') }}
        </el-button>
      </el-empty>
    </div>
    <template v-else>
      <nav class="ops-workspace-tabs" :aria-label="currentName">
        <router-link
          v-for="tab in tabs"
          :key="tab.key"
          :to="tab.to"
          class="ops-workspace-tabs__item"
          :class="{ 'is-active': tab.key === activeTab }"
          :aria-current="tab.key === activeTab ? 'page' : undefined"
        >
          {{ tab.title }}
        </router-link>
      </nav>
      <div class="ops-workspace-shell__body">
        <!-- Keyed by workspace: entering another one remounts the pages and drops their cache. -->
        <CachedRouterView v-if="!misplaced" :key="ref" />
      </div>
    </template>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import CachedRouterView from '@/layout/components/CachedRouterView.vue'
import PageHeading from '@/layout/components/Page/PageHeading.vue'
import { PAGE_HEADING_HIDDEN } from '@/layout/components/Page/headingVisibility'
import { isTeamWorkspace, JOB_CENTER_PATH, workspaceRef } from '@/utils/jms/opsWorkspace'

const HOME = '__home__'

// The tabs of a workspace and the page each opens.
const TABS = [
  { key: 'overview', route: 'OpsWorkspaceOverview' },
  { key: 'job', route: 'JobManagement' },
  { key: 'templates', route: 'Template' },
  { key: 'executions', route: 'Execution' },
  { key: 'pool', route: 'OpsWorkspacePool', teamOnly: true },
  { key: 'members', route: 'OpsWorkspaceMembers', teamOnly: true },
  { key: 'settings', route: 'OpsWorkspaceSettings' }
]

/**
 * A workspace of the job center (`/workbench/ops/w/:workspaceId/`). The route names the
 * workspace, and requests made on its pages carry it in `X-JMS-WORKSPACE`. Shows the
 * breadcrumb with a workspace menu, the quick actions and the tabs above its pages.
 */
export default {
  name: 'OpsWorkspaceShell',
  routeViewShell: true,
  components: { CachedRouterView, PageHeading },
  provide() {
    // The workspace header replaces the heading of the page a tab opens.
    return { [PAGE_HEADING_HIDDEN]: (route) => Boolean(route?.meta?.opsTabRoot) }
  },
  data() {
    return { HOME, homePath: JOB_CENTER_PATH }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['workspaces', 'loaded', 'current', 'perms', 'lookup']),
    ref() {
      return this.$route.params.workspaceId
    },
    workspace() {
      return this.loaded ? this.current : null
    },
    // `ready`, `loading`, `missing` (unknown, or the user may not open it) or `error`.
    state() {
      if (!this.loaded) return 'loading'
      if (this.workspace) return 'ready'
      if (this.lookup?.ref !== this.ref || this.lookup.status === 'loading') return 'loading'
      return this.lookup.status
    },
    needsLookup() {
      return this.loaded && !this.workspace && this.lookup?.ref !== this.ref
    },
    // A workspace opened by id without being joined is listed only while it is open.
    menuWorkspaces() {
      const listed = this.workspaces.some((item) => item.id === this.workspace?.id)
      return this.workspace && !listed ? [...this.workspaces, this.workspace] : this.workspaces
    },
    isTeam() {
      return isTeamWorkspace(this.workspace)
    },
    // The asset pool and members only exist in team workspaces.
    misplaced() {
      return Boolean(this.workspace && !this.isTeam && this.$route.meta?.opsTeamOnly)
    },
    isTabRoot() {
      return Boolean(this.$route.meta?.opsTabRoot)
    },
    activeTab() {
      return this.$route.meta?.opsTab || ''
    },
    currentName() {
      if (this.state === 'ready') return this.workspaceName(this.workspace)
      return this.state === 'loading' ? '' : this.$t('OpsWorkspace.Unavailable')
    },
    tabs() {
      const titles = {
        overview: this.$t('Overview'),
        job: this.$t('OpsWorkspace.Jobs'),
        templates: this.$t('Templates'),
        executions: this.$t('ExecutionRecord'),
        pool: this.$t('OpsWorkspace.AssetPool'),
        members: this.$t('Members'),
        settings: this.$t('OpsWorkspace.SettingsTab')
      }
      return TABS.filter((tab) => this.tabAvailable(tab, this.workspace)).map((tab) => ({
        key: tab.key,
        title: titles[tab.key],
        to: { name: tab.route, params: { workspaceId: this.ref } }
      }))
    }
  },
  watch: {
    ref: {
      immediate: true,
      handler(ref) {
        // Left alone when the route leaves the workspace, so the market can offer it.
        if (ref) this.$store.dispatch('opsWorkspace/setLastRef', ref)
      }
    },
    workspace: { immediate: true, handler: 'leaveTeamOnlyPage' },
    // Workspaces the user did not join (organization administrators) are fetched by id.
    needsLookup: {
      immediate: true,
      handler(needed) {
        if (needed) this.lookupWorkspace()
      }
    },
    '$route.name': 'leaveTeamOnlyPage'
  },
  created() {
    this.$store.dispatch('opsWorkspace/load')
  },
  methods: {
    isTeamWorkspace,
    workspaceName(workspace) {
      return isTeamWorkspace(workspace) ? workspace.name : this.$t('OpsWorkspace.Personal')
    },
    tabAvailable(tab, workspace) {
      if (tab.teamOnly && !isTeamWorkspace(workspace)) return false
      return this.$router.hasRoute(tab.route)
    },
    lookupWorkspace() {
      return this.$store.dispatch('opsWorkspace/lookup', { ref: this.ref })
    },
    canOpen(name) {
      return this.perms.quickRun && this.$router.hasRoute(name)
    },
    open(name) {
      this.$router.push({ name, params: { workspaceId: this.ref } })
    },
    leaveTeamOnlyPage() {
      if (this.misplaced) {
        this.$router.replace({ name: 'OpsWorkspaceOverview', params: { workspaceId: this.ref } })
      }
    },
    onJump(command) {
      if (command === HOME) {
        this.$router.push(JOB_CENTER_PATH)
        return
      }
      if (command.id === this.workspace?.id) return
      // Open the same tab in the other workspace; records of a detail page stay behind.
      const tab = TABS.find((item) => item.key === this.activeTab)
      const name = tab && this.tabAvailable(tab, command) ? tab.route : 'OpsWorkspaceOverview'
      this.$router.push({ name, params: { workspaceId: workspaceRef(command) } })
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  width: 100%;
}

.ops-workspace-crumb {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 16px;
  font-weight: 500;
}

.ops-workspace-crumb__home {
  flex: none;
  color: var(--el-text-color-secondary);

  &:hover {
    color: var(--el-color-primary);
  }
}

.ops-workspace-crumb__sep {
  flex: none;
  color: var(--el-text-color-placeholder);
}

.ops-workspace-crumb__current {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 360px;
  height: 30px;
  padding: 0 8px;
  color: var(--color-text-primary);
  font: inherit;
  background: transparent;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background-color: var(--el-fill-color-light);
  }
}

.ops-workspace-crumb__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ops-workspace-crumb__arrow {
  flex: none;
  font-size: 12px;
}

.ops-workspace-crumb__role {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
}

.ops-workspace-shell__actions {
  display: flex;
  align-items: center;
  gap: 8px;

  .el-button + .el-button {
    margin-left: 0;
  }

  .el-button :deep(> span) {
    gap: 6px;
  }
}

.ops-workspace-tabs {
  display: flex;
  flex: none;
  gap: 4px;
  padding: 0 var(--page-inline-padding, 20px);
  overflow-x: auto;
  background-color: var(--page-background-color, #fff);
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
  scrollbar-width: none;
}

.ops-workspace-tabs__item {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 38px;
  padding: 0 10px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  border-bottom: 2px solid transparent;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    color: var(--el-color-primary);
    font-weight: 500;
    border-bottom-color: var(--el-color-primary);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }
}

.ops-workspace-shell__body {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;

  > :deep(*) {
    height: 100%;
    min-height: 0;
    min-width: 0;
  }
}

.ops-workspace-unavailable {
  display: flex;
  align-items: center;
  justify-content: center;
}

.ops-workspace-unavailable__icon {
  font-size: 64px;
  color: var(--el-text-color-placeholder);
}
</style>

<style lang="scss">
.ops-workspace-crumb__menu {
  .el-dropdown-menu__item {
    gap: 6px;
    min-width: 220px;
    border-radius: var(--list-corner-radius, 4px);

    &.is-current {
      color: var(--el-color-primary);
      font-weight: 500;
    }
  }

  .ops-workspace-crumb__item-name {
    flex: 1;
    max-width: 280px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ops-workspace-crumb__role {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }
}
</style>
