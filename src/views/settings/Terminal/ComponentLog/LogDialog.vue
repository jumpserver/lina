<template>
  <SettingsListDialog
    ref="logs"
    class="component-log-dialog"
    visible
    remote-search
    width="1080px"
    max-height="800px"
    :title="$t('ComponentLogs.DialogTitle', { name })"
    :description="$t('ComponentLogs.DialogHelp')"
    :aria-label="name"
    :items="entries"
    :initial-query="initialSearch"
    :columns="columns"
    :messages="{ searchPlaceholder: $t('ComponentLogs.Search'), empty: $t('ComponentLogs.Empty') }"
    :loading="loading"
    :error="failed ? $t('ComponentLogs.Failed') : ''"
    @update:visible="onVisibleChange"
    @search-change="searchLogs"
    @refresh="refresh"
  >
    <template #toolbar-actions><LiveLogButton :filters="filters" /></template>
    <template #toolbar-extra>
      <DatetimeRangePicker v-bind="range" @date-change="selectDates" />
    </template>
    <template #cell-time="{ item }">
      <time class="component-log-dialog__time" :datetime="item.iso" :title="item.source">{{
        item.time
      }}</time>
    </template>
    <template #cell-message="{ item }">
      <LogMessage :text="item.message" :keyword="appliedSearch" />
    </template>
  </SettingsListDialog>
</template>

<script>
import DatetimeRangePicker from '@/components/Form/FormFields/DatetimeRangePicker.vue'
import { SettingsListDialog } from '@/components/Settings'
import LiveLogButton from './LiveLogButton.vue'
import LogMessage from './LogMessage.vue'
import { useLogQuery } from './useLogQuery'

export default {
  name: 'LogDialog',
  components: { DatetimeRangePicker, LiveLogButton, LogMessage, SettingsListDialog },
  props: {
    name: { type: String, required: true },
    componentType: { type: String, required: true },
    initialSearch: { type: String, required: true },
    initialRange: { type: Object, required: true }
  },
  emits: ['close'],
  setup(props) {
    return useLogQuery(props)
  },
  computed: {
    columns() {
      return [
        { key: 'time', label: this.$t('Time'), width: 190 },
        {
          key: 'message',
          label: this.$t('ComponentLogs.Message'),
          width: 'auto',
          mobileLabel: false
        }
      ]
    }
  },
  watch: {
    entries() {
      this.$refs.logs?.scrollToTop()
    }
  },
  mounted() {
    this.refresh()
  },
  methods: {
    onVisibleChange(visible) {
      if (!visible) this.$emit('close')
    }
  }
}
</script>

<style lang="scss">
.el-dialog.dialog.settings-dialog.component-log-dialog {
  height: min(78vh, 800px);
  height: min(78dvh, 800px);
  --settings-list-dialog-bottom-space: 22px;

  .settings-list {
    --settings-list-toolbar-height: 32px;
  }

  .settings-list__toolbar {
    flex: 0 1 568px;
  }

  .datepicker.el-date-editor {
    margin: 0;
    border-radius: var(--list-corner-radius, 4px);
  }

  .settings-list__viewport {
    max-height: none;
  }

  .settings-list__table {
    table-layout: fixed;

    th,
    td {
      padding: 9px 8px;
    }

    td {
      vertical-align: top;
    }

    .settings-list__row,
    .settings-list__row > td {
      border-block: none;
    }
  }

  .component-log-dialog__time {
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  @container settings-list (max-width: 720px) {
    .settings-list__toolbar {
      flex: 1 1 100%;
    }
  }

  @container settings-list (max-width: 510px) {
    .settings-list__toolbar {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;

      .el-input {
        width: 100%;
      }

      .datepicker.el-date-editor {
        grid-column: 1 / -1;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
      }
    }
    .settings-list__table td {
      padding: 6px 0;
    }
  }
}
</style>
