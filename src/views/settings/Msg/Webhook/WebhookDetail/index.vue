<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="webhook"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="webhook" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage } from '@/layout/components'
import { WEBHOOK_URL } from '@/api/webhooks'
import WebhookInfo from './WebhookInfo.vue'
import WebhookDeliveries from './WebhookDeliveries.vue'

export default {
  name: 'WebhookDetail',
  components: { GenericDetailPage, WebhookInfo, WebhookDeliveries },
  data() {
    return {
      webhook: {},
      config: {
        url: WEBHOOK_URL,
        activeMenu: 'WebhookInfo',
        submenu: [
          { title: this.$t('Basic'), name: 'WebhookInfo' },
          {
            title: this.$t('Webhooks.Deliveries'),
            name: 'WebhookDeliveries',
            hidden: !this.$hasPerm('notifications.view_webhookdelivery')
          }
        ],
        actions: {
          canUpdate: this.$hasPerm('notifications.change_webhook'),
          canDelete: this.$hasPerm('notifications.delete_webhook')
        }
      }
    }
  }
}
</script>
