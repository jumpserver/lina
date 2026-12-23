<template>
  <ListTable
    v-if="$store.getters.hasValidLicense && $hasPerm('notifications.view_webhook')"
    ref="ListTable"
    :create-drawer="createDrawer"
    :detail-drawer="detailDrawer"
    :header-actions="headerActions"
    :resource="$t('Webhooks.Webhook')"
    :table-config="tableConfig"
  />
</template>

<script lang="jsx">
import { DrawerListTable as ListTable } from '@/components'
import { WEBHOOK_URL, testWebhook } from '@/api/webhooks'
import { ALL_EVENTS, subscriptionCodes } from './const'

export default {
  name: 'WebhookList',
  components: { ListTable },
  data() {
    const vm = this
    return {
      createDrawer: () => import('./WebhookCreateUpdate.vue'),
      detailDrawer: () => import('./WebhookDetail/index.vue'),
      headerActions: {
        canCreate: this.$hasPerm('notifications.add_webhook'),
        hasImport: false,
        hasExport: false,
        hasMoreActions: false
      },
      tableConfig: {
        url: WEBHOOK_URL,
        permissions: { app: 'notifications', resource: 'webhook' },
        columns: [
          'name',
          'format',
          'events',
          'is_active',
          'date_last_delivered',
          'comment',
          'actions'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'format', 'events', 'is_active', 'date_last_delivered', 'actions']
        },
        columnsMeta: {
          events: {
            label: this.$t('Webhooks.Events'),
            width: '100px',
            formatter: (row) => {
              const events = subscriptionCodes(row.events)
              if (events.includes(ALL_EVENTS)) return <span>{vm.$t('Webhooks.AllEvents')}</span>
              return <span>{events.length}</span>
            }
          },
          is_active: {
            width: '120px',
            formatter: (row) => {
              if (row.is_active) {
                return (
                  <el-tag size="small" type="success" disable-transitions>
                    {vm.$t('Enabled')}
                  </el-tag>
                )
              }
              const tag = (
                <el-tag
                  size="small"
                  type={row.disabled_reason ? 'danger' : 'info'}
                  disable-transitions
                >
                  {row.disabled_reason ? vm.$t('Webhooks.AutoDisabled') : vm.$t('Disabled')}
                </el-tag>
              )
              if (!row.disabled_reason) return tag
              return (
                <el-tooltip content={row.disabled_reason} placement="top">
                  {tag}
                </el-tooltip>
              )
            }
          },
          actions: {
            formatterArgs: {
              hasClone: false,
              canUpdate: this.$hasPerm('notifications.change_webhook'),
              canDelete: this.$hasPerm('notifications.delete_webhook'),
              extraActions: [
                {
                  name: 'test',
                  title: this.$t('Webhooks.TestSend'),
                  can: this.$hasPerm('notifications.change_webhook'),
                  callback: ({ row }) => vm.sendTest(row)
                }
              ]
            }
          }
        }
      }
    }
  },
  methods: {
    async sendTest(row) {
      const result = await testWebhook(row.id, {})
      const status = result.status_code ?? '-'
      if (result.success) {
        this.$message.success(this.$t('Webhooks.TestSuccess', { status }))
      } else {
        this.$message.error(
          this.$t('Webhooks.TestFailed', { status, reason: result.reason || '-' })
        )
      }
    }
  }
}
</script>
