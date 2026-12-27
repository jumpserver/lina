<template>
  <ListTable :header-actions="headerActions" :table-config="tableConfig" />
</template>

<script>
import ListTable from '@/components/Table/ListTable'
import OverflowTooltipFormatter from '@/components/Table/TableFormatters/OverflowTooltipFormatter.vue'
import { download } from '@/utils/common/index'

export default {
  name: 'SessionFTPLogs',
  components: {
    ListTable
  },
  props: {
    object: {
      type: Object,
      required: true
    }
  },
  data() {
    const sessionId = this.object.id
    const orgQuery = this.object.org_id ? `oid=${encodeURIComponent(this.object.org_id)}` : ''
    return {
      tableConfig: {
        hasSelection: false,
        url: `/api/v1/audits/ftp-logs/?session=${encodeURIComponent(sessionId)}${orgQuery ? `&${orgQuery}` : ''}`,
        columnsShow: {
          default: [
            'id',
            'user',
            'remote_addr',
            'asset',
            'account',
            'operate',
            'filename',
            'date_start',
            'is_success',
            'actions'
          ]
        },
        columnsMeta: {
          remote_addr: {
            width: '140px'
          },
          filename: {
            width: '200px',
            formatter: OverflowTooltipFormatter
          },
          operate: {
            width: '100px'
          },
          is_success: {
            width: '100px'
          },
          actions: {
            width: '82px',
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'download',
                  title: this.$t('Download'),
                  type: 'primary',
                  can: ({ row }) => {
                    return row.has_file
                  },
                  tip: ({ row }) => {
                    return row.has_file ? this.$t('Download') : this.$t('FTPFileNotStored')
                  },
                  callback: function ({ row }) {
                    // 跳转下载页面
                    download(
                      `/api/v1/audits/ftp-logs/${row.id}/file/download/${orgQuery ? `?${orgQuery}` : ''}`
                    )
                  }
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasExport: false,
        hasImport: false,
        hasRefresh: false,
        hasCreate: false,
        hasBulkDelete: false,
        hasBulkUpdate: false,
        hasLeftActions: false,
        searchConfig: { excludeFields: ['session', 'session_id'] },
        hasRightActions: false
      }
    }
  }
}
</script>
