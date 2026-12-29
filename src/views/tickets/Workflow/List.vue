<template>
  <GenericListPage
    activation-refresh="always"
    :table-config="tableConfig"
    :header-actions="headerActions"
  />
  <WorkflowReferences
    v-if="references"
    :workflow="references.workflow"
    :reason="references.reason"
    @close="references = null"
  />
</template>
<script>
import { GenericListPage } from '@/layout/components'
import { DetailFormatter } from '@/components/Table/TableFormatters'
import { getErrorResponseMsg } from '@/utils/common'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import WorkflowReferences from './References.vue'
import { getTicketTypeLabel } from '../const'
export default {
  components: { GenericListPage, WorkflowReferences },
  data() {
    const inCurrentOrg = (row) => row.org_id === this.$store.getters.currentOrg.id
    const defaultColumns = [
      'name',
      'type',
      'org_name',
      'active_version_number',
      'status',
      'date_updated'
    ]
    return {
      references: null,
      tableConfig: {
        url: '/api/v1/tickets/workflows/',
        permissions: { resource: 'workflow' },
        columns: [...defaultColumns, 'org_id'],
        columnsShow: { default: [...defaultColumns, 'actions'] },
        columnsMeta: {
          name: {
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: false,
              getTitle: ({ row }) => row.display_name || row.name,
              getRoute: ({ row }) => ({ name: 'WorkflowDetail', params: { id: row.id } })
            }
          },
          type: {
            formatter: (row) =>
              getTicketTypeLabel({ value: row.type, label: row.type_label }, this.$t)
          },
          active_version_number: { label: this.$t('WFVersion') },
          status: {
            sortable: false,
            formatterArgs: {
              classChoices: {
                enabled: 'text-primary',
                disabled: 'text-danger',
                archived: 'text-muted'
              },
              faChoices: {
                enabled: 'fa-check-circle',
                disabled: 'fa-times-circle',
                archived: 'fa-box-archive'
              }
            }
          },
          actions: {
            formatterArgs: {
              hasClone: ({ row }) => inCurrentOrg(row),
              canDelete: ({ row }) => inCurrentOrg(row) && this.$hasPerm('tickets.delete_workflow'),
              onDelete: this.deleteWorkflow,
              extraActions: [
                {
                  name: 'archive',
                  type: 'danger',
                  icon: 'nav-archive',
                  title: this.$t('WFArchive'),
                  has: ({ row }) =>
                    !row.archived && inCurrentOrg(row) && this.$hasPerm('tickets.change_workflow'),
                  callback: this.archiveWorkflow
                },
                {
                  name: 'references',
                  icon: 'nav-link',
                  title: this.$t('WFReferences'),
                  callback: ({ row }) => {
                    this.references = { workflow: row }
                  }
                }
              ],
              canUpdate: ({ row }) =>
                !row.archived &&
                inCurrentOrg(row) &&
                (row.type !== 'login_confirm' || this.$store.getters.currentOrgIsRoot) &&
                this.$hasPerm('tickets.change_workflow'),
              onUpdate: ({ row }) =>
                this.$router.push({ name: 'WorkflowDetail', params: { id: row.id } })
            }
          }
        }
      },
      headerActions: {
        searchConfig: { excludeFields: ['enabled', 'archived'], singleChoiceFields: ['status'] },
        hasCreate: true,
        canCreate: this.$hasPerm('tickets.add_workflow'),
        hasImport: false,
        hasBulkDelete: false,
        hasMoreActions: false,
        createRoute: { name: 'WorkflowCreate' },
        onCreate: () => this.$router.push({ name: 'WorkflowCreate' })
      }
    }
  },
  created() {
    const storage = new ObjectLocalStorage(
      'tableColumns',
      `${this.$route.name}_${this.tableConfig.url}`
    )
    const columns = storage.get()
    const oldStatus = (column) => column === 'enabled' || column === 'archived'
    if (Array.isArray(columns) && columns.some(oldStatus)) {
      storage.set([...new Set(columns.map((column) => (oldStatus(column) ? 'status' : column)))])
    }
  },
  methods: {
    showWorkflowError(row, error) {
      if (error.response?.data?.code === 'referenced_by_others') {
        this.references = { workflow: row, reason: error.response.data.detail }
        return
      }
      return this.$alert(getErrorResponseMsg(error), this.$t('Info'), { type: 'error' }).catch(
        () => {}
      )
    },
    async archiveWorkflow({ row, reload }) {
      const confirmed = await this.$confirm(
        this.$t('WFArchiveConfirm', { name: row.display_name || row.name }),
        this.$t('WFArchive'),
        { confirmButtonText: this.$t('WFArchive') }
      ).then(
        () => true,
        () => false
      )
      if (!confirmed) return
      try {
        await this.$axios.post(
          `/api/v1/tickets/workflows/${row.id}/archive/`,
          {},
          {
            disableFlashErrorMsg: true
          }
        )
      } catch (error) {
        return this.showWorkflowError(row, error)
      }
      reload()
      this.$message.success(this.$t('WFArchived'))
    },
    async deleteWorkflow({ row, reload }) {
      const name = row.display_name || row.name
      const confirmed = await this.$confirm(
        `${this.$t('DeleteWarningMsg')} "${name}"?`,
        this.$t('Confirm'),
        {
          type: 'warning',
          confirmButtonClass: 'el-button--danger'
        }
      ).then(
        () => true,
        () => false
      )
      if (!confirmed) return
      try {
        await this.$axios.delete(`/api/v1/tickets/workflows/${row.id}/`, {
          disableFlashErrorMsg: true
        })
      } catch (error) {
        return this.showWorkflowError(row, error)
      }
      reload()
      this.$message.success(this.$t('DeleteSuccessMsg'))
    }
  }
}
</script>
