<template>
  <div>
    <GenericListTable :header-actions="headerActions" :table-config="tableConfig" />
  </div>
</template>

<script lang="jsx">
import { executionHistoryColumns } from '@/views/ops/Execution/columns'
import GenericListTable from '@/layout/components/GenericListTable'
import { ActionsFormatter, DetailFormatter } from '@/components/Table/TableFormatters'
import { openTaskPage } from '@/utils/jms/index'
import ExecutionRevisions from '@/views/ops/Revision/ExecutionRevisions.vue'
export default {
  components: {
    GenericListTable
  },
  props: {
    object: {
      type: Object,
      default: null
    },
    query: {
      type: Object,
      default: null
    }
  },
  data() {
    return {
      showLogViewer: false,
      showLogId: '',
      tableConfig: {
        url: `/api/v1/ops/job-executions/`,
        hasSelection: false,
        columns: [
          'material',
          'template_revision',
          'run_options',
          'is_success',
          'retry_scope',
          'trigger',
          'creator_display',
          'time_cost',
          'date_start',
          'actions'
        ],
        columnsMeta: {
          material: {
            width: '144px',
            fitWidth: true,
            shrinkToFit: true,
            formatter: DetailFormatter,
            formatterArgs: {
              can: this.$router.hasRoute('ExecutionDetail'),
              route: 'ExecutionDetail',
              getTitle: ({ row }) => row.material || row.id
            },
            showOverflowTooltip: true
          },
          template_revision: {
            label: this.$t('OpsRevision.UsedVersions'),
            minWidth: '126px',
            formatter: (row) => <ExecutionRevisions execution={row} />
          },
          date_start: { width: '172px' },
          ...executionHistoryColumns(this.$t),
          actions: {
            width: '72px',
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'showLog',
                  title: this.$t('Output'),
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
        hasRightActions: false,
        hasLeftActions: false
      }
    }
  },
  mounted() {
    if (this.object) {
      this.tableConfig.url += `?job_id=${this.object.id}`
    }
    if (this.query) {
      this.tableConfig.url += `?type=${this.query.type}`
    }
  }
}
</script>

<style></style>
