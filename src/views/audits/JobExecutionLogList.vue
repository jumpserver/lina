<template>
  <Page :content-centered="false">
    <DrawerListTable
      ref="ListPage"
      :header-actions="headerActions"
      :table-config="tableConfig"
      reload-order-query=""
    />
  </Page>
</template>

<script lang="jsx">
import Page from '@/layout/components/Page'
import { DrawerListTable } from '@/components'
import { ActionsFormatter, DetailFormatter } from '@/components/Table/TableFormatters'
import { openTaskPage } from '@/utils/jms/index'
import { stopJob } from '@/api/ops'
export default {
  components: {
    Page,
    DrawerListTable
  },
  data() {
    return {
      tableConfig: {
        url: '/api/v1/audits/job-logs/',
        columnsShow: {
          min: ['material', 'is_success'],
          default: [
            'creator_name',
            'material',
            'job_type',
            'is_finished',
            'is_success',
            'time_cost',
            'date_start',
            'actions'
          ]
        },
        columns: [
          'creator_name',
          'material',
          'job_type',
          'is_finished',
          'is_success',
          'time_cost',
          'date_start',
          'date_finished',
          'actions'
        ],
        columnsMeta: {
          creator_name: {
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: false,
              can: ({ row }) => !!row.creator_name && 'creator_id' in row,
              getTitle: ({ row }) =>
                row.creator_username
                  ? `${row.creator_name}(${row.creator_username})`
                  : row.creator_name || '-',
              getRoute: ({ row }) => ({ name: 'UserDetail', params: { id: row.creator_id } }),
              onClick: (payload) => {
                if (payload.row.creator_id) {
                  this.$refs.ListPage.onDetail(payload)
                } else {
                  this.$message.error(this.$t('UserNotFoundOrDeletedMsg'))
                }
              }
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
                  title: this.$t('View'),
                  name: 'logging',
                  icon: 'fa-eye',
                  can: true,
                  type: 'primary',
                  callback: ({ row }) => {
                    openTaskPage(row.task_id)
                  }
                },
                {
                  title: this.$t('Stop'),
                  name: 'stop',
                  can: ({ row }) => {
                    return !row.is_finished
                  },
                  type: 'danger',
                  callback: ({ row }) => {
                    stopJob({
                      task_id: row.task_id
                    }).then(() => {
                      this.$refs.ListPage.reloadTable()
                      this.$message.success(this.$t('StopJobMsg'))
                    })
                  }
                }
              ]
            }
          },
          time_cost: {
            formatter: function (row) {
              if (row.time_cost) {
                return row.time_cost.toFixed(2) + 's'
              }
              return '-'
            }
          },
          is_finished: {
            formatter: (row) => {
              if (row.is_finished) {
                return <i class="fa fa-check text-primary" />
              }
              return <i class="fa fa-times text-danger" />
            }
          },
          is_success: {
            formatter: (row) => {
              if (!row.is_finished) {
                return <i class="fa  fa fa-spinner fa-spin" />
              }
              if (row.is_success) {
                return <i class="fa fa-check text-primary" />
              }
              return <i class="fa fa-times text-danger" />
            }
          }
        }
      },
      headerActions: {
        searchConfig: {
          excludeFields: ['id']
        },
        hasLeftActions: false,
        hasReportExport: true,
        hasDatePicker: true,
        hasImport: false
      }
    }
  }
}
</script>

<style></style>
