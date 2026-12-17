<template>
  <SettingsList
    ref="list"
    :items="items"
    :columns="listColumns"
    :messages="listMessages"
    selectable
    :disabled="!canUnlock"
    :loading="loading"
    :action-loading="unlocking"
    :actions-pending="actionsPending"
    :pending-ids="pendingIds"
    :error="error"
    :action-label="actionLabel || $t('Unblock')"
    :batch-action-label="batchActionLabel || $t('SecurityLoginLimitLayout.BatchUnlock')"
    :action-tone="actionTone"
    :quick-add="quickAdd"
    :quick-add-label="quickAddLabel"
    @refresh="$emit('refresh')"
    @action="$emit('unlock', $event.ids)"
    @add="$emit('add')"
  >
    <template v-for="(_, name) in $slots" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope || {}" />
    </template>
  </SettingsList>
</template>

<script>
import SettingsList from './SettingsList.vue'

// Compatibility adapter only. New settings lists use SettingsListDialog/List.
export default {
  name: 'SettingsLockList',
  inheritAttrs: false,
  components: { SettingsList },
  emits: ['refresh', 'unlock', 'add'],
  props: {
    items: { type: Array, required: true },
    messages: { type: Object, required: true },
    columns: { type: Object, required: true },
    canUnlock: Boolean,
    loading: Boolean,
    unlocking: Boolean,
    actionsPending: Boolean,
    pendingIds: { type: Array, default: () => [] },
    error: { type: String, default: '' },
    actionLabel: { type: String, default: '' },
    batchActionLabel: { type: String, default: '' },
    actionTone: { type: String, default: 'default' },
    quickAdd: Boolean,
    quickAddLabel: { type: String, default: '' }
  },
  computed: {
    listColumns() {
      const columns = [{ key: 'label', label: this.columns.label }]
      if (this.columns.description) {
        columns.push({
          key: 'description',
          label: this.columns.description,
          muted: true,
          mobileLabel: false
        })
      }
      return columns
    },
    listMessages() {
      return { selectAll: this.$t('SecurityLoginLimitLayout.SelectFiltered'), ...this.messages }
    }
  },
  methods: {
    clearSearch() {
      this.$refs.list?.clearSearch()
    },
    clearSelection() {
      this.$refs.list?.clearSelection()
    },
    highlightItem(id) {
      this.$refs.list?.highlightItem(id)
    }
  }
}
</script>
