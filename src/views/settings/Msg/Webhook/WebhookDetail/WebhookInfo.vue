<template>
  <el-row :gutter="20">
    <el-col :md="24" :sm="24">
      <AutoDetailCard v-if="ready" :fields="detailFields" :object="object" :url="url" />
    </el-col>
  </el-row>
</template>

<script>
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import { WEBHOOK_URL, getWebhookMetadata } from '@/api/webhooks'
import { ALL_EVENTS, subscriptionCodes } from '../const'

export default {
  name: 'WebhookInfo',
  components: { AutoDetailCard },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      url: `${WEBHOOK_URL}${this.object.id}/`,
      eventLabels: {},
      // The detail card reads its fields once, so wait for the event labels.
      ready: false
    }
  },
  computed: {
    detailFields() {
      const object = this.object
      const events = subscriptionCodes(object.events)
      return [
        'name',
        {
          key: this.$t('Status'),
          value: object.is_active
            ? this.$t('Enabled')
            : object.disabled_reason
              ? `${this.$t('Webhooks.AutoDisabled')}: ${object.disabled_reason}`
              : this.$t('Disabled')
        },
        'format',
        { key: this.$t('Webhooks.URL'), value: object.url_display },
        {
          key: this.$t('Webhooks.Events'),
          value: events.includes(ALL_EVENTS)
            ? this.$t('Webhooks.AllEvents')
            : events.map((code) => this.eventLabels[code] || code).join(', ') || '-'
        },
        {
          key: this.$t('Webhooks.Headers'),
          value: (object.header_names || []).join(', ') || '-'
        },
        {
          key: this.$t('Webhooks.Secret'),
          value: object.has_secret ? this.$t('Webhooks.SavedValue') : '-'
        },
        'include_details',
        'date_last_delivered',
        'created_by',
        'date_created',
        'comment'
      ]
    }
  },
  async created() {
    try {
      const metadata = await getWebhookMetadata()
      this.eventLabels = Object.fromEntries(
        (metadata.events || []).map((event) => [event.value, event.label])
      )
    } catch {
      // Event codes are still readable without their labels.
    } finally {
      this.ready = true
    }
  }
}
</script>
