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
import { taskStatusFormatterMeta } from '@/components/const'
import { formatDurationColumn } from '@/utils/common/duration'
import { GenericListPage } from '@/layout/components'
import { openTaskPage } from '@/utils/jms/index'
import ExecutionDetailDialog from '@/views/ops/Execution/ExecutionDetail'
import detailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
export default {
  components: {
    GenericListPage,
    ExecutionDetailDialog
  },
  data() {
    return {
      item: {},
      uploadDialogVisible: false,
      showExecutionDetailDialog: false,
      tableConfig: {
        url: '/api/v1/ops/job-executions/',
        columnsExclude: ['summary', 'parameters', 'timedelta'],
        columnsShow: {
          min: ['material', 'actions'],
          default: ['id', 'material', 'job_type', 'status', 'time_cost', 'date_created', 'actions']
        },
        columnsMeta: {
          status: { ...taskStatusFormatterMeta, label: this.$t('Status') },
          material: {
            width: '144px',
            fitWidth: true,
            shrinkToFit: true,
            showOverflowTooltip: true
          },
          id: {
            width: '164px',
            formatter: detailFormatter,
            formatterArgs: {
              drawer: true,
              route: 'ExecutionDetail'
            }
          },
          job_type: { width: '96px' },
          date_created: { width: '184px' },
          time_cost: {
            minWidth: '135px',
            formatter: formatDurationColumn
          },
          job: {
            formatter: (row) => <span>{row.job?.name || '-'}</span>
          },
          is_finished: { width: '100px' },
          is_success: {
            width: '100px',
            formatterArgs: { booleanMode: 'execution' }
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
