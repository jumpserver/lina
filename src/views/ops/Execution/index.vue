<template>
  <div>
    <ExecutionDetailDialog
      v-if="showExecutionDetailDialog"
      v-model:visible="showExecutionDetailDialog"
      :item="item"
    />
    <GenericListPage
      ref="GenericListPage"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </div>
</template>

<script lang="jsx">
import { rowLocation, workspaceColumn } from '@/utils/jms/opsWorkspace'
import { GenericListPage } from '@/layout/components'
import { openTaskPage } from '@/utils/jms/index'
import ExecutionDetailDialog from '@/views/ops/Execution/ExecutionDetail'
import detailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import { isDryRun } from '@/utils/jms/runOptions'
import ExecutionRevisions from '@/views/ops/Revision/ExecutionRevisions.vue'
export default {
  components: {
    GenericListPage,
    ExecutionDetailDialog
  },
  data() {
    const joined = this.$route.meta.joined
    const openExecution = (row) =>
      this.$router.push(
        joined
          ? rowLocation(this, row, 'ExecutionDetail')
          : { name: 'ExecutionDetail', params: { id: row.id } }
      )
    return {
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
          'script_revision',
          'project_revision',
          'is_draft_run'
        ],
        columnsShow: {
          min: ['material', ...(joined ? ['workspace_id'] : []), 'actions'],
          default: [
            'id',
            'material',
            ...(joined ? ['workspace_id'] : []),
            'job_type',
            'template_revision',
            'trigger',
            'creator_display',
            'is_finished',
            'is_success',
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
          time_cost: {
            width: '96px',
            formatter: (row) => (row.time_cost == null ? '-' : row.time_cost.toFixed(2) + 's')
          },
          job: {
            formatter: (row) => <span>{row.job?.name || '-'}</span>
          },
          is_finished: {
            width: '100px',
            formatter: (row) => {
              if (row.is_finished) {
                return <i class="fa fa-check text-primary" />
              }
              return <i class="fa fa-times text-danger" />
            }
          },
          is_success: {
            width: '100px',
            formatter: (row) => {
              if (!row.is_finished) {
                return <i class="fa  fa fa-spinner fa-spin" />
              }
              if (row.is_success) {
                return <i class="fa fa-check text-primary" />
              }
              return <i class="fa fa-times text-danger" />
            }
          },
          actions: {
            width: '96px',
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
:deep(.execution-material) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
