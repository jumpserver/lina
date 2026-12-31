<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <TeamWorkspaceList v-if="activeMenu === 'team'" key="team" />
    <div v-else key="mine">
      <GenericListTable :header-actions="headerActions" :table-config="tableConfig" />
    </div>
    <WorkspaceFormDialog
      v-if="showCreateDialog"
      v-model:visible="showCreateDialog"
      @saved="onCreated"
    />
  </TabPage>
</template>

<script lang="jsx">
import { defineAsyncComponent } from 'vue'
import { TabPage } from '@/layout/components'
import GenericListTable from '@/layout/components/GenericListTable'
import { MY_WORKSPACES_URL } from '@/store/modules/opsWorkspace'
import { isTeamWorkspace, JOB_CONSOLE_HOME, workspaceRef } from '@/utils/jms/opsWorkspace'
import { formatOwners } from '@/views/ops/WorkspaceAdmin/utils'
import WorkspaceFormDialog from './components/WorkspaceFormDialog.vue'

/**
 * The user's personal workspace and the team workspaces they belong to in the organization
 * (opened from the workspace switcher). Organization administrators also manage every team
 * workspace of the organization in the `team` tab, formerly in the console.
 */
export default {
  name: 'OpsWorkspaceList',
  components: {
    GenericListTable,
    TabPage,
    TeamWorkspaceList: defineAsyncComponent(
      () => import('@/views/ops/WorkspaceAdmin/WorkspaceList.vue')
    ),
    WorkspaceFormDialog
  },
  data() {
    const vm = this
    const isRoot = this.$store.getters.currentOrgIsRoot
    return {
      activeMenu: 'mine',
      submenu: [
        {
          title: this.$t('OpsWorkspace.MyWorkspaces'),
          name: 'mine',
          helpTip: this.$t('OpsWorkspace.AllWorkspacesHelp')
        },
        {
          title: this.$t('OpsWorkspace.TeamWorkspaces'),
          name: 'team',
          helpTip: this.$t('OpsWorkspace.AdminHelp'),
          hidden: () => !this.$hasPerm('workspaces.view_workspace')
        }
      ],
      showCreateDialog: false,
      tableConfig: {
        url: MY_WORKSPACES_URL,
        permissions: { app: 'workspaces', resource: 'workspace' },
        columns: [
          'name',
          'type',
          'org_name',
          'my_role',
          'owners',
          'members_amount',
          'comment',
          'date_created',
          'actions'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'type',
            ...(isRoot ? ['org_name'] : []),
            'my_role',
            'owners',
            'members_amount',
            'comment',
            'actions'
          ]
        },
        columnsMeta: {
          name: {
            formatter: (row) => (
              <el-link type="primary" underline="never" onClick={() => vm.enter(row)}>
                {vm.workspaceName(row)}
              </el-link>
            )
          },
          type: { width: '120px' },
          my_role: {
            label: this.$t('OpsWorkspace.MyRole'),
            width: '120px',
            formatter: (row) => <span>{row.my_role?.label || '-'}</span>
          },
          owners: {
            label: this.$t('OpsWorkspace.Owners'),
            minWidth: '160px',
            formatter: (row) => {
              const owners = isTeamWorkspace(row) ? formatOwners(row) : vm.currentUserName
              return <span title={owners}>{owners || '-'}</span>
            }
          },
          members_amount: {
            width: '100px',
            formatter: (row) => <span>{isTeamWorkspace(row) ? row.members_amount : '-'}</span>
          },
          comment: {
            minWidth: '200px',
            showOverflowTooltip: true,
            formatter: (row) => (
              <span>
                {isTeamWorkspace(row) ? row.comment || '-' : vm.$t('OpsWorkspace.PersonalHelp')}
              </span>
            )
          },
          actions: {
            formatterArgs: {
              hasClone: false,
              hasUpdate: false,
              hasDelete: false,
              extraActions: [
                {
                  name: 'enter',
                  title: this.$t('OpsWorkspace.Enter'),
                  type: 'primary',
                  can: ({ row }) => workspaceRef(row) !== vm.currentRef,
                  callback: ({ row }) => vm.enter(row)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasCreate: this.$hasPerm('workspaces.add_workspace') && !isRoot,
        createTitle: this.$t('OpsWorkspace.CreateTeam'),
        onCreate: () => {
          vm.showCreateDialog = true
        },
        hasImport: false,
        hasExport: false,
        hasMoreActions: false,
        hasBulkDelete: false,
        hasRefresh: true
      }
    }
  },
  computed: {
    currentRef() {
      return this.$store.getters['opsWorkspace/currentRef']
    },
    currentUserName() {
      const user = this.$store.getters.currentUser || {}
      return user.name || user.username || ''
    }
  },
  methods: {
    workspaceName(workspace) {
      return isTeamWorkspace(workspace) ? workspace.name : this.$t('OpsWorkspace.Personal')
    },
    enter(workspace) {
      const ref = workspaceRef(workspace)
      if (ref === this.currentRef) {
        this.$router.push(JOB_CONSOLE_HOME)
        return
      }
      this.$store.dispatch('opsWorkspace/switchTo', { ref, path: JOB_CONSOLE_HOME })
    },
    onCreated(workspace) {
      // New workspaces are team workspaces: open the job list of the new one.
      this.$store.dispatch('opsWorkspace/switchTo', { ref: workspace.id, path: JOB_CONSOLE_HOME })
    }
  }
}
</script>
