<template>
  <ListTable v-if="tableConfig" :header-actions="headerActions" :table-config="tableConfig" />
</template>

<script>
import ListTable from '@/components/Table/ListTable'
import { AIAuditFormatter, OutputExpandFormatter } from '../formatters'
import { toSafeLocalDateStr } from '@/composables/useDateTime'

export default {
  name: 'SessionCommands',
  components: {
    ListTable
  },
  props: {
    object: {
      type: Object,
      required: true
    }
  },
  computed: {
    tableConfig() {
      const sessionId = this.object?.id
      if (!sessionId) return null
      return {
        hasSelection: false,
        url: `/api/v1/terminal/commands/?session_id=${encodeURIComponent(sessionId)}`,
        columns: ['expandCol', 'index', 'input', 'timestamp'],
        columnsShow: {
          min: ['expandCol', 'index'],
          default: ['expandCol', 'index', 'input', 'timestamp']
        },
        columnsMeta: {
          expandCol: {
            type: 'expand',
            formatter: OutputExpandFormatter
          },
          index: {
            type: 'index',
            label: this.$t('RowNumber')
          },
          input: {
            label: this.$t('Command'),
            sortable: 'custom',
            formatter: AIAuditFormatter
          },
          timestamp: {
            width: '160px',
            sortable: 'custom',
            formatter: function (row) {
              return toSafeLocalDateStr(row.timestamp * 1000)
            }
          },
          actions: {
            has: false
          }
        }
      }
    }
  },
  data() {
    return {
      headerActions: {
        hasExport: false,
        hasImport: false,
        hasRefresh: false,
        hasCreate: false,
        hasBulkDelete: false,
        hasBulkUpdate: false,
        hasLeftActions: false,
        searchConfig: {
          excludeFields: ['session', 'session_id', 'command_storage_id'],
          singleChoiceFields: ['risk_level']
        },
        hasRightActions: false
      }
    }
  }
}
</script>
