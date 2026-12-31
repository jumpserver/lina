<template>
  <nav class="workspace-tabs" :aria-label="$t('Workspace')">
    <span class="tab-page-inline-title" :title="name">{{ name }}</span>
    <TabBar :items="tabs" :active="activeTab" :select-tab="openTab" inline />
    <el-button
      v-if="$route.name === 'QuickAdhoc' && activeTab === 'JobManagement'"
      :aria-label="$t('BackToList')"
      class="back-to-list"
      link
      @click="openTab('JobManagement')"
    >
      <template #icon><svg-icon icon-class="nav-back" /></template>
      <span class="back-label">{{ $t('BackToList') }}</span>
    </el-button>
  </nav>
</template>

<script>
import { mapGetters } from 'vuex'
import {
  workspaceBasePath,
  workspacePageLocation,
  workspaceResourceRoute
} from '@/utils/jms/opsWorkspace'
import TabBar from '@/layout/components/TabPage/TabBar.vue'

export default {
  name: 'WorkspaceTabs',
  components: { TabBar },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms']),
    name() {
      if (!this.current) return this.$t('OpsWorkspace.Unavailable')
      return this.perms.isTeam ? this.current.name : this.$t('OpsWorkspace.Personal')
    },
    tabs() {
      const resources = workspaceResourceRoute(this.$router)
      const quickOnly = !this.$router.hasRoute('JobManagement') && this.perms.quickRun
      return [
        [
          'JobManagement',
          this.$t('OpsJobConsole.Jobs'),
          'job-templates|schedules|quick-job',
          'nav-tasks'
        ],
        [
          resources,
          this.$t('Resource'),
          'scripts|projects|inventories|credentials|variable-sets',
          'nav-folder'
        ],
        ['Execution', this.$t('ExecutionRecords'), 'executions', 'nav-history'],
        // Quick execution can be the only job action a user can access.
        ...(quickOnly
          ? [['QuickAdhoc', this.$t('OpsJobConsole.QuickRun'), 'quick-job', 'nav-bolt']]
          : []),
        ['OpsWorkspaceSettings', this.$t('Setting'), 'settings', 'nav-setting']
      ]
        .filter(([name]) => name && this.$router.hasRoute(name))
        .map(([name, title, paths, icon]) => ({
          name,
          title,
          label: title,
          icon,
          paths: paths.split('|')
        }))
    },
    activeTab() {
      const section = workspaceBasePath(this.$route.path).split('/')[2]
      return this.tabs.find((tab) => tab.paths.includes(section))?.name || ''
    }
  },
  methods: {
    openTab(name) {
      return this.$router.push(workspacePageLocation(this, name))
    }
  }
}
</script>

<style scoped lang="scss">
.workspace-tabs {
  display: flex;
  flex: none;
  min-width: 0;
  height: var(--page-heading-height, 50px);
  padding-inline: var(--page-inline-padding, 20px);
  background-color: var(--page-background-color, #fff);
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
  color: var(--color-text-primary);
  font-size: 16px;

  .back-to-list {
    align-self: center;
    margin-inline-start: 12px;
  }

  @media (max-width: 560px) {
    .back-label {
      display: none;
    }
  }

  .tab-page-inline-title {
    display: block;
    flex: none;
    white-space: nowrap;
    font-weight: var(--page-heading-font-weight, 500);
    margin-inline-end: var(--page-inline-padding, 20px);
    align-self: center;
    max-width: min(220px, 33%);
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
