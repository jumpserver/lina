<template>
  <component
    :is="canEdit ? 'button' : 'div'"
    class="label-container"
    :type="canEdit ? 'button' : undefined"
    :aria-label="canEdit ? $t('BindLabel') : undefined"
    :aria-haspopup="canEdit ? 'dialog' : undefined"
    @focus="onCellFocus"
    @click="openEditDialog"
  >
    <span class="label-formatter-col">
      <span v-if="!iLabels.length" class="label-empty">-</span>
      <span v-else ref="labelWrapper" class="label-wrapper">
        <ILabel
          v-for="label of iLabels"
          :key="label.id || labelIdentity(label)"
          :el="formatterArgs.config"
          :label="label"
          class="tag-formatter"
        />
      </span>
    </span>
    <svg-icon
      v-if="canEdit"
      class="label-container__edit"
      icon-class="action-edit"
      aria-hidden="true"
    />
  </component>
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
import LabelBindingDialog from '../LabelPicker/BindingDialog.vue'
import { labelIdentity } from '../labelSelector'
import { updateCellOverflow } from '../AutoDataTable/cell-overflow'
import BaseFormatter from './base.vue'
import { getDisplayValue } from './displayValue'

export default {
  name: 'LabelsFormatter',
  components: { ILabel, LabelBindingDialog },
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
    openEditDialog(event) {
      if (!this.canEdit) return
      event.stopPropagation()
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
button.label-container {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  padding: 0;
  border: 0;
  background: transparent;
  text-align: inherit;
  font: inherit;
  color: inherit;
  cursor: pointer;

  // Element Plus positions each td. Extend the button into its padding
  // without covering the scrollable pills or their tooltips.
  &::before {
    position: absolute;
    inset: 0;
    content: '';
  }
  // Share the grid cell so the pencil never shifts the pills. Fade the
  // containing layer independently of the scrollable list's edge masks.
  .label-formatter-col,
  .label-container__edit {
    grid-area: 1 / 1;
  }
  .label-formatter-col {
    mask: linear-gradient(to right, transparent 18px, #000 42px) var(--label-fade-position, right) /
      calc(100% + 42px) 100% no-repeat;
    transition: mask-position 150ms ease;
  }
  .label-container__edit {
    justify-self: start;
    position: relative;
    pointer-events: none;
    opacity: var(--label-edit-opacity, 0);
    color: var(--el-color-primary);
    font-size: 14px;
    transition: opacity 150ms ease;
  }

  @media (hover: hover) {
    &:hover {
      --label-edit-opacity: 1;
      --label-fade-position: left;
    }
  }
  &[data-shortcut-focus]:focus {
    outline: none;
  }
  &:focus-visible:not([data-shortcut-focus]) {
    outline-offset: -2px;
    --label-edit-opacity: 1;
    --label-fade-position: left;
  }

  @media (prefers-reduced-motion: reduce) {
    .label-formatter-col,
    .label-container__edit {
      transition: none;
    }
  }

  :deep(.resource-label) {
    cursor: pointer;
  }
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
  display: flex;
  align-items: center;
  width: 100%;
  height: 23px;
  min-width: 0;
  max-width: 100%;
  gap: 6px;
  overflow-x: auto;
  overflow-y: hidden;
  -ms-overflow-style: none;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }

  .tag-formatter {
    --label-max-width: 100%;
    flex: 0 0 auto;
    margin: 0;
  }
}

.label-empty {
  color: var(--el-text-color-placeholder);
}
</style>
