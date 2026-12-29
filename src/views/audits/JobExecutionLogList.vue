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
import { taskStatusFormatterMeta } from '@/components/const'
import { formatDurationColumn } from '@/utils/common/duration'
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
          min: ['material', 'status'],
          default: [
            'creator_name',
            'material',
            'job_type',
            'status',
            'time_cost',
            'date_start',
            'actions'
          ]
        },
        columns: [
          'creator_name',
          'material',
          'job_type',
          'status',
          'is_finished',
          'is_success',
          'time_cost',
          'date_start',
          'date_finished',
          'actions'
        ],
        columnsMeta: {
          status: { ...taskStatusFormatterMeta, label: this.$t('Status') },
          creator_name: {
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: false,
              can: ({ row }) => 'creator_id' in row,
              getTitle: ({ row }) => row.creator_name || this.$t('Unknown'),
              getRoute: ({ row }) => ({ name: 'UserDetail', params: { id: row.creator_id } }),
              onClick: (payload) => {
                if (payload.row.creator_id) {
                  this.$refs.ListPage.onDetail(payload)
                } else {
                  this.$message.error(this.$t('UserDeletedMsg'))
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
                  title: this.$t('Output'),
                  name: 'logging',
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
            minWidth: '135px',
            formatter: formatDurationColumn
          },
          is_success: { formatterArgs: { booleanMode: 'execution' } }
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
