<template>
  <CellActions class="label-container" :actions="editActions">
    <span class="label-formatter-col">
      <span v-if="!iLabels.length" class="label-empty">-</span>
      <span v-else ref="labelWrapper" class="label-wrapper cell-tag-strip">
        <ILabel
          v-for="label of iLabels"
          :key="label.id || labelIdentity(label)"
          :el="formatterArgs.config"
          :label="label"
          class="tag-formatter"
        />
      </span>
    </span>
  </CellActions>
  <LabelBindingDialog
    v-if="showDialog && canEdit"
    :key="editUrl"
    :url="editUrl"
    :labels="iLabels"
    :resource-name="resourceName"
    @close="showDialog = false"
    @saved="onSaved"
  />
</template>

<script>
import { markShortcutFocus } from '@/components/Settings/inputModality'
import ILabel from '@/components/Widgets/ILabel'
import CellActions from '../CellActions.vue'
import LabelBindingDialog from '../LabelPicker/BindingDialog.vue'
import { labelIdentity } from '../labelSelector'
import { updateCellOverflow } from '../AutoDataTable/cell-overflow'
import BaseFormatter from './base.vue'
import { getDisplayValue } from './displayValue'

export default {
  name: 'LabelsFormatter',
  handlesCellActions: true,
  components: { CellActions, ILabel, LabelBindingDialog },
  extends: BaseFormatter,
  emits: ['input', 'update:cellValue'],
  data() {
    return { iLabels: [], showDialog: false }
  },
  computed: {
    formatterArgs() {
      return { showEditBtn: true, ...this.formatterArgsDefault, ...this.col.formatterArgs }
    },
    canEdit() {
      return (
        this.formatterArgs.showEditBtn &&
        !this.$store.getters.currentOrgIsRoot &&
        !!(this.url && this.row.id)
      )
    },
    editActions() {
      if (!this.canEdit) return []
      return [
        {
          name: 'edit',
          icon: 'action-edit',
          title: this.$t('BindLabel'),
          class: 'is-edit',
          popup: 'dialog',
          onFocus: this.onCellFocus,
          callback: this.openEditDialog
        }
      ]
    },
    resourceName() {
      return getDisplayValue(
        this.row.name || this.row.display_name || this.row.hostname || this.row
      )
    },
    editUrl() {
      if (this.formatterArgs.getEditUrl) {
        return this.formatterArgs.getEditUrl({ row: this.row })
      }
      const path = new URL(this.url, location.origin).pathname.replace(/\/?$/, '/')
      return path + this.row.id + '/'
    }
  },
  watch: {
    cellValue: {
      immediate: true,
      deep: true,
      handler(value) {
        const labels = this.formatterArgs.getLabels ? this.formatterArgs.getLabels(value) : value
        this.iLabels = Array.isArray(labels) ? labels.filter(Boolean) : []
      }
    },
    editUrl() {
      this.showDialog = false
    }
  },
  methods: {
    labelIdentity,
    onCellFocus(event) {
      // Element Plus restores focus before the dialog finishes closing.
      if (this.showDialog) markShortcutFocus(event.currentTarget)
    },
    openEditDialog() {
      if (!this.canEdit) return
      this.showDialog = true
    },
    onSaved(labels) {
      this.iLabels = labels
      this.showDialog = false
      this.$emit('update:cellValue', labels)
      this.$emit('input', labels)
      this.$nextTick(() => {
        if (this.$refs.labelWrapper) updateCellOverflow(this.$refs.labelWrapper)
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.label-container {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  height: 23px;
  min-height: 23px;
  overflow: hidden;
  contain: inline-size;
}

.label-container :deep(.cell-actions__value) {
  flex: 1;
}

.label-formatter-col {
  display: block;
  position: relative;
  width: 100%;
  height: 23px;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.label-wrapper {
  gap: 6px;

  .tag-formatter {
    --label-max-width: 100%;
    margin: 0;
  }
}

.label-empty {
  color: var(--el-text-color-placeholder);
}
</style>
