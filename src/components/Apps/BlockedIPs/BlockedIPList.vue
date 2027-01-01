<template>
  <SettingsLockList
    :items="items"
    :messages="messages"
    :columns="{ label: $t('IP') }"
    :can-unlock="$hasPerm('settings.change_security')"
    :loading="loading"
    :unlocking="unlocking"
    :pending-ids="pendingIds"
    :error="error"
    @refresh="$emit('refresh')"
    @unlock="$emit('unlock', $event)"
  />
</template>

<script>
import SettingsLockList from '@/components/Settings/SettingsLockList.vue'

export default {
  name: 'BlockedIPList',
  components: { SettingsLockList },
  emits: ['refresh', 'unlock'],
  props: {
    ips: { type: Array, required: true },
    loading: Boolean,
    unlocking: Boolean,
    pendingIds: { type: Array, default: () => [] },
    error: { type: String, default: '' }
  },
  computed: {
    items() {
      return this.ips.map(({ ip }) => ({ id: ip, label: ip }))
    },
    messages() {
      return {
        search: this.$t('SecurityLoginLimitLayout.SearchBlockedIPs'),
        empty: this.$t('SecurityLoginLimitLayout.NoBlockedIPs'),
        noMatch: this.$t('SecurityLoginLimitLayout.NoMatchingIPs'),
        selected: (count) => this.$t('SecurityLoginLimitLayout.SelectedIPs', { count }, count)
      }
    }
  }
}
</script>
