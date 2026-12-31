<template>
  <span v-if="status" v-button-tooltip="statusHelp" class="discovery-status">
    <StatusIcon :icon="status.icon" :class="status.color" aria-hidden="true" />
    {{ $t(status.label) }}
  </span>
  <span v-else>{{ cellValue?.label || '-' }}</span>
</template>

<script>
import BaseFormatter from './base.vue'
import StatusIcon from './StatusIcon.vue'

export const statusMap = { pending: '0', confirmed: '1', ignored: '2' }

const statuses = {
  [statusMap.pending]: { label: 'Pending', icon: 'nav-clock' },
  [statusMap.confirmed]: { label: 'Confirmed', icon: 'action-activate', color: 'text-primary' },
  [statusMap.ignored]: { label: 'Ignored', icon: 'action-skip' }
}

export default {
  name: 'DiscoverConfirmFormatter',
  extends: BaseFormatter,
  components: { StatusIcon },
  computed: {
    statusValue() {
      return this.cellValue?.value ?? this.cellValue
    },
    status() {
      return statuses[this.statusValue]
    },
    statusHelp() {
      if (this.statusValue !== statusMap.pending) return ''
      if (this.row.remote_present === false) return this.$t('DiscoveryActions.RemoteMissing')
      return this.$t('QuickFilterHelp.DiscoveryPending')
    }
  }
}
</script>

<style scoped>
.discovery-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  vertical-align: middle;
  white-space: nowrap;
}

.cell-status-icon:not(.text-primary) {
  color: var(--el-text-color-secondary);
}
</style>
