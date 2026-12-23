<template>
  <div>
    <GenericListTable :header-actions="headerActions" :table-config="tableConfig" />
  </div>
</template>

<script lang="jsx">
import GenericListTable from '@/layout/components/GenericListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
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
        columns: [
          'material',
          'template_revision',
          'trigger',
          'creator_display',
          'date_start',
          'is_finished',
          'is_success',
          'time_cost',
          'actions'
        ],
        columnsMeta: {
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
            formatter: (row) => <span>{row.creator_display || '-'}</span>
          },
          is_finished: {
            label: this.$t('IsFinished'),
            formatter: (row) => {
              if (row.is_finished) {
                return <i class="fa fa-check text-primary" />
              }
              return <i class="fa fa-times text-danger" />
            },
            formatterArgs: {
              width: '14px'
            }
          },
          is_success: {
            label: this.$t('IsSuccess'),
            formatter: (row) => {
              if (!row.is_finished) {
                return <i class="fa  fa fa-spinner fa-spin" />
              }
              if (row.is_success) {
                return <i class="fa fa-check text-primary" />
              }
              return <i class="fa fa-times text-danger" />
            },
            formatterArgs: {
              width: '14px'
            }
          },
          time_cost: {
            label: this.$t('Time'),
            width: '100px',
            formatter: function (row) {
              if (row.time_cost) {
                return row.time_cost.toFixed(2) + 's'
              }
              return '-'
            }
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
