<template>
  <div>
    <div class="right-side-actions right-side-item">
      <el-button
        v-if="showColumnSetting && !compactActions"
        :aria-label="$t('ListPreference')"
        :class="{ 'is-pointer-opened': columnSettingsByPointer }"
        aria-haspopup="dialog"
        class="action-item actionSetting"
        @focus="onColumnSettingsFocus"
        @click="openColumnSettings($event.currentTarget, $event.detail > 0)"
      >
        <component
          :is="tableTooltip || 'el-tooltip'"
          :disabled="$hideButtonTooltips"
          :content="$t('ListPreference')"
          :show-after="500"
          :hide-after="0"
          :enterable="false"
          :placement="tableTooltip ? 'bottom-end' : 'top'"
        >
          <span class="action-content"><svg-icon icon-class="list-settings" /></span>
        </component>
      </el-button>
      <ActionsGroup
        :actions="toolbarActions"
        :more-actions="menuActions"
        :more-action-btn="{
          name: 'list-tools-more',
          icon: 'action-more',
          type: '',
          plain: false,
          placement: 'bottom-end',
          ariaLabel: $t('More'),
          popperClass: 'list-tools-menu'
        }"
        :is-fa="true"
      />
    </div>
    <ImExportDialog
      v-bind="$attrs"
      v-if="dialogExportVisible"
      ref="imExportDialog"
      :export-options="iExportOptions"
      :import-options="iImportOptions"
      :selected-rows="selectedRows"
      @import-dialog-close="onImportDialogClose"
      @import-dialog-confirm="onImportDialogConfirm"
    />
  </div>
</template>

<script>
import ActionsGroup from '@/components/Common/ActionsGroup/index.vue'
import { assignIfNot } from '@/utils/common/index'
import ImExportDialog from './ImExportDialog.vue'
import { cleanActions } from './utils'

const defaultTrue = { type: [Boolean, Function, String], default: true }

export default {
  name: 'RightSide',
  inject: { tableTooltip: { default: null } },
  components: {
    ActionsGroup,
    ImExportDialog
  },
  props: {
    // Group import and export before moving other tools into More.
    compact: Boolean,
    // The most compact layout keeps Refresh and moves the rest into More.
    compactActions: {
      type: Array,
      default: null
    },
    tableUrl: {
      type: String,
      default: ''
    },
    hasExport: defaultTrue,
    exportOptions: {
      type: Object,
      default: () => ({})
    },
    handleExportClick: {
      type: Function,
      default: null
    },
    hasImport: defaultTrue,
    importOptions: {
      type: Object,
      default: () => ({})
    },
    handleImportClick: {
      type: Function,
      default: null
    },
    hasColumnSetting: defaultTrue,
    handleTableSettingClick: {
      type: Function,
      default: null
    },
    hasRefresh: defaultTrue,
    handleRefreshClick: {
      type: Function,
      default: null
    },
    selectedRows: {
      type: Array,
      default: () => []
    },
    reloadTable: {
      type: Function,
      default: () => {}
    },
    extraRightSideActions: {
      type: Array,
      default: () => []
    },
    canCreate: {
      type: [Boolean, Function, String],
      default: false
    },
    canBulkUpdate: {
      type: [Boolean, Function, String],
      default: false
    }
  },
  emits: ['importDialogClose'],
  data() {
    return {
      columnSettingsByPointer: false,
      dialogExportVisible: false
    }
  },
  computed: {
    showColumnSetting() {
      return typeof this.hasColumnSetting === 'function'
        ? this.hasColumnSetting({ selectedRows: this.selectedRows, reloadTable: this.reloadTable })
        : this.hasColumnSetting
    },
    defaultRightSideActions() {
      return [
        {
          name: 'actionImport',
          icon: 'list-upload',
          tip: this.$t('Import'),
          has: this.hasImport,
          callback: this.handleImportClick || this.defaultHandleImportClickFn
        },
        {
          name: 'actionExport',
          icon: 'list-download',
          tip: this.$t('Export'),
          has: this.hasExport,
          callback: this.handleExportClick || this.defaultHandleExportClickFn
        },
        {
          name: 'actionRefresh',
          icon: 'list-refresh',
          ariaLabel: this.$t('Refresh'),
          tip: this.$t('Refresh'),
          has: this.hasRefresh,
          callback: this.handleRefreshClick || this.defaultHandleRefreshClickFn
        }
      ]
    },
    availableActions() {
      const actions = [...this.defaultRightSideActions, ...this.extraRightSideActions]
      const params = {
        selectedRows: this.selectedRows,
        reloadTable: this.reloadTable
      }
      return cleanActions(actions, true, params).filter((item) => {
        if (typeof item.has === 'function') item.has = item.has()
        return item.has
      })
    },
    rightSideActions() {
      const available = this.availableActions
      if (!this.compact || this.compactActions) return available
      // Keep settings and refresh directly accessible. Reuse permission-aware callbacks
      // from the desktop actions, including the current selection and custom handlers.
      if (available[0]?.name !== 'actionImport' || available[1]?.name !== 'actionExport') {
        return available
      }
      return [
        {
          name: 'tableTools',
          icon: 'action-more',
          ariaLabel: this.$t('TableTools'),
          popperClass: 'table-action-dropdown',
          dropdown: available.slice(0, 2).map((item) => ({ ...item, title: item.tip, tip: '' }))
        },
        ...available.slice(2)
      ]
    },
    toolbarActions() {
      return this.compactActions
        ? this.rightSideActions.filter((action) => action.name === 'actionRefresh')
        : this.rightSideActions
    },
    menuActions() {
      if (!this.compactActions) return []
      const actions = [...this.compactActions]
      if (this.showColumnSetting) {
        actions.push({
          name: 'actionSetting',
          title: this.$t('ListPreference'),
          icon: 'list-settings',
          // Anchor to the persistent button, since the menu closes on selection.
          callback: () => this.openColumnSettings(this.$el.querySelector('button.list-tools-more'))
        })
      }
      for (const action of this.rightSideActions) {
        if (action.name !== 'actionRefresh') {
          actions.push({ ...action, title: action.title || action.tip, tip: '' })
        }
      }
      return actions
    },
    hasSelectedRows() {
      return this.selectedRows.length > 0
    },
    iImportOptions() {
      return assignIfNot(this.importOptions, {
        url: this.tableUrl,
        canImportCreate: this.canCreate,
        canImportUpdate: this.canBulkUpdate
      })
    },
    iExportOptions() {
      /**
       *  原本是使用 assignIfNot 此函数内部使用 partialRight, 该函数
       *  只在目标对象的属性未定义时才从源对象复制属性，如果目标对象已经有值，则保留原值
       *  那如果首次点击的树节点，那么此时 url 就会被确定，后续点击的树节点，那么 url 就将不会携带节点信息
       *
       */
      // return assignIfNot(this.exportOptions, { url: this.tableUrl })

      return {
        url: this.tableUrl,
        ...this.exportOptions
      }
    }
  },
  methods: {
    defaultHandleExportClickFn({ selectedRows }) {
      this.dialogExportVisible = true
      this.$nextTick(() => {
        this.$refs.imExportDialog?.openExport(selectedRows)
      })
    },
    onColumnSettingsFocus({ currentTarget, relatedTarget }) {
      // Keep the opening modality only when focus returns from this popover.
      const panel = document.getElementById(currentTarget.getAttribute('aria-controls'))
      if (!panel?.contains(relatedTarget)) this.columnSettingsByPointer = false
    },
    openColumnSettings(trigger, byPointer = false) {
      this.columnSettingsByPointer = byPointer
      if (this.handleTableSettingClick) {
        return this.handleTableSettingClick({
          selectedRows: this.selectedRows,
          reloadTable: this.reloadTable,
          trigger
        })
      }
      this.$eventBus.$emit('showColumnSettingPopover', {
        url: this.tableUrl,
        row: this.selectedRows,
        trigger,
        name: this.name
      })
    },
    defaultHandleImportClickFn() {
      this.dialogExportVisible = true
      this.$nextTick(() => {
        this.$refs.imExportDialog?.openImport()
      })
    },
    defaultHandleRefreshClickFn() {
      this.reloadTable()
    },
    handleTagSearch(val) {
      this.searchTable(val)
    },
    onImportDialogClose() {
      this.$emit('importDialogClose')
      setTimeout(() => {
        this.dialogExportVisible = false
      }, 100)
      this.reloadTable()
    },
    onImportDialogConfirm() {
      this.$emit('importDialogClose')
      setTimeout(() => {
        this.dialogExportVisible = false
      }, 100)
      this.reloadTable()
    }
  }
}
</script>

<style lang="scss" scoped>
.right-side-actions.right-side-item {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--data-actions-gap);
  height: var(--table-tool-size);
  line-height: var(--table-tool-size);

  .actionSetting {
    flex: none;

    &.is-pointer-opened:focus-visible {
      outline: 0;
    }

    &[aria-expanded='true'] :deep(.el-tooltip__trigger) {
      pointer-events: none;
    }
  }

  :deep(.layout) {
    display: flex;
    align-items: center;
  }

  :deep(.el-dropdown.list-tools-more) {
    height: var(--table-tool-size);
  }

  :deep(.action-item.el-button > span),
  :deep(.action-item.el-dropdown > .el-button > span),
  :deep(.action-item.el-dropdown .el-button-group .el-button > span) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    line-height: 1;
  }

  // 纯图标按钮：el-button 内部还隔着 el-tooltip__trigger 和一层 div，
  // 外层 button 的 flex 居中不会自动传导到图标；这里把中间链路都撑满并居中。
  :deep(.action-item .el-tooltip__trigger),
  :deep(.action-item .el-tooltip__trigger > div) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    line-height: 1;
  }

  // 无标题时那个空 <span> 仍带 DataActions 的 margin-left:3px，会把图标挤离中心。
  // 图标工具栏里标题恒为空，直接去掉该 span 及其 margin，图标即可真正居中。
  :deep(.action-item .pre-icon + span) {
    margin-left: 0;
  }

  :deep(.action-item .pre-icon + span:empty) {
    display: none;
  }
}

.table-action-right-side {
  display: flex;
  justify-content: center;
}
</style>

<style lang="scss">
.list-tools-menu.el-dropdown__popper.action-dropdown {
  .el-dropdown-menu__item {
    height: 36px;
    font-size: 13px;
    padding-inline: 14px;
  }

  .dropdown-item__suffix {
    margin-left: auto;
    color: var(--el-color-primary);
  }
}
</style>
