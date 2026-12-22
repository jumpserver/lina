<template>
  <div>
    <ExportDialog
      v-bind="{ ...$attrs, ...exportOptions }"
      ref="exportDialog"
      :selected-rows="selectedRows"
    />
    <ImportDialog
      v-bind="{ ...$attrs, ...importOptions }"
      ref="importDialog"
      :selected-rows="selectedRows"
    />
  </div>
</template>

<script>
import ExportDialog from './ExportDialog.vue'
import ImportDialog from './ImportDialog.vue'

export default {
  name: 'ImExportDialog',
  components: {
    ExportDialog,
    ImportDialog
  },
  props: {
    selectedRows: {
      type: Array,
      default: () => []
    },
    exportOptions: {
      type: Object,
      default: () => ({})
    },
    importOptions: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {}
  },
  methods: {
    // 由所属表格直接调用，不走全局事件总线：keep-alive 缓存的其他页面
    // 也挂着导入/导出弹窗，广播事件会让它们一起弹出。
    openExport(selectedRows) {
      this.$refs.exportDialog?.showExportDialog(selectedRows)
    },
    openImport() {
      this.$refs.importDialog?.open()
    }
  }
}
</script>
