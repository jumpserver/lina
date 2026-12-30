<template>
  <div>
    <ExecutionDetailDialog
      v-if="showExecutionDetailDialog"
      v-model:visible="showExecutionDetailDialog"
      :item="item"
    />
    <GenericListPage
      :key="phase"
      ref="GenericListPage"
      activation-refresh="always"
      reload-order-query=""
      :hide-heading="!joined"
      :header-actions="headerActions"
      :table-config="filteredTable"
      @loaded="onRunsLoaded"
    >
      <template #tableBefore>
        <WorkspaceSectionSelect
          class="execution-filters"
          :label="$t('Status')"
          :active="phase"
          :options="phases"
        />
      </template>
    </GenericListPage>
  </div>
</template>

<script lang="jsx">
import WorkspaceSectionSelect from '../Workspace/WorkspaceSectionSelect.vue'
import { executionQueue, stopExecution } from './queue'
import { useRunRefresh } from '@/views/ops/Job/useRunRefresh'
import { executionStatusColumn, executionTimeColumns } from '@/views/ops/Execution/columns'
import { rowLocation, workspaceColumn } from '@/utils/jms/opsWorkspace'
import { GenericListPage } from '@/layout/components'
import { openTaskPage } from '@/utils/jms/index'
import ExecutionDetailDialog from '@/views/ops/Execution/ExecutionDetail'
import detailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import { isDryRun } from '@/utils/jms/runOptions'
import ExecutionRevisions from '@/views/ops/Revision/ExecutionRevisions.vue'
export default {
  setup: useRunRefresh,
  components: {
    WorkspaceSectionSelect,
    GenericListPage,
    ExecutionDetailDialog
  },
  computed: {
    phases() {
      const queue = executionQueue.value
      const count = (phase) => (queue ? ' (' + queue[phase].count + ')' : '')
      return [
        { value: 'all', label: this.$t('All') },
        { value: 'queue', label: this.$t('OpsJobConsole.ExecutionQueue') },
        { value: 'queued', label: this.$t('Queued') + count('queued') },
        { value: 'running', label: this.$t('Running') + count('running') },
        { value: 'success', label: this.$t('Success') },
        { value: 'partial', label: this.$t('Partial') },
        { value: 'failed', label: this.$t('Failed') },
        { value: 'cancelled', label: this.$t('Cancelled') }
      ]
    },
    phase() {
      return this.phases.find((item) => item.value === this.$route.query.tab)?.value || 'all'
    },
    filteredTable() {
      const table = this.tableConfig
      if (this.phase === 'all') return table
      const separator = this.joined ? '&' : '?'
      // Both phases use status=running. date_start distinguishes waiting from started jobs.
      if (this.phase === 'queue') return { ...table, url: table.url + separator + 'status=running' }
      const order = this.phase === 'queued' ? '&order=date_created' : ''
      return { ...table, url: table.url + separator + 'phase=' + this.phase + order }
    },
    activeRuns() {
      const data = executionQueue.value
      return (
        data &&
        ['queued', 'running']
          .map((key) => [data[key].count, ...data[key].items.map((row) => row.id)].join(','))
          .join('/')
      )
    }
  },
  watch: {
    activeRuns(value) {
      if (value && this.$route.name === (this.joined ? 'AllExecutions' : 'Execution')) {
        this.onRunSubmitted()
      }
    }
  },
  data() {
    const joined = Boolean(this.$route.meta.joined)
    const openExecution = (row) =>
      this.$router.push(
        joined
          ? rowLocation(this, row, 'ExecutionDetail')
          : { name: 'ExecutionDetail', params: { id: row.id } }
      )
    return {
      joined,
      item: {},
      uploadDialogVisible: false,
      showExecutionDetailDialog: false,
      tableConfig: {
        url: '/api/v1/ops/job-executions/' + (joined ? '?workspace_scope=joined' : ''),
        columnsExclude: [
          ...(joined ? [] : ['workspace_id']),
          'summary',
          'parameters',
          'timedelta',
          'is_finished',
          'can_stop',
          'script_revision',
          'project_revision',
          'is_draft_run'
        ],
        columnsShow: {
          min: ['material', ...(joined ? ['workspace_id'] : []), 'actions'],
          default: [
            'material',
            ...(joined ? ['workspace_id'] : []),
            'is_success',
            'job_type',
            'trigger',
            'creator_display',
            'queue_time',
            'time_cost',
            'date_created',
            'actions'
          ]
        },
        columnsMeta: {
          workspace_id: workspaceColumn(this),
          material: {
            width: '144px',
            fitWidth: true,
            shrinkToFit: true,
            showOverflowTooltip: true,
            // Dry runs and reruns are marked next to what ran.
            formatter: (row) => (
              <span class="execution-material">
                {isDryRun(row) ? (
                  <el-tag type="warning" size="small" disable-transitions>
                    {this.$t('OpsRunOptions.DryRun')}
                  </el-tag>
                ) : null}
                {row.retry_of ? (
                  <el-tag type="info" size="small" disable-transitions>
                    {row.retry_scope?.label || this.$t('OpsExecutionHosts.Rerun')}
                  </el-tag>
                ) : null}
                <el-link type="primary" underline="never" onClick={() => openExecution(row)}>
                  {row.material || row.id}
                </el-link>
              </span>
            )
          },
          id: {
            width: '164px',
            formatter: detailFormatter,
            formatterArgs: {
              drawer: !joined,
              ...(joined && {
                onClick: ({ row }) => openExecution(row)
              }),
              route: 'ExecutionDetail'
            }
          },
          job_type: { width: '96px' },
          // Revisions the run used; draft runs are tagged.
          template_revision: {
            label: this.$t('OpsRevision.UsedVersions'),
            minWidth: '150px',
            formatter: (row) => <ExecutionRevisions execution={row} />
          },
          trigger: {
            width: '96px',
            formatter: (row) => <span>{row.trigger?.label || '-'}</span>
          },
          creator_display: {
            label: this.$t('OpsWorkspace.RunBy'),
            width: '160px',
            showOverflowTooltip: true,
            // System runs (scheduled jobs running as System) have no creator.
            formatter: (row) => <span>{row.creator_display || '-'}</span>
          },
          date_created: { width: '184px' },
          ...executionTimeColumns(this.$t),
          job: {
            formatter: (row) => <span>{row.job?.name || '-'}</span>
          },
          is_success: executionStatusColumn(this.$t),
          actions: {
            width: '140px',
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  title: this.$t('Output'),
                  name: 'logging',
                  type: 'info',
                  can: true,
                  callback: ({ row }) => {
                    openTaskPage(row.task_id)
                  }
                },
                {
                  title: ({ row }) =>
                    row.date_start ? this.$t('StopJob') : this.$t('TaskMonitorRevoke'),
                  name: 'stop',
                  type: 'danger',
                  has: ({ row }) => row.can_stop,
                  can: true,
                  callback: ({ row }) => stopExecution(this, row, !row.date_start)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasLeftActions: false,
        hasExport: false,
        hasImport: false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.execution-filters {
  margin-bottom: 12px;
}
:deep(.execution-material) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
