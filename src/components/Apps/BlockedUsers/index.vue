<template>
  <div>
    <SettingsManageButton
      :target="$t('SecurityLoginLimitLayout.LockedUsers')"
      :aria-busy="visible && loadingUsers"
      :disabled="rootPermissions !== null && !canView"
      @click="onOpenDialog"
    />
    <SettingsListDialog
      v-model:visible="visible"
      :loading="loadingUsers"
      :destroy-on-close="true"
      :before-close="beforeClose"
      :close-on-click-modal="!hasPendingUnlocks"
      :close-on-press-escape="!hasPendingUnlocks"
      :title="$t('SecurityLoginLimitLayout.LockedUsers')"
      :total="lockedUsers.length"
      :empty="!loadingUsers && !requestError && !lockedUsers.length"
      :items="items"
      :messages="messages"
      :columns="[
        { key: 'label', label: $t('SecurityLoginLimitLayout.UserDisplayName') },
        { key: 'description', label: $t('Username'), muted: true, mobileLabel: false }
      ]"
      selectable
      :disabled="!canUnlock"
      :action-loading="unlocking"
      :pending-ids="pendingIds"
      :error="requestError"
      :action-label="$t('Unblock')"
      action-icon="action-unlock"
      :batch-action-label="$t('SecurityLoginLimitLayout.BatchUnlock')"
      @refresh="refreshLockedUsers()"
      @action="unlockUsers($event.ids)"
    />
  </div>
</template>

<script>
import SettingsListDialog from '@/components/Settings/SettingsListDialog.vue'
import SettingsManageButton from '@/components/Settings/SettingsManageButton.vue'

export default {
  name: 'BlockedUsers',
  // Operational actions never forward model/input/change events to DataForm.
  inheritAttrs: false,
  components: { SettingsManageButton, SettingsListDialog },
  emits: ['count-change'],
  data() {
    return {
      visible: false,
      lockedUsers: [],
      listRequestId: 0,
      rootPermissions: null,
      permissionsRequest: null,
      loadingUsers: false,
      unlocking: false,
      pendingIds: [],
      requestError: ''
    }
  },
  computed: {
    hasPendingUnlocks() {
      return this.unlocking || this.pendingIds.length > 0
    },
    canView() {
      return this.rootPermissions?.includes('users.view_user') || false
    },
    canUnlock() {
      return this.rootPermissions?.includes('users.change_user') || false
    },
    items() {
      return this.lockedUsers.map(({ id, name, username }) => ({
        id,
        label: name || username,
        description: username
      }))
    },
    messages() {
      return {
        search: this.$t('SecurityLoginLimitLayout.SearchLockedUsers'),
        empty: this.$t('SecurityLoginLimitLayout.NoLockedUsers'),
        noMatch: this.$t('SecurityLoginLimitLayout.NoMatchingUsers'),
        selected: (count) => this.$t('SecurityLoginLimitLayout.SelectedUsers', { count }, count)
      }
    }
  },
  created() {
    this.refreshLockedUsers({ countOnly: true })
  },
  beforeUnmount() {
    this.listRequestId++
  },
  methods: {
    async ensureRootPermissions() {
      if (this.rootPermissions !== null) return
      if (!this.permissionsRequest) {
        // These actions are global; current-organization permissions may differ.
        // Keep this scope local instead of replacing the application's permissions.
        this.permissionsRequest = this.$axios
          .get('/api/v1/users/profile/permissions/', { params: { oid: 'root' } })
          .then(({ perms }) => {
            if (!Array.isArray(perms)) throw new Error('Invalid user permissions response')
            this.rootPermissions = perms
          })
          .finally(() => {
            this.permissionsRequest = null
          })
      }
      await this.permissionsRequest
    },
    async getLockedUsers({ countOnly = false } = {}) {
      if (this.hasPendingUnlocks) return
      const requestId = ++this.listRequestId
      this.loadingUsers = true
      this.requestError = ''
      const users = new Map()
      let offset = 0
      try {
        await this.ensureRootPermissions()
        if (requestId !== this.listRequestId) return
        if (!this.canView) {
          this.requestError = this.$t('NoPermission')
          return
        }
        // The API is paginated even though the dialog scrolls continuously.
        // Keep a stable order and commit the complete result only on success.
        while (true) {
          const response = await this.$axios.get('/api/v1/users/users/', {
            params: {
              oid: 'root',
              is_login_blocked: true,
              fields_size: 'mini',
              order: 'username,id',
              limit: countOnly ? 1 : 200,
              offset
            }
          })
          if (requestId !== this.listRequestId) return
          if (!Array.isArray(response.results) || !Number.isInteger(response.count)) {
            throw new Error('Invalid locked users response')
          }
          response.results.forEach((user) => users.set(user.id, user))
          offset += response.results.length
          if (countOnly || !response.results.length || offset >= response.count) {
            if (!countOnly) this.lockedUsers = [...users.values()]
            this.$emit('count-change', response.count)
            break
          }
        }
      } catch (error) {
        if (requestId === this.listRequestId) {
          this.requestError = this.$t('SecurityLoginLimitLayout.LoadLockedUsersFailed')
        }
        throw error
      } finally {
        if (requestId === this.listRequestId) this.loadingUsers = false
      }
    },
    async refreshLockedUsers(options) {
      try {
        await this.getLockedUsers(options)
      } catch {
        // Preserve the last successful list and allow retrying from the dialog.
      }
    },
    async unlockUsers(ids) {
      if (this.unlocking || this.loadingUsers || !this.canUnlock || !this.canView) return
      const requested = [...new Set(ids)]
      const bulk = requested.length > 1
      if (bulk && this.hasPendingUnlocks) return
      const available = new Set(this.lockedUsers.map(({ id }) => id))
      const selected = requested.filter((id) => available.has(id) && !this.pendingIds.includes(id))
      if (!selected.length) return
      if (!this.hasPendingUnlocks) this.requestError = ''
      if (bulk) this.unlocking = true
      this.pendingIds = [...this.pendingIds, ...selected]
      this.listRequestId++
      const unlocked = new Set()
      try {
        // Reuse the existing user unlock API; keep failed selections retryable.
        // Small batches avoid flooding the server when many users are selected.
        for (let index = 0; index < selected.length; index += 5) {
          const batch = selected.slice(index, index + 5)
          const results = await Promise.allSettled(
            batch.map((id) =>
              this.$axios.patch(
                `/api/v1/users/users/${encodeURIComponent(id)}/unblock/`,
                {},
                {
                  params: { oid: 'root' }
                }
              )
            )
          )
          results.forEach((result, i) => {
            if (result.status === 'fulfilled') unlocked.add(batch[i])
          })
        }
        if (unlocked.size) {
          this.lockedUsers = this.lockedUsers.filter(({ id }) => !unlocked.has(id))
          this.$emit('count-change', this.lockedUsers.length)
          if (unlocked.size === selected.length) {
            this.$message.success(this.$t('UpdateSuccessMsg'))
          }
        }
        if (unlocked.size < selected.length) {
          this.requestError = this.$t('SecurityLoginLimitLayout.UnlockUsersFailed')
        }
      } finally {
        this.pendingIds = this.pendingIds.filter((id) => !selected.includes(id))
        if (bulk) this.unlocking = false
      }
    },
    beforeClose(done) {
      if (!this.hasPendingUnlocks) done()
    },
    onOpenDialog() {
      if (this.visible) return
      if (this.rootPermissions !== null && !this.canView) return
      this.visible = true
      this.refreshLockedUsers()
    }
  }
}
</script>
