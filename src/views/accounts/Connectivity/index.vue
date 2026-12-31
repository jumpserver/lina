<template>
  <TabPage
    v-model:active-menu="activeMenu"
    :submenu="submenu"
    :clear-query-keys-on-tab-change="['automation_id', 'execution_id']"
  >
    <component
      :is="activeTab.component"
      v-if="activeTab"
      :key="`${activeTab.name}:${$route.query.automation_id || ''}:${$route.query.execution_id || ''}`"
      :automation-id="$route.query.automation_id || ''"
      :execution-id="$route.query.execution_id || ''"
    />
  </TabPage>
</template>

<script>
import { connectivityTabs } from '@/views/accounts/menuTabs'
import { TabPage } from '@/layout/components'
import TaskList from './TaskList.vue'
import ExecutionList from './ExecutionList.vue'
import RecordList from './RecordList.vue'

const legacyExecutionTabs = ['AccountConnectivityExecutions', 'AssetConnectivityExecutions']

export default {
  name: 'ConnectivityList',
  components: { TabPage, TaskList, ExecutionList, RecordList },
  data() {
    return {
      activeMenu: legacyExecutionTabs.includes(this.$route.query.tab)
        ? 'ConnectivityExecutions'
        : this.$route.query.tab || 'ConnectivityTasks'
    }
  },
  created() {
    if (legacyExecutionTabs.includes(this.$route.query.tab)) {
      this.$router.replace({
        path: this.$route.path,
        query: { ...this.$route.query, tab: 'ConnectivityExecutions' },
        hash: this.$route.hash
      })
    }
  },
  computed: {
    submenu() {
      return connectivityTabs(this)
    },
    activeTab() {
      return this.submenu.find((tab) => tab.name === this.activeMenu && !tab.hidden)
    }
  }
}
</script>
