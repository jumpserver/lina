<template>
  <ResourceSelect
    ref="picker"
    :value="selectedIds"
    url="/api/v1/users/users/"
    :resource-name="$t('Users')"
    :query-params="{ oid: 'ROOT' }"
    :columns-show="{ min: ['name'], default: ['name', 'username', 'email'] }"
    :columns-meta="{ name: { formatter: null } }"
    :disabled="saving"
    :dialog-props="dialogProps"
    :before-confirm="beforeConfirm"
    summary-count-only
  >
    <template #trigger="{ open }">
      <slot name="trigger" :open="open" />
    </template>
    <template v-if="groupCount" #header-extra>
      <p class="subscription-recipient-dialog__note">
        {{ $t('SubscriptionSettings.GroupRecipientsHelp') }}
      </p>
    </template>
  </ResourceSelect>
</template>

<script>
import { markRaw } from 'vue'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect/index.vue'
import { normalizeResourceValue } from '@/components/Form/FormFields/resourceSelectSummary'
import inputModality from '@/components/Settings/inputModality'
import SettingsSelect from '@/components/Settings/SettingsSelect.vue'
import '@/components/Settings/controlStyles.scss'

export default {
  name: 'SubscriptionRecipientDialog',
  components: { ResourceSelect },
  mixins: [inputModality],
  props: {
    title: { type: String, required: true },
    selectedUsers: { type: Array, default: () => [] },
    recipients: { type: Array, default: () => [] },
    groupCount: { type: Number, default: 0 },
    saving: { type: Boolean, default: false },
    beforeConfirm: { type: Function, required: true }
  },
  computed: {
    selectedIds() {
      // The API's recipients include indirect group members. Only direct users are editable here.
      return normalizeResourceValue(this.selectedUsers, 'id')
    },
    dialogProps() {
      return {
        title: this.title,
        selectedResources: this.recipients,
        unsavedChangesMessage: this.$t('SubscriptionSettings.SaveRecipientsPrompt'),
        pagerCount: this.$store.getters.isMobile ? 5 : 7,
        pageSizeSelect: markRaw(SettingsSelect),
        class: [
          'settings-dialog settings-dialog--contained subscription-recipient-dialog',
          { 'settings-dialog--pointer': this.pointerInteraction }
        ]
      }
    }
  },
  deactivated() {
    this.$refs.picker?.closeDialog()
  }
}
</script>

<style lang="scss">
.el-dialog.dialog.subscription-recipient-dialog {
  overflow: hidden;
  border-radius: 8px;
  box-shadow: var(--el-box-shadow-light);

  .header-action,
  .dialog-cancel-action {
    --settings-action-font-weight: 400;
  }

  .resourceSelectMoreActions .action-label {
    font-weight: 300;
  }

  > .el-dialog__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }

  .resource-select-dialog__tab-label > :first-child {
    font-weight: 700;
  }

  .el-table-column--selection .el-checkbox__inner {
    border-radius: var(--list-corner-radius, 4px) !important;
  }

  td.el-table-column--selection .el-checkbox,
  td.resource-select-action-column .table-action-btn {
    position: static;

    // The positioned table cell bounds the control's hit area.
    &::after {
      position: absolute;
      inset: 0;
      content: '';
    }
  }

  .subscription-recipient-dialog__note {
    margin: 4px 0 0;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    line-height: 1.5;
  }

  .el-data-table .el-pagination.is-background {
    --table-pagination-control-height: 26px;

    .el-pagination__sizes .el-select {
      width: 92px;
    }

    .settings-select .el-select__wrapper {
      --settings-control-active-overlay: none;
      background-color: var(--el-bg-color, #fff);

      &:not(.is-disabled):hover {
        border-color: var(--el-color-primary);
        box-shadow: none;
      }
    }

    .el-pager li,
    .btn-prev,
    .btn-next {
      box-sizing: border-box;
      flex: none;
      width: var(--table-pagination-control-height);
      min-width: var(--table-pagination-control-height);
      height: var(--table-pagination-control-height);
      border-radius: var(--list-corner-radius, 4px);
    }

    .el-pager li.number {
      width: max-content;
      padding-inline: 5px;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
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

      .btn-prev,
      .btn-next {
        margin-inline: 0;
      }
    }
  }

  @media (max-width: 400px) {
    .el-data-table .el-pagination {
      grid-template-columns: minmax(0, 1fr) auto auto auto;
      padding-inline: 0;

      .el-pagination__total {
        grid-area: 1 / 1;
      }

      .el-pagination__sizes {
        grid-area: 1 / 2;
      }

      .btn-prev {
        grid-area: 1 / 3;
      }

      .btn-next {
        grid-area: 1 / 4;
      }

      .el-pager {
        grid-area: 2 / 1 / 3 / -1;
        flex-wrap: wrap;
        justify-content: center;
        max-width: 100%;
      }
    }
  }
}
</style>
