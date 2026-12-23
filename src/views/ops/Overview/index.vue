<template>
  <Page>
    <TwoCol>
      <HomeCard
        v-if="canViewExecutions"
        :title="$t('OpsWorkspace.RecentExecutions')"
        :table-config="executionsTable"
      >
        <template #header-action>
          <el-button link @click="$router.push({ name: 'Execution' })">
            {{ $t('OpsWorkspace.ViewAll') }}
          </el-button>
        </template>
      </HomeCard>
      <HomeCard
        v-if="canViewJobs"
        :title="$t('OpsWorkspace.ScheduledJobs')"
        :table-config="scheduledJobsTable"
      >
        <template #header-action>
          <el-button link @click="$router.push({ name: 'JobManagement' })">
            {{ $t('OpsWorkspace.ViewAll') }}
          </el-button>
        </template>
      </HomeCard>
      <template #right>
        <DetailCard
          v-if="current"
          :key="current.id || 'personal'"
          :title="$t('OpsWorkspace.CurrentWorkspace')"
          :items="detailItems"
        />
        <QuickActions :title="$t('OpsWorkspace.QuickLinks')" :actions="quickActions" />
      </template>
    </TwoCol>
  </Page>
</template>

<script lang="jsx">
import { mapGetters } from 'vuex'
import { QuickActions } from '@/components'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import detailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import { Page } from '@/layout/components'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { isTeamWorkspace } from '@/utils/jms/opsWorkspace'
import HomeCard from '@/views/workbench/overview/components/HomeCard.vue'
import { formatApprovers, formatOwners } from '@/views/ops/WorkspaceAdmin/utils'

const RECENT_EXECUTIONS = 8
const SCHEDULED_JOBS = 8

const statusIcon = (row) => {
  if (!row.is_finished) return <i class="fa fa-spinner fa-spin" />
  if (row.is_success) return <i class="fa fa-check text-primary" />
  return <i class="fa fa-times text-danger" />
}

// The job console home: the latest executions and scheduled jobs of the current workspace,
// what the workspace is, and shortcuts to start work.
export default {
  name: 'JobConsoleOverview',
  components: { DetailCard, HomeCard, Page, QuickActions, TwoCol },
  data() {
    return {
      executionsTable: {
        url: `/api/v1/ops/job-executions/?limit=${RECENT_EXECUTIONS}&order=-date_created`,
        columns: ['material', 'job_type', 'creator_display', 'is_success', 'date_created'],
        columnsMeta: {
          material: {
            label: this.$t('OpsWorkspace.Execution'),
            minWidth: '180px',
            showOverflowTooltip: true,
            formatter: detailFormatter,
            formatterArgs: {
              route: 'ExecutionDetail',
              getTitle: ({ row }) => row.job?.name || row.material || row.id
            }
          },
          job_type: { width: '100px' },
          creator_display: {
            label: this.$t('OpsWorkspace.RunBy'),
            width: '140px',
            showOverflowTooltip: true,
            formatter: (row) => <span>{row.creator_display || '-'}</span>
          },
          is_success: {
            label: this.$t('Result'),
            width: '80px',
            align: 'center',
            formatter: statusIcon
          },
          date_created: { width: '170px' },
          actions: { has: false }
        },
        hasSelection: false
      },
      scheduledJobsTable: {
        url: `/api/v1/ops/job-templates/?is_periodic=true&limit=${SCHEDULED_JOBS}`,
        columns: ['name', 'periodic_display', 'date_last_run'],
        columnsMeta: {
          name: {
            minWidth: '180px',
            formatter: detailFormatter,
            formatterArgs: { route: 'JobDetail' }
          },
          periodic_display: {
            label: this.$t('OpsWorkspace.Schedule'),
            minWidth: '180px',
            // Paused schedules need attention: show why instead of the period.
            formatter: (row) =>
              row.schedule_paused_reason ? (
                <span class="text-warning" title={row.schedule_paused_reason}>
                  <i class="fa fa-pause-circle" />{' '}
                  {this.$t('OpsWorkspace.SchedulePaused')}
                  :{' '}
                  {row.schedule_paused_reason}
                </span>
              ) : (
                <span>{row.periodic_display || '-'}</span>
              )
          },
          date_last_run: { width: '170px' },
          actions: { has: false }
        },
        hasSelection: false
      }
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms']),
    canViewJobs() {
      return this.$hasPerm('ops.view_jobtemplate')
    },
    canViewExecutions() {
      return this.$hasPerm('ops.view_jobexecution')
    },
    detailItems() {
      const workspace = this.current
      if (!isTeamWorkspace(workspace)) {
        const user = this.$store.getters.currentUser || {}
        return [
          { key: this.$t('Name'), value: this.$t('OpsWorkspace.Personal') },
          { key: this.$t('OpsWorkspace.Owners'), value: user.name || user.username || '-' },
          { key: this.$t('Description'), value: this.$t('OpsWorkspace.PersonalHelp') }
        ]
      }
      return [
        { key: this.$t('Name'), value: workspace.name },
        { key: this.$t('Organization'), value: workspace.org_name || '-' },
        { key: this.$t('OpsWorkspace.MyRole'), value: workspace.my_role?.label || '-' },
        { key: this.$t('OpsWorkspace.Owners'), value: formatOwners(workspace) },
        { key: this.$t('Members'), value: String(workspace.members_amount ?? 0) },
        { key: this.$t('OpsWorkspace.AssetApprovers'), value: formatApprovers(this, workspace) },
        { key: this.$t('Description'), value: workspace.comment || '-' }
      ]
    },
    quickActions() {
      const open = (name) => () => this.$router.push({ name })
      const can = (name) => this.$router.hasRoute(name)
      return [
        {
          title: this.$t('JobTemplateCreate'),
          has: this.perms.edit && can('JobCreate'),
          attrs: { type: 'primary', label: this.$t('Create') },
          callbacks: { click: open('JobCreate') }
        },
        {
          title: this.$t('QuickJob'),
          has: this.perms.quickRun && can('QuickAdhoc'),
          attrs: { type: 'primary', label: this.$t('Execute') },
          callbacks: { click: open('QuickAdhoc') }
        },
        {
          title: this.$t('FileTransfer'),
          has: this.perms.quickRun && can('OpsFileTransfer'),
          attrs: { type: 'primary', label: this.$t('Open') },
          callbacks: { click: open('OpsFileTransfer') }
        },
        {
          title: this.$t('OpsWorkspace.AssetPool'),
          has: this.perms.isTeam && can('OpsWorkspacePool'),
          attrs: { type: 'primary', label: this.$t('View') },
          callbacks: { click: open('OpsWorkspacePool') }
        },
        {
          title: this.$t('OpsLibrary.Title'),
          has: can('OpsLibrary'),
          attrs: { type: 'primary', label: this.$t('View') },
          callbacks: { click: open('OpsLibrary') }
        }
      ]
    }
  }
}
</script>
