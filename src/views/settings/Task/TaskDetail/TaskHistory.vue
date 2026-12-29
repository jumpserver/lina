<template>
  <ListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
</template>

<script lang="jsx">
import { taskStatusFormatterMeta } from '@/components/const'
import { formatDurationColumn } from '@/utils/common/duration'
import { DrawerListTable as ListTable } from '@/components'
import { openTaskPage } from '@/utils/jms/index'
export default {
  name: 'TaskHistory',
  components: {
    ListTable
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const vm = this
    return {
      tableConfig: {
        hasSelection: true,
        url: `/api/v1/ops/task-executions/?task_id=${this.object.id}`,
        columns: [
          'id',
          'state',
          'is_finished',
          'is_success',
          'time_cost',
          'date_start',
          'date_published',
          'date_finished',
          'actions'
        ],
        columnsShow: {
          default: ['id', 'state', 'time_cost', 'date_start', 'date_finished', 'actions']
        },
        columnsMeta: {
          state: { ...taskStatusFormatterMeta, label: this.$t('Status') },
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
            width: '150px',
            formatterArgs: {
              hasEdit: false,
              hasDelete: false,
              hasUpdate: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'output',
                  title: this.$t('Output'),
                  callback: function ({ row, tableData }) {
                    openTaskPage(row.id)
                  }
                },
                {
                  name: 'retry',
                  title: this.$t('RunAgain'),
                  type: 'primary',
                  callback: function ({ row, tableData }) {
                    this.$axios
                      .post(`/api/v1/ops/task-executions/?from=${row.id}`, {})
                      .then((data) => {
                        vm.refreshTable()
                        openTaskPage(data.task_id)
                      })
                  }
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasLeftActions: false
      }
    }
  },
  methods: {
    refreshTable() {
      this.$refs.list.reloadTable()
    }
  }
}
</script>

<style scoped></style>
