<template>
  <div class="ticket-list-page">
    <GenericListPage
      ref="ListPage"
      activation-refresh="always"
      :get-drawer-title="getDrawerTitle"
      :detail-drawer="detailDrawer"
      :header-actions="iTicketAction"
      :quick-filters="quickFilters"
      :table-config="ticketTableConfig"
    >
      <template #tableBefore>
        <slot name="tableBefore" />
      </template>
    </GenericListPage>
  </div>
</template>

<script>
import { getTicketDetailRoute } from './plugins/registry'
import { GenericListPage } from '@/layout/components'
import { DetailFormatter, TagChoicesFormatter } from '@/components/Table/TableFormatters'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import {
  APPROVE,
  CLOSED,
  OPEN,
  REJECT,
  TICKET_TYPE_I18N_KEYS,
  getTicketStateLabel,
  getTicketTypeLabel
} from './const'

export default {
  name: 'TicketListTable',
  components: {
    GenericListPage
  },
  emits: ['types-loaded'],
  props: {
    pendingOnly: { type: Boolean, default: false },
    url: {
      type: String,
      default: '/api/v1/tickets/tickets/'
    },
    extraTicketAction: {
      type: Object,
      default: () => ({})
    },
    extraQuery: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const vm = this
    return {
      getDrawerTitle: ({ row }) => row.title || this.$t('TicketDetail'),
      ticketTypes: Object.keys(TICKET_TYPE_I18N_KEYS).map((type) => ({
        label: getTicketTypeLabel({ value: type }, this.$t),
        filter: { type }
      })),
      detailDrawer: null,
      ticketTableConfig: {
        url: this.url,
        extraQuery: this.extraQuery,
        columnsExclude: [
          'process_map',
          'rel_snapshot',
          'login_asset_connections',
          'cc_users',
          'my_tasks',
          'workflow_instance',
          'request_data',
          'request_items',
          'execution_mode',
          'result',
          'source_ticket',
          'reapply_action',
          'approval_step'
        ],
        columnsShow: {
          min: ['title', 'serial_num', 'type', 'state', 'date_created'],
          default: ['title', 'serial_num', 'type', 'org_name', 'state', 'date_created']
        },
        columnsMeta: {
          org_name: {
            label: this.$t('Organization')
          },
          serial_num: {
            label: this.$t('Number')
          },
          title: {
            label: this.$t('Title'),
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: true,
              getRoute: ({ row }) => {
                const type = row.type.value
                this.$store.dispatch('common/setDrawerActionMeta', {
                  action: 'detail',
                  row: {},
                  col: {},
                  id: row.id
                })

                return {
                  name: getTicketDetailRoute(type),
                  params: { id: row.id }
                }
              }
            }
          },
          applicant: {
            label: this.$t('Applicant'),
            formatter: (row) => {
              return row['rel_snapshot'].applicant
            }
          },
          type: {
            label: this.$t('Type'),
            formatter: (row) => {
              return getTicketTypeLabel(row.type, vm.$t)
            }
          },
          status: {
            align: 'center',
            formatter: TagChoicesFormatter,
            formatterArgs: {
              getTagLabel({ row }) {
                return row.status.label
              },
              getTagType({ row }) {
                if (row.status.value === 'open') {
                  return 'primary'
                } else {
                  return 'danger'
                }
              }
            }
          },
          state: {
            label: this.$t('TicketApprovalStatus'),
            align: 'center',
            formatter: TagChoicesFormatter,
            formatterArgs: {
              getTagType({ row }) {
                const mapper = {
                  [OPEN]: 'success',
                  [APPROVE]: 'primary',
                  [REJECT]: 'danger',
                  [CLOSED]: 'info'
                }
                return mapper[row.state.value] || 'warning'
              },
              getTagLabel({ row }) {
                if (row.state.value === 'pending') return vm.$t('TicketPendingApproval')
                if (row.state.value === 'approved') return vm.$t('TicketApprovalApproved')
                return getTicketStateLabel(row.state, vm.$t)
              }
            }
          },
          date_created: {
            label: this.$t('Date'),
            formatter: (row) => toSafeLocalDateStr(row.date_created)
          },
          actions: { has: false }
        }
      },
      defaultTicketActions: {
        searchConfig: { excludeFields: ['type', 'state', 'status'] },
        hasImport: false,
        hasReportExport: true,
        hasMoreActions: false,
        hasLeftActions: true,
        canCreate: this.$hasPerm('tickets.view_ticket'),
        hasBulkDelete: false,
        createTitle: this.$t('RequestTickets')
      }
    }
  },
  computed: {
    quickFilters() {
      const filters = [
        {
          label: this.$t('Type'),
          options: [
            {
              label: this.$t('All'),
              help: this.$t('QuickFilterHelp.AllTicketTypes'),
              filter: { type: '' },
              active: true
            },
            ...this.ticketTypes.map((option) => ({
              ...option,
              help: this.$t('QuickFilterHelp.TicketType', { type: option.label })
            }))
          ]
        }
      ]
      if (!this.pendingOnly) {
        filters.push({
          label: this.$t('TicketApprovalStatus'),
          options: [
            {
              label: this.$t('All'),
              help: this.$t('QuickFilterHelp.AllTicketStates'),
              filter: { state: 'all', status: '' },
              active: true
            },
            {
              label: this.$t('TicketPendingApproval'),
              help: this.$t('QuickFilterHelp.TicketPending'),
              filter: { state: 'pending', status: '' }
            },
            {
              label: this.$t('TicketApprovalFinished'),
              help: this.$t('QuickFilterHelp.TicketFinished'),
              filter: { state: 'all', status: 'closed' }
            },
            {
              label: this.$t('TicketApprovalApproved'),
              help: this.$t('QuickFilterHelp.TicketApproved'),
              filter: { state: 'approved', status: '' }
            },
            {
              label: this.$t('Rejected'),
              help: this.$t('QuickFilterHelp.TicketRejected'),
              filter: { state: 'rejected', status: '' }
            },
            {
              label: this.$t('StateClosed'),
              help: this.$t('QuickFilterHelp.TicketClosed'),
              filter: { state: 'closed', status: '' }
            },
            {
              label: this.$t('WFExpired'),
              help: this.$t('QuickFilterHelp.TicketExpired'),
              filter: { state: 'expired', status: '' }
            },
            {
              label: this.$t('WFError'),
              help: this.$t('QuickFilterHelp.TicketError'),
              filter: { state: 'error', status: '' }
            }
          ]
        })
      }
      return filters
    },
    iTicketAction() {
      return Object.assign({}, this.defaultTicketActions, this.extraTicketAction)
    }
  },
  watch: {
    url(url) {
      this.$refs.ListPage?.$refs.ListTable?.$refs.ListTable?.dataTable?.$refs.table?.clearSelection()
      this.ticketTableConfig.url = url
    }
  },
  mounted() {
    this.loadTypes()
  },
  methods: {
    async loadTypes() {
      try {
        const types = await this.$axios.get('/api/v1/tickets/ticket-types/')
        this.$emit('types-loaded', types)
        this.ticketTypes = types.map((type) => ({
          label: getTicketTypeLabel({ value: type.type, label: type.label }, this.$t),
          filter: { type: type.type }
        }))
      } catch {
        // The request layer reports errors; keep the built-in types available.
      }
    },
    reloadTable() {
      this.$refs.ListPage.$refs.ListTable.$refs.ListTable.reloadTable()
    }
  }
}
</script>
