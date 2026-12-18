<template>
  <ListTable
    ref="table"
    :table-metadata-provider="getMetadata"
    v-loading="deleting"
    :table-config="tableConfig"
    :header-actions="headerActions"
  />
</template>

<script>
import { ListTable } from '@/components'
import { DetailFormatter } from '@/components/Table/TableFormatters'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { getTicketTypeLabel } from '../const'

const url = '/api/v1/tickets/ticket-forms/'

export default {
  name: 'TicketFormList',
  components: { ListTable },
  props: {
    kind: { type: String, required: true },
    plugins: { type: Array, required: true }
  },
  emits: ['select', 'deleted'],
  data() {
    return {
      deleting: false,
      headerActions: {
        hasCreate: false,
        hasMoreActions: true,
        hasBulkDelete: true,
        canBulkDelete: true,
        performBulkDelete: this.removeSelected,
        hasImport: false,
        hasExport: false,
        hasColumnSetting: false,
        searchConfig: {
          getUrlQuery: false,
          alignFieldMenuRight: true,
          fieldMenuClass: 'ticket-form-field-menu'
        }
      }
    }
  },
  computed: {
    isTemplate() {
      return this.kind === 'template'
    },
    tableConfig() {
      const title = this.isTemplate ? 'name' : 'title'
      const canOpen = ({ row }) => Boolean(this.pluginFor(row))
      const open = ({ row }) => this.$emit('select', row, false)
      return {
        name: `TicketForm-${this.kind}`,
        url,
        extraQuery: { kind: this.kind },
        hasSelection: true,
        persistSelection: false,
        selectionWidth: 36,
        columns: [title, 'type', 'org_name', 'date_updated', 'actions'],
        columnsExclude: this.isTemplate ? ['id'] : ['id', 'name'],
        columnsMeta: {
          [title]: {
            label: this.$t(this.isTemplate ? 'TicketTemplateName' : 'Title'),
            sortable: false,
            width: 152,
            className: 'ticket-form-title',
            showOverflowTooltip: {
              popperStyle: { maxWidth: 'min(380px, calc(100vw - 32px))', overflowWrap: 'anywhere' }
            },
            formatter: DetailFormatter,
            formatterArgs: {
              can: canOpen,
              getTitle: ({ row }) => this.displayName(row),
              onClick: open
            }
          },
          type: {
            label: this.$t('TicketType'),
            sortable: false,
            width: 120,
            formatter: (row) => {
              const plugin = this.pluginFor(row)
              return plugin
                ? getTicketTypeLabel({ value: row.type, label: plugin.label }, this.$t)
                : this.$t('TicketTypeUnavailable')
            }
          },
          org_name: { label: this.$t('Organization'), width: 96 },
          date_updated: {
            label: this.$t('LastChangeTime'),
            width: 170,
            formatter: (row) => toSafeLocalDateStr(row.date_updated)
          },
          actions: {
            width: 104,
            formatterArgs: {
              hasClone: false,
              canUpdate: canOpen,
              canDelete: true,
              onUpdate: ({ row }) => this.$emit('select', row, this.isTemplate),
              onDelete: this.remove,
              extraActions: [
                {
                  name: 'useTemplate',
                  title: this.$t('TicketUseTemplate'),
                  order: 1,
                  type: 'primary',
                  has: this.isTemplate,
                  can: canOpen,
                  callback: open
                }
              ]
            }
          }
        }
      }
    }
  },
  methods: {
    async getMetadata(url) {
      const metadata = await this.$store.dispatch('common/getUrlMeta', { url })
      const field = this.isTemplate ? 'name' : 'title'
      const columns = this.tableConfig.columnsMeta
      return {
        ...metadata,
        filters: {
          [field]: { ...metadata.filters[field], label: columns[field].label },
          type: {
            ...metadata.filters.type,
            label: columns.type.label,
            choices: this.plugins.map(({ type, label }) => ({
              value: type,
              label: getTicketTypeLabel({ value: type, label }, this.$t)
            }))
          }
        }
      }
    },
    pluginFor(row) {
      return this.plugins.find((plugin) => plugin.type === row.type)
    },
    displayName(row) {
      return this.isTemplate ? row.name : row.title || this.$t('TicketUntitled')
    },
    async removeSelected(selectedRows) {
      const ids = selectedRows.map(({ id }) => id)
      await this.$axios.delete(url, { data: { kind: this.kind, ids } })
      this.$emit('deleted')
      this.$refs.table?.dataTable?.dataTable?.correctPage(ids.length)
    },
    async remove({ row, reload }) {
      const message = this.isTemplate ? 'TicketDeleteTemplateConfirm' : 'TicketDeleteDraftConfirm'
      try {
        await this.$confirm(this.$t(message, { name: this.displayName(row) }), this.$t('Confirm'), {
          type: 'warning',
          confirmButtonText: this.$t('Delete'),
          confirmButtonClass: 'el-button--danger'
        })
      } catch {
        return
      }
      this.deleting = true
      try {
        await this.$axios.delete(`${url}${row.id}/`)
        this.$message.success(this.$t('DeleteSuccess'))
        this.$emit('deleted')
        this.$refs.table?.dataTable?.dataTable?.correctPage()
        reload()
      } catch {
        // The request interceptor displays the error. Keep the row available to retry.
      } finally {
        this.deleting = false
      }
    }
  }
}
</script>

<style lang="scss">
.ticket-form-field-menu.tag-search-field-popper {
  .el-cascader-panel {
    min-width: min(278px, calc(100vw - 18px));
    max-width: calc(100vw - 18px);
  }

  .el-cascader-menu {
    flex: 1 1 auto;
    min-width: 0;
  }

  .field-menu-option {
    padding: 0 28px 0 14px;

    &.has-checkbox {
      padding-right: 14px;
    }
  }
}
</style>

<style scoped>
:deep(.el-table__body td.ticket-form-title .cell > div) {
  min-width: 0 !important;
}

:deep(.ticket-form-title .detail .el-link__inner) {
  display: inline;
}
</style>
