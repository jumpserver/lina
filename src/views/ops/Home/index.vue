<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <template #badge="{ tab }">
      <span v-if="tab === HOME_TABS.approvals && approvalCount > 0" class="ops-home__count">
        {{ approvalCount }}
      </span>
    </template>
    <WorkspaceCards v-if="activeMenu === HOME_TABS.workspaces" />
    <OpsLibrary v-else-if="activeMenu === HOME_TABS.library" />
    <OpsApprovals v-else-if="activeMenu === HOME_TABS.approvals" />
  </TabPage>
</template>

<script>
import { TabPage } from '@/layout/components'
import { APPROVE_PERM, HOME_TABS, shouldShowApprovals } from '@/utils/jms/opsWorkspace'
import OpsApprovals from '@/views/ops/Approvals/index.vue'
import OpsLibrary from '@/views/ops/Library/index.vue'
import WorkspaceCards from './WorkspaceCards.vue'

/**
 * The job center home: the user's workspaces in the organization, the template market
 * and, for approvers, the asset requests to approve. Selected by `?tab=`.
 */
export default {
  name: 'JobCenterHome',
  components: { OpsApprovals, OpsLibrary, TabPage, WorkspaceCards },
  data() {
    return {
      HOME_TABS,
      activeMenu: HOME_TABS.workspaces,
      submenu: [
        { title: this.$t('OpsWorkspace.MyWorkspaces'), name: HOME_TABS.workspaces },
        {
          title: this.$t('OpsLibrary.Title'),
          name: HOME_TABS.library,
          hidden: () => !this.$hasPerm('ops.view_adhoc|ops.view_playbook')
        },
        {
          title: this.$t('OpsWorkspace.AssetApprovals'),
          name: HOME_TABS.approvals,
          // Approvers without the RBAC permission see it while they have requests to process.
          hidden: () =>
            !shouldShowApprovals({
              hasPerm: this.$hasPerm(APPROVE_PERM),
              count: this.approvalCount
            })
        }
      ]
    }
  },
  computed: {
    approvalCount() {
      return this.$store.getters['opsWorkspace/approvalCount']
    }
  },
  created() {
    this.refresh()
  },
  activated() {
    // Workspaces and requests may have changed while the user was elsewhere.
    if (this.wasDeactivated) this.refresh(true)
  },
  deactivated() {
    this.wasDeactivated = true
  },
  methods: {
    refresh(force = false) {
      this.$store.dispatch('opsWorkspace/load', { force })
      this.$store.dispatch('opsWorkspace/loadApprovalCount', { force })
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-home__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  margin-inline-start: 6px;
  padding: 0 5px;
  color: #fff;
  font-size: 11px;
  line-height: 1;
  background-color: var(--el-color-danger);
  border-radius: 9px;
}
</style>
