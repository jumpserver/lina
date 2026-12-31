<template>
  <Dialog
    :show-buttons="false"
    :title="$t('Webhooks.DeliveryDetail')"
    :visible="visible"
    width="760px"
    @closed="$emit('closed')"
    @update:visible="$emit('update:visible', $event)"
  >
    <div v-loading="loading" class="webhook-delivery">
      <el-alert v-if="loadError" :closable="false" :title="loadError" show-icon type="error" />
      <template v-if="delivery">
        <dl class="webhook-delivery__summary">
          <dt>{{ $t('Webhooks.Event') }}</dt>
          <dd>{{ delivery.event_type?.label }} ({{ delivery.event_type?.value }})</dd>
          <dt>{{ $t('Webhooks.EventID') }}</dt>
          <dd>{{ delivery.event_id }}</dd>
          <dt>{{ $t('Status') }}</dt>
          <dd>
            <el-tag :type="statusTag(delivery.status)" disable-transitions size="small">
              {{ delivery.status?.label }}
            </el-tag>
          </dd>
        </dl>

        <h4 class="webhook-delivery__heading">{{ $t('Webhooks.Attempts') }}</h4>
        <el-table :data="delivery.attempts || []" size="small">
          <el-table-column :label="$t('Webhooks.AttemptNumber')" prop="number" width="80" />
          <el-table-column :label="$t('Result')" width="100">
            <template #default="{ row }">
              <el-tag :type="statusTag(row.result)" disable-transitions size="small">
                {{ row.result?.label }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="$t('Webhooks.StatusCode')" prop="status_code" width="110" />
          <el-table-column
            :label="$t('Reason')"
            min-width="180"
            prop="reason"
            show-overflow-tooltip
          />
          <el-table-column :label="$t('Duration')" prop="duration" width="120">
            <template #default="{ row }">{{ formatDuration(row.duration / 1000) || '-' }}</template>
          </el-table-column>
          <el-table-column :label="$t('DateCreated')" min-width="160">
            <template #default="{ row }">{{ formatDate(row.date_created) }}</template>
          </el-table-column>
        </el-table>

        <h4 class="webhook-delivery__heading">{{ $t('Webhooks.Payload') }}</h4>
        <pre class="webhook-delivery__payload">{{ payloadText }}</pre>
      </template>
    </div>
  </Dialog>
</template>

<script>
import { formatDuration } from '@/utils/common/duration'
import { Dialog } from '@/components'
import { getWebhookDelivery } from '@/api/webhooks'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { DELIVERY_STATUS_TAG } from '../const'

export default {
  name: 'WebhookDeliveryDetailDialog',
  components: { Dialog },
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    deliveryId: {
      type: String,
      required: true
    }
  },
  emits: ['update:visible', 'closed'],
  data() {
    return {
      delivery: null,
      loading: true,
      loadError: ''
    }
  },
  computed: {
    payloadText() {
      return JSON.stringify(this.delivery?.payload ?? {}, null, 2)
    }
  },
  async created() {
    try {
      this.delivery = await getWebhookDelivery(this.deliveryId)
    } catch {
      this.loadError = this.$t('Webhooks.DeliveryLoadFailed')
    } finally {
      this.loading = false
    }
  },
  methods: {
    formatDuration,
    statusTag(status) {
      return DELIVERY_STATUS_TAG[status?.value] || 'info'
    },
    formatDate(value) {
      return value ? toSafeLocalDateStr(value) : '-'
    }
  }
}
</script>

<style lang="scss" scoped>
.webhook-delivery {
  min-height: 120px;
}

.webhook-delivery__summary {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 8px 16px;
  margin: 0 0 16px;

  dt {
    color: var(--el-text-color-secondary);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
}

.webhook-delivery__heading {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.webhook-delivery__payload {
  max-height: 360px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
