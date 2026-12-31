<template>
  <div>
    <GenericListTable :header-actions="headerActions" :table-config="tableConfig" />
  </div>
</template>

<script lang="jsx">
import { taskStatusFormatterMeta } from '@/components/const'
import { formatDurationColumn } from '@/utils/common/duration'
import GenericListTable from '@/layout/components/GenericListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { openTaskPage } from '@/utils/jms/index'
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
        columns: [
          'material',
          'date_start',
          'status',
          'is_finished',
          'is_success',
          'time_cost',
          'actions'
        ],
        columnsShow: {
          default: ['material', 'date_start', 'status', 'time_cost', 'actions']
        },
        columnsMeta: {
          status: { ...taskStatusFormatterMeta, label: this.$t('Status') },
          is_finished: { label: this.$t('IsFinished') },
          is_success: {
            label: this.$t('IsSuccess'),
            formatterArgs: { booleanMode: 'execution' }
          },
          time_cost: {
            label: this.$t('Time'),
            minWidth: '135px',
            formatter: formatDurationColumn
          },
          actions: {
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
