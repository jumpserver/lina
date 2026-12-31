<template>
  <TableInfoPopover
    v-if="row.session_policy"
    :title="$t('OnlineSessionPolicy.Title')"
    trigger="click"
    popper-class="session-policy-popover"
  >
    <template #reference>
      <el-button
        link
        type="primary"
        class="session-expiry-link"
        :aria-label="$t('OnlineSessionPolicy.Title')"
      >
        {{ expiryText }}
        <svg-icon icon-class="page-info" aria-hidden="true" />
      </el-button>
    </template>
    <dl class="session-policy-info">
      <template v-for="item in items" :key="item.label">
        <dt>{{ item.label }}</dt>
        <dd>{{ item.value }}</dd>
      </template>
    </dl>
  </TableInfoPopover>
  <span v-else>{{ expiryText }}</span>
</template>

<script>
import TableInfoPopover from '../TableInfoPopover.vue'
import BaseFormatter from './base.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { getLangCode } from '@/i18n/utils'

export default {
  name: 'SessionExpiryFormatter',
  components: { TableInfoPopover },
  extends: BaseFormatter,
  computed: {
    isClient() {
      return (this.row.type?.value || this.row.type) === 'C'
    },
    expiryText() {
      if (this.cellValue) return toSafeLocalDateStr(this.cellValue)
      return this.isClient ? this.$t('OnlineSessionPolicy.Unlimited') : '-'
    },
    items() {
      const policy = this.row.session_policy
      if (!policy) return []
      const enabled = (value) => this.$t(value ? 'Enabled' : 'Disabled')
      const items = [
        {
          label: this.$t(
            this.isClient ? 'OnlineSessionPolicy.ClientDuration' : 'OnlineSessionPolicy.Duration'
          ),
          value:
            policy.duration === 0
              ? this.$t('OnlineSessionPolicy.Unlimited')
              : this.duration(policy.duration)
        },
        {
          label: this.$t(
            this.isClient ? 'PersonalSecurity.Reauth' : 'OnlineSessionPolicy.BrowserExit'
          ),
          value: enabled(policy.reauth_on_exit)
        },
        {
          label: this.$t('OnlineSessionPolicy.IdleLock'),
          value: policy.idle_lock_time
            ? this.duration(policy.idle_lock_time * 60)
            : this.$t('Disabled')
        }
      ]
      if (!this.isClient) {
        items.splice(1, 0, {
          label: this.$t('OnlineSessionPolicy.Renew'),
          value: enabled(policy.renew)
        })
      }
      if (policy.grace_expires_at) {
        items.push({
          label: this.$t('OnlineSessionPolicy.Grace'),
          value: toSafeLocalDateStr(policy.grace_expires_at)
        })
      }
      return items
    }
  },
  methods: {
    duration(seconds) {
      for (const [divisor, unit] of [
        [86400, 'day'],
        [3600, 'hour'],
        [60, 'minute'],
        [1, 'second']
      ]) {
        if (seconds >= divisor && seconds % divisor === 0) {
          return new Intl.NumberFormat(getLangCode(true).replaceAll('_', '-'), {
            style: 'unit',
            unit,
            unitDisplay: 'long'
          }).format(seconds / divisor)
        }
      }
      return '-'
    }
  }
}
</script>

<style scoped>
.el-button.session-expiry-link {
  padding: 0;
  border: 0;
  font-size: inherit;
}
.session-expiry-link :deep(> span) {
  gap: 5px;
}
</style>
