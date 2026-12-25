<template>
  <nav class="jobs-nav" :class="{ compact: isCollapse }" :aria-label="$t('JobConsole')">
    <template v-for="(group, index) in groups" :key="index">
      <section v-if="group.length">
        <router-link
          v-for="link in group"
          :key="link.name"
          class="nav-row"
          :to="{ name: link.name }"
          :aria-label="link.meta.title"
          :title="isCollapse ? link.meta.title : undefined"
          :aria-current="$route.name === link.name ? 'page' : undefined"
        >
          <svg-icon :icon-class="link.meta.icon" />
          <span v-if="!isCollapse">{{ link.meta.title }}</span>
        </router-link>
      </section>
      <section v-if="index === 0">
        <div class="group-title">
          <router-link :to="{ name: 'OpsWorkspaceList' }" :title="$t('OpsWorkspace.AllWorkspaces')">
            <svg-icon v-if="isCollapse" icon-class="nav-grid" />
            <span v-else>{{ $t('Workspace') }}</span>
          </router-link>
          <button
            v-if="canCreate && !isCollapse"
            type="button"
            :title="$t('OpsWorkspace.CreateTeam')"
            @click="creating = true"
          >
            <el-icon><Plus /></el-icon>
          </button>
        </div>
        <div
          v-for="item in spaces"
          :key="item.ref"
          class="space"
          :class="{ selected: inWorkspace && currentRef === item.ref }"
        >
          <router-link
            class="nav-row"
            :to="location(item.ref, home)"
            :title="item.label"
            :aria-label="item.label"
            :aria-current="inWorkspace && currentRef === item.ref ? 'page' : undefined"
          >
            <svg-icon :icon-class="item.icon" />
            <span v-if="!isCollapse">{{ item.label }}</span>
          </router-link>
          <router-link
            v-if="!isCollapse"
            class="settings"
            :to="location(item.ref, 'OpsWorkspaceSettings')"
            :title="$t('OpsWorkspace.Settings')"
            :aria-label="item.label + ' · ' + $t('OpsWorkspace.Settings')"
          >
            <svg-icon icon-class="nav-setting" />
          </router-link>
        </div>
      </section>
    </template>
    <WorkspaceFormDialog v-if="creating" v-model:visible="creating" @saved="onCreated" />
  </nav>
</template>

<script>
import { mapGetters } from 'vuex'
import { isTeamWorkspace, workspaceRef } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'

export default {
  name: 'WorkspaceSidebar',
  components: { WorkspaceFormDialog },
  props: { isCollapse: Boolean },
  data() {
    return { creating: false }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['workspaces', 'current', 'currentRef']),
    groups() {
      return [
        ['AllJobs', 'FavoriteJobs', 'RecentJobs'],
        ['AllExecutions', 'ScheduledJobs', 'OpsLibrary']
      ].map((names) =>
        names
          .filter((name) => this.$router.hasRoute(name))
          .map((name) => this.$router.resolve({ name }))
      )
    },
    home() {
      return [
        'JobManagement',
        'Execution',
        'ScriptList',
        'InventoryList',
        'OpsWorkspaceSettings'
      ].find((name) => this.$router.hasRoute(name))
    },
    inWorkspace() {
      return Boolean(this.$route.meta.sectionNav)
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
          label: team ? space.name + org : this.$t('OpsWorkspace.Personal'),
          icon: team ? 'nav-user-group' : 'nav-user'
        }
      })
    },
    canCreate() {
      return this.$hasPerm('workspaces.add_workspace') && !this.$store.getters.currentOrgIsRoot
    }
  },
  created() {
    this.$store.dispatch('opsWorkspace/load')
    this.$store.dispatch('opsWorkspace/loadApprovalCount')
  },
  methods: {
    location(workspace, name) {
      return { name, query: { workspace, oid: this.$route.query.oid } }
    },
    async onCreated(space) {
      this.creating = false
      await this.$store.dispatch('opsWorkspace/load', { force: true })
      this.$router.push(this.location(space.id, this.home))
    }
  }
}
</script>

<style lang="scss" scoped>
.jobs-nav {
  color: var(--menu-text);
  font-size: 14px;
  padding: 6px 8px;
  section + section {
    border-top: 1px solid var(--menu-border, var(--panel-border-color));
    margin-top: 10px;
    padding-top: 10px;
  }
  a,
  button {
    color: inherit;
  }
  .nav-row,
  .group-title,
  .space {
    display: flex;
    align-items: center;
    min-width: 0;
  }
  .nav-row {
    gap: 10px;
    height: 36px;
    padding: 0 12px;
    flex: 1;
  }
  .svg-icon {
    font-size: 17px;
    flex: none;
  }
  span {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .space,
  section > .nav-row {
    border-radius: var(--list-corner-radius, 4px);
    margin-bottom: 2px;
    &:hover {
      background: var(--sidebar-hover-bg);
    }
    &.selected,
    &[aria-current='page'] {
      color: var(--menu-active-text, var(--menu-text-active));
      background: var(--menu-active-bg, var(--menu-hover));
      font-weight: 500;
    }
  }
  .group-title {
    justify-content: space-between;
    padding: 0 6px 0 12px;
    font-size: 12px;
    height: 30px;
    opacity: 0.8;
  }
  .settings,
  button {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    flex: none;
    border: none;
    background: transparent;
    cursor: pointer;
    border-radius: 4px;
    &:hover {
      background: var(--sidebar-hover-bg);
    }
  }
  .settings {
    margin-right: 5px;
    opacity: 0.65;
    .svg-icon {
      font-size: 14px;
    }
  }
  @media (hover: hover) {
    .space:not(:hover, :focus-within, .selected) .settings {
      opacity: 0;
    }
  }
  &.compact {
    .nav-row,
    .group-title {
      justify-content: center;
      padding: 0;
    }
  }
}
</style>
