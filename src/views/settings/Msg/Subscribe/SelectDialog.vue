<template>
  <ResourceSelectDialog
    v-if="visible"
    class="settings-dialog settings-dialog--contained subscription-recipient-dialog"
    :class="{
      'settings-dialog--pointer': pointerInteraction,
      'subscription-recipient-dialog--compact': selectedIds.length > 0 && selectedIds.length <= 3
    }"
    :visible="visible"
    :title="title || $t('SelectRecipients')"
    :resource-name="$t('Users')"
    url="/api/v1/users/users/"
    :query-params="{ oid: 'ROOT' }"
    :columns-show="{ min: ['name'], default: ['name', 'username', 'email'] }"
    :columns-meta="{ name: { formatter: null } }"
    :selected-resources="recipients"
    :value="selectedIds"
    :initial-tab="selectedIds.length ? 'selected' : 'available'"
    :close-on-confirm="false"
    :disabled-status="saving"
    :show-close="!saving"
    :close-on-press-escape="!saving"
    @update:visible="onVisibilityChange"
    @confirm="onConfirm"
  >
    <template v-if="groupCount" #header-extra>
      <p class="subscription-recipient-dialog__note">
        {{ $t('SubscriptionSettings.GroupRecipientsHelp') }}
      </p>
    </template>
  </ResourceSelectDialog>
</template>

<script>
import ResourceSelectDialog from '@/components/Form/FormFields/ResourceSelect/dialog.vue'
import { normalizeResourceValue } from '@/components/Form/FormFields/resourceSelectSummary'
import inputModality from '@/components/Settings/inputModality'
import '@/components/Settings/controlStyles.scss'

export default {
  name: 'SubscriptionRecipientDialog',
  components: { ResourceSelectDialog },
  mixins: [inputModality],
  props: {
    visible: { type: Boolean, default: false },
    title: { type: String, default: '' },
    selectedUsers: { type: Array, default: () => [] },
    recipients: { type: Array, default: () => [] },
    groupCount: { type: Number, default: 0 },
    saving: { type: Boolean, default: false }
  },
  emits: ['submit', 'update:visible'],
  computed: {
    selectedIds() {
      // The API's recipients include indirect group members. Only direct users are editable here.
      return normalizeResourceValue(this.selectedUsers, 'id')
    }
  },
  methods: {
    onConfirm(ids) {
      if (!this.saving) this.$emit('submit', ids)
    },
    onVisibilityChange(visible) {
      if (!this.saving) this.$emit('update:visible', visible)
    }
  }
}
</script>

<style lang="scss">
.el-dialog.dialog.subscription-recipient-dialog {
  overflow: hidden;
  border-radius: 8px;
  box-shadow: var(--el-box-shadow-light);

  @media (min-width: 601px) {
    &.subscription-recipient-dialog--compact {
      --resource-select-dialog-max-height: min(460px, 88vh);
    }
  }

  > .el-dialog__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }

  .subscription-recipient-dialog__note {
    margin: 4px 0 0;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    line-height: 1.5;
  }

  @media (max-width: 600px), (max-height: 560px) {
    .resource-select-dialog__panel {
      padding-inline: 12px;
      overflow: auto;
      overscroll-behavior: contain;
    }

    .list-table .table-content {
      flex-shrink: 0;
      min-height: 220px;
    }

    .resource-select-dialog__tabs {
      height: auto;
      padding-inline: 4px;
    }

    .resource-select-dialog__tab {
      flex: 1;
      justify-content: center;
      min-width: 0;
      height: auto;
      padding-inline: 6px;
      white-space: normal;
    }

    .resource-select-dialog__tab-label {
      min-height: 40px;
      padding-block: 4px;
      line-height: 1.3;
    }
  }

  @media (max-width: 480px) {
    .el-data-table .el-pagination {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 6px 2px;
      padding: 0 8px 12px;

      .el-pagination__total {
        grid-area: 1 / 1 / 2 / 3;
      }

      .el-pagination__sizes {
        grid-area: 1 / 2 / 2 / 4;
        justify-self: end;
      }

      .el-pager {
        justify-self: center;
      }

      .btn-prev,
      .el-pager,
      .btn-next {
        grid-row: 2;
      }

      .el-pager li {
        min-width: 22px;
        margin-inline: 1px;
      }
    }
  }
}
</style>
