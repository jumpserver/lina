<template>
  <AutoDataTable v-if="aiOnly && tableConfig" :config="tableConfig" />
  <ListTable v-else-if="tableConfig" :header-actions="headerActions" :table-config="tableConfig" />
</template>

<script>
import { h } from 'vue'
import AutoDataTable from '@/components/Table/AutoDataTable'
import ListTable from '@/components/Table/ListTable'
import { AIAuditFormatter, OutputExpandFormatter } from '../formatters'
import { toSafeLocalDateStr } from '@/composables/useDateTime'

export default {
  name: 'SessionCommands',
  components: { AutoDataTable, ListTable },
  props: {
    object: {
      type: Object,
      required: true
    },
    aiOnly: { type: Boolean, default: false }
  },
  computed: {
    tableConfig() {
      const sessionId = this.object?.id
      if (!sessionId) return null
      const columns = ['expandCol', 'index', 'input']
      if (this.aiOnly) {
        const action = {
          prop: 'risk_level',
          label: this.$t('Action'),
          sortable: false,
          formatter: ({ risk_level: risk }) =>
            risk?.value ? h('span', { class: 'text-danger' }, risk.label) : risk?.label || '-'
        }
        columns.push(action, 'user')
      }
      columns.push('timestamp')
      const query = new URLSearchParams({ session_id: sessionId })
      if (this.aiOnly) query.set('ai_only', '1')
      return {
        hasSelection: false,
        url: `/api/v1/terminal/commands/?${query}`,
        columns,
        columnsShow: {
          min: this.aiOnly ? ['expandCol', 'index', 'input', 'risk_level'] : ['expandCol', 'index'],
          default: columns.map((column) => column.prop || column)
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
            sortable: this.aiOnly ? false : 'custom',
            formatter: this.aiOnly ? null : AIAuditFormatter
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
        hasSearch: false,
        hasRightActions: false
      }
    }
  }
}
</script>
