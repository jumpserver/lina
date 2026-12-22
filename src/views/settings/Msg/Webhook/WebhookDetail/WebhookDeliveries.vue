<template>
  <div>
    <ListTable ref="ListTable" :header-actions="headerActions" :table-config="tableConfig" />
    <DeliveryDetailDialog
      v-if="detailId"
      v-model:visible="detailVisible"
      :delivery-id="detailId"
      @closed="detailId = ''"
    />
  </div>
</template>

<script lang="jsx">
import { ListTable } from '@/components'
import { WEBHOOK_DELIVERY_URL, redeliverWebhook } from '@/api/webhooks'
import { DELIVERY_STATUS_TAG } from '../const'
import DeliveryDetailDialog from './DeliveryDetailDialog.vue'

export default {
  name: 'WebhookDeliveries',
  components: { ListTable, DeliveryDetailDialog },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const vm = this
    return {
      detailId: '',
      detailVisible: false,
      headerActions: {
        hasLeftActions: false,
        hasImport: false,
        hasExport: false
      },
      tableConfig: {
        url: `${WEBHOOK_DELIVERY_URL}?webhook=${this.object.id}`,
        permissions: { app: 'notifications', resource: 'webhookdelivery' },
        columns: [
          'event_type',
          'org',
          'status',
          'attempt_count',
          'last_status_code',
          'last_reason',
          'date_created',
          'date_finished',
          'actions'
        ],
        columnsShow: {
          min: ['event_type', 'status', 'actions'],
          default: [
            'event_type',
            'org',
            'status',
            'attempt_count',
            'last_status_code',
            'last_reason',
            'date_created',
            'actions'
          ]
        },
        columnsMeta: {
          event_type: {
            formatter: (row) => <span>{row.event_type?.label || row.event_type?.value}</span>
          },
          org: {
            formatter: (row) => <span>{row.org?.name || '-'}</span>
          },
          status: {
            width: '100px',
            formatter: (row) => (
              <el-tag
                size="small"
                type={DELIVERY_STATUS_TAG[row.status?.value] || 'info'}
                disable-transitions
              >
                {row.status?.label}
              </el-tag>
            )
          },
          last_reason: {
            showOverflowTooltip: true
          },
          actions: {
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'view',
                  title: this.$t('Detail'),
                  type: 'primary',
                  callback: ({ row }) => vm.showDetail(row)
                },
                {
                  name: 'redeliver',
                  title: this.$t('Webhooks.Redeliver'),
                  can: ({ row }) =>
                    vm.$hasPerm('notifications.change_webhookdelivery') &&
                    row.status?.value !== 'pending' &&
                    vm.object.is_active,
                  callback: ({ row }) => vm.redeliver(row)
                }
              ]
            }
          }
        }
      }
    }
  },
  methods: {
    showDetail(row) {
      this.detailId = row.id
      this.detailVisible = true
    },
    async redeliver(row) {
      await redeliverWebhook(row.id)
      this.$message.success(this.$t('Webhooks.RedeliverQueued'))
      this.$refs.ListTable?.reloadTable()
    }
  }
}
</script>
