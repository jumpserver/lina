<template>
  <div :class="rootClass" :style="$attrs.style">
    <slot name="trigger" :open="openFromSummary">
      <ResourceSelectSummary
        :count-text="summaryCountText"
        :disabled="isDisabled"
        :has-more="summaryHasMore"
        :items="selectedSummaryItems"
        :selected-count="selectedValue.length"
        :count-only="summaryCountOnly"
        :text="placeholder || summaryText"
        @clear="clearSummaryResources"
        @click="openFromSummary"
        @load-more="loadNextSummaryBatch"
        @remove="removeSummaryResource"
      />
    </slot>

    <ResourceSelectDialog
      v-if="dialogVisible"
      :visible="dialogVisible"
      :page-size="pageSize"
      :initial-tab="initialTab"
      :node-filter="nodeFilter"
      :query-params="queryParams"
      :resource-name="resourceName"
      :selected-resources="getSelectedSummaryResources()"
      :can-select="canSelect"
      :columns="columns"
      :columns-meta="columnsMeta"
      :columns-show="columnsShow"
      :url="resourceUrl"
      :value="selectedValue"
      :value-key="valueKey"
      v-bind="dialogBindings"
      :close-on-confirm="false"
      @update:visible="!$event && handleCancel()"
      @cancel="handleCancel"
      @confirm="handleConfirm"
    >
      <template v-if="$slots['header-extra']" #header-extra>
        <slot name="header-extra" />
      </template>
    </ResourceSelectDialog>
  </div>
</template>

<script>
import ResourceSelectSummary from '../ResourceSelectSummary.vue'
import resourceSelectSummary, { normalizeResourceValue } from '../resourceSelectSummary'
import ResourceSelectDialog from './dialog.vue'

export default {
  name: 'ResourceSelect',
  components: { ResourceSelectDialog, ResourceSelectSummary },
  mixins: [resourceSelectSummary],
  inheritAttrs: false,
  props: {
    value: {
      type: [Array, String, Number, Object],
      default: undefined
    },
    modelValue: {
      type: [Array, String, Number, Object],
      default: undefined
    },
    url: {
      type: String,
      default: ''
    },
    ajax: {
      type: Object,
      default: () => ({})
    },
    resourceName: {
      type: String,
      default: ''
    },
    placeholder: {
      type: String,
      default: ''
    },
    valueKey: {
      type: String,
      default: 'id'
    },
    queryParams: {
      type: [Object, Function],
      default: () => ({})
    },
    nodeFilter: {
      type: [Boolean, Object],
      default: false
    },
    canSelect: {
      type: Function,
      default: () => true
    },
    columnsMeta: {
      type: Object,
      default: () => ({})
    },
    columns: {
      type: Array,
      default: () => []
    },
    columnsShow: {
      type: Object,
      default: () => ({})
    },
    pageSize: {
      type: Number,
      default: 10
    },
    dialogProps: {
      type: Object,
      default: () => ({})
    },
    beforeConfirm: Function,
    disabled: {
      type: [Boolean, Function],
      default: false
    }
  },
  emits: ['input', 'change', 'update:modelValue', 'update:model-value'],
  data() {
    return {
      dialogVisible: false,
      confirming: false,
      initialTab: 'available',
      selectedValue: normalizeResourceValue(
        this.modelValue !== undefined ? this.modelValue : this.value,
        this.valueKey
      )
    }
  },
  computed: {
    externalValue() {
      return this.modelValue !== undefined ? this.modelValue : this.value
    },
    isDisabled() {
      return typeof this.disabled === 'function' ? this.disabled() : this.disabled
    },
    resourceUrl() {
      return this.url || this.ajax?.url || ''
    },
    dialogBindings() {
      return this.confirming
        ? { ...this.dialogProps, disabledStatus: true, showClose: false, closeOnPressEscape: false }
        : this.dialogProps
    },
    rootClass() {
      return ['resource-select', this.$attrs.class]
    }
  },
  watch: {
    externalValue: {
      deep: true,
      handler(value) {
        this.syncSelectedValue(value)
      }
    }
  },
  methods: {
    openFromSummary() {
      this.openDialog(this.selectedValue.length ? 'selected' : 'available')
    },
    openDialog(tab = 'available') {
      if (!this.isDisabled && this.resourceUrl) {
        this.initialTab = tab
        this.dialogVisible = true
      }
    },
    async handleConfirm(value, resources) {
      if (this.confirming) return
      if (this.beforeConfirm) {
        this.confirming = true
        try {
          if ((await this.beforeConfirm(value, resources)) === false) return
        } finally {
          this.confirming = false
        }
      }
      this.cacheSummaryResources(resources)
      this.updateSelectedValue(value)
      this.closeDialog()
    },
    handleCancel() {
      if (!this.confirming) this.closeDialog()
    },
    closeDialog() {
      this.dialogVisible = false
    },
    getSelectedValue() {
      return [...this.selectedValue]
    }
  }
}
</script>

<style lang="scss" scoped>
.resource-select {
  width: 100%;
  min-width: 0;
}
</style>
