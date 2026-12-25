<template>
  <nav class="workspace-tabs" :aria-label="$t('Workspace')">
    <strong :title="name">{{ name }}</strong>
    <router-link
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      :aria-current="tab.active ? 'page' : undefined"
      >{{ tab.title }}</router-link
    >
  </nav>
</template>

<script>
import { mapGetters } from 'vuex'
export default {
  name: 'WorkspaceTabs',
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms']),
    name() {
      if (!this.current) return this.$t('OpsWorkspace.Unavailable')
      return this.perms.isTeam ? this.current.name : this.$t('OpsWorkspace.Personal')
    },
    tabs() {
      const resources = this.$router.hasRoute('ScriptList') ? 'ScriptList' : 'InventoryList'
      return [
        ['JobManagement', this.$t('OpsJobConsole.Jobs'), 'job-templates'],
        ['Execution', this.$t('ExecutionRecords'), 'executions'],
        ['WorkspaceSchedules', this.$t('OpsJobConsole.Schedules'), 'schedules'],
        [
          resources,
          this.$t('OpsJobConsole.Resources'),
          'scripts|projects|inventories|credentials|variable-sets'
        ],
        ...(this.perms.quickRun
          ? [['QuickAdhoc', this.$t('OpsJobConsole.QuickRun'), 'quick-job']]
          : []),
        ['OpsWorkspaceSettings', this.$t('OpsWorkspace.Settings'), 'settings']
      ]
        .filter(([name]) => this.$router.hasRoute(name))
        .map(([name, title, paths]) => ({
          name,
          title,
          active: paths.split('|').includes(this.$route.path.split('/')[2])
        }))
    }
  }
}
</script>

<style scoped lang="scss">
.workspace-tabs {
  display: flex;
  align-items: center;
  gap: 22px;
  flex: none;
  padding: 0 22px;
  height: 48px;
  overflow-x: auto;
  white-space: nowrap;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--panel-border-color);
  strong {
    max-width: 220px;
    flex: none;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--el-text-color-primary);
  }
  a {
    display: flex;
    align-items: center;
    height: 100%;
    border-bottom: 2px solid transparent;
    color: var(--el-text-color-regular);
    font-size: 14px;
  }
  a:hover,
  a[aria-current='page'] {
    color: var(--el-color-primary);
  }
  a[aria-current='page'] {
    border-bottom-color: currentColor;
    font-weight: 500;
  }
}
</style>
