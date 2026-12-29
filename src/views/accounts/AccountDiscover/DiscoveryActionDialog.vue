<template>
  <SettingsDialog
    visible
    width="448px"
    class="discovery-action-dialog"
    :title="title"
    :close-on-click-modal="false"
    :show-cancel="!error"
    :confirm-type="danger && !error ? 'danger' : 'primary'"
    :confirm-title="danger && !error ? 'Delete' : 'Confirm'"
    @update:visible="!$event && $emit('cancel')"
    @cancel="$emit('cancel')"
    @confirm="error ? $emit('cancel') : $emit('confirm', canDeleteRemote && deleteRemote)"
  >
    <div class="discovery-action">
      <p v-if="error" class="discovery-error" role="alert">
        <svg-icon icon-class="status-error" aria-hidden="true" />
        {{ error }}
      </p>
      <p v-else-if="action === 'change_password_add'">
        {{ $t('DiscoveryActions.ChangePassword') }}
      </p>
      <p v-else-if="action === 'delete_remote'">{{ $t('DiscoveryActions.DeleteRemote') }}</p>
      <p v-else>{{ $t('DiscoveryActions.DeleteRecord') }}</p>

      <dl>
        <dt><svg-icon icon-class="nav-key" />{{ $t('Account') }}</dt>
        <dd>{{ row.username }}</dd>
        <dt><svg-icon icon-class="nav-server" />{{ $t('Asset') }}</dt>
        <dd>{{ row.asset.name }}</dd>
      </dl>

      <template v-if="canDeleteRemote">
        <el-checkbox v-model="deleteRemote">{{
          $t('RemoteAssetFoundAccountDeleteMsg')
        }}</el-checkbox>
        <p v-if="deleteRemote" class="discovery-warning">
          {{ $t('DiscoveryActions.DeleteRemote') }}
        </p>
      </template>
    </div>
  </SettingsDialog>
</template>

<script>
import SettingsDialog from '@/components/Settings/SettingsDialog.vue'

export default {
  name: 'DiscoveryActionDialog',
  components: { SettingsDialog },
  props: {
    row: { type: Object, required: true },
    action: { type: String, required: true },
    error: { type: String, default: '' }
  },
  emits: ['confirm', 'cancel'],
  data() {
    return { deleteRemote: false }
  },
  computed: {
    title() {
      if (this.error) return this.$t('Error')
      if (this.action === 'delete') return this.$t('DeleteGatherAccountTitle')
      if (this.action === 'delete_remote') return this.$t('DeleteRemoteAccount')
      return this.$t('AddAccountAfterChangingPassword')
    },
    danger() {
      return this.action === 'delete' || this.action === 'delete_remote'
    },
    canDeleteRemote() {
      return (
        !this.error &&
        this.action === 'delete' &&
        this.row.present &&
        this.row.remote_present &&
        !this.$store.getters.currentOrgIsRoot &&
        this.$hasPerm('accounts.remove_account')
      )
    }
  }
}
</script>

<style scoped lang="scss">
.discovery-action {
  display: grid;
  gap: 16px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;

  p,
  dl,
  dd {
    margin: 0;
  }

  dl {
    display: grid;
    grid-template-columns: fit-content(38%) minmax(0, 1fr);
    align-items: baseline;
    gap: 8px 20px;
    padding: 12px 14px;
    background: var(--el-fill-color-light);
    border-radius: var(--list-corner-radius, 4px);
  }

  dt {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--el-text-color-secondary);
  }

  dd {
    color: var(--el-text-color-primary);
    font-weight: 500;
  }

  .svg-icon {
    flex: none;
    font-size: 14px;
  }

  .el-checkbox {
    height: auto;
    white-space: normal;
  }
}

.discovery-error {
  display: flex;
  gap: 8px;
  white-space: pre-wrap;

  .svg-icon {
    margin-top: 3px;
    color: var(--el-color-danger);
  }
}

.discovery-warning {
  color: var(--el-color-danger);
}
</style>
