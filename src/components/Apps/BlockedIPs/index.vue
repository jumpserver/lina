<template>
  <div>
    <SettingsManageButton
      :target="dialogTitle"
      :aria-busy="visible && loadingIPs"
      @click="onOpenDialog"
    />
    <SettingsListDialog
      v-bind="dialogAttrs"
      v-model:visible="visible"
      :loading="loadingIPs"
      :destroy-on-close="true"
      :before-close="beforeClose"
      :close-on-click-modal="!hasPendingUnlocks"
      :close-on-press-escape="!hasPendingUnlocks"
      :title="dialogTitle"
      :total="lockedIPs.length"
      :empty="!loadingIPs && !requestError && !lockedIPs.length"
      :items="items"
      :messages="messages"
      :columns="[{ key: 'label', label: $t('IP') }]"
      selectable
      :disabled="!$hasPerm('settings.change_security')"
      :action-loading="unlocking"
      :pending-ids="pendingIds"
      :error="requestError"
      :action-label="$t('Unblock')"
      action-icon="action-unlock"
      :batch-action-label="$t('SecurityLoginLimitLayout.BatchUnlock')"
      @refresh="refreshLockedIPs"
      @action="handleUnlock($event.ids)"
      @update:visible="$emit('update:visible', $event)"
    />
  </div>
</template>

<script setup>
import SettingsListDialog from '@/components/Settings/SettingsListDialog.vue'
import SettingsManageButton from '@/components/Settings/SettingsManageButton.vue'
</script>

<script>
export default {
  componentName: 'BlockedIPs',
  inheritAttrs: false,
  emits: ['update:visible', 'count-change'],
  props: {
    value: {
      type: Object,
      default: () => ({})
    },
    title: {
      type: String,
      default: function () {
        return ''
      }
    },
    url: {
      type: String,
      default: `/api/v1/assets/platform-automation-methods/`
    }
  },
  data() {
    return {
      remoteMeta: {},
      visible: false,
      form: this.value,
      lockedIPs: [],
      listRequestId: 0,
      loadingIPs: false,
      unlocking: false,
      pendingIds: [],
      requestError: '',
      config: {
        url: this.url,
        hasSaveContinue: false,
        hasButtons: true,
        fields: [],
        fieldsMeta: {}
      }
    }
  },
  computed: {
    items() {
      return this.lockedIPs.map(({ ip }) => ({ id: ip, label: ip }))
    },
    messages() {
      return {
        search: this.$t('SecurityLoginLimitLayout.SearchBlockedIPs'),
        empty: this.$t('SecurityLoginLimitLayout.NoBlockedIPs'),
        noMatch: this.$t('SecurityLoginLimitLayout.NoMatchingIPs'),
        selected: (count) => this.$t('SecurityLoginLimitLayout.SelectedIPs', { count }, count)
      }
    },
    hasPendingUnlocks() {
      return this.unlocking || this.pendingIds.length > 0
    },
    dialogAttrs() {
      const attrs = { ...this.$attrs }
      // This is an action field, not an editor. Dialog visibility and native
      // input events must never update the parent form's configuration value.
      for (const key of [
        'modelValue',
        'model-value',
        'onUpdate:modelValue',
        'onUpdate:model-value',
        'onInput',
        'onChange'
      ]) {
        delete attrs[key]
      }
      return attrs
    },
    dialogTitle() {
      return this.title || this.$t('BlockedIPS')
    }
  },
  watch: {
    lockedIPs(ips) {
      this.$emit('count-change', ips.length)
    }
  },
  created() {
    this.refreshLockedIPs()
  },
  beforeUnmount() {
    this.listRequestId++
  },
  methods: {
    async getLockedIp() {
      if (this.hasPendingUnlocks) return
      const requestId = ++this.listRequestId
      this.loadingIPs = true
      this.requestError = ''
      try {
        const { results } = await this.$axios.get('/api/v1/settings/security/block-ip/')
        if (requestId === this.listRequestId) this.lockedIPs = results
      } catch (error) {
        if (requestId === this.listRequestId) {
          this.requestError = this.$tc('SecurityLoginLimitLayout.LoadBlockedIPsFailed')
        }
        throw error
      } finally {
        if (requestId === this.listRequestId) this.loadingIPs = false
      }
    },
    async unlockIPs(ips) {
      if (this.unlocking || this.loadingIPs) return
      const requested = [...new Set(ips)]
      const bulk = requested.length > 1
      if (bulk && this.hasPendingUnlocks) return
      const available = new Set(this.lockedIPs.map(({ ip }) => ip))
      const selected = requested.filter((ip) => available.has(ip) && !this.pendingIds.includes(ip))
      if (!selected.length) return
      if (!this.hasPendingUnlocks) this.requestError = ''
      if (bulk) this.unlocking = true
      this.pendingIds = [...this.pendingIds, ...selected]
      this.listRequestId++
      try {
        await this.$axios.post('/api/v1/settings/security/unlock-ip/', { ips: selected })
        this.lockedIPs = this.lockedIPs.filter(({ ip }) => !selected.includes(ip))
        this.$message.success(this.$tc('UpdateSuccessMsg'))
      } catch (error) {
        this.requestError = this.$tc('SecurityLoginLimitLayout.UnlockIPsFailed')
        throw error
      } finally {
        this.pendingIds = this.pendingIds.filter((ip) => !selected.includes(ip))
        if (bulk) this.unlocking = false
      }
    },
    async refreshLockedIPs() {
      try {
        await this.getLockedIp()
      } catch {
        // The dialog keeps the existing list and displays a retryable error.
      }
    },
    async handleUnlock(ips) {
      try {
        await this.unlockIPs(ips)
      } catch {
        // Keep the selected IPs available for retry after a failed request.
      }
    },
    beforeClose(done) {
      if (!this.hasPendingUnlocks) done()
    },
    onOpenDialog() {
      if (this.visible) return
      this.visible = true
      this.refreshLockedIPs()
    }
  }
}
</script>

<style scoped></style>
