<template>
  <div class="edit-container" style="min-height: 20px" @click.stop="!showEditButton && editCell()">
    <el-input
      v-if="inEditMode"
      ref="inputRef"
      v-model="value"
      class="editInput jms-input-spacing"
      size="small"
      @blur="onInputEnter"
      @keydown.enter="!$event.isComposing && onInputEnter()"
      @keydown.esc.stop.prevent="cancelEdit"
    />
    <CellActions
      v-else-if="showEditButton"
      :value="iCellValue"
      :actions="editActions"
      :copy="col.prop === 'name' && !!iCellValue"
    />
    <span v-else class="cellValue">{{ iCellValue }}</span>
  </div>
</template>

<script>
import CellActions from '../CellActions.vue'
import BaseFormatter from './base.vue'

export default {
  name: 'EditableInputFormatter',
  handlesCellActions: true,
  components: { CellActions },
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          trigger: 'click',
          onEnter: ({ row, col, oldValue, newValue }) => {
            // const prop = col.prop
            // this.$log.debug(`Set value ${oldValue} => ${newValue}`)
            //  = newValue
            console.log('onEnter', row, col, oldValue, newValue)
          }
        }
      }
    }
  },
  data() {
    return {
      inEditMode: false,
      value: '',
      originalValue: '',
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    showEditButton() {
      return this.formatterArgs.canEdit && this.formatterArgs.showEditBtn
    },
    editActions() {
      return [
        {
          name: 'edit',
          icon: 'action-edit',
          class: 'is-edit',
          title: this.$t('Edit'),
          callback: this.editCell
        }
      ]
    },
    iCellValue() {
      if (Array.isArray(this.cellValue)) {
        if (this.cellValue.length === 0) {
          return ''
        }
        return this.cellValue.map((v) => this.getCellValue(v)).join(', ')
      }
      return this.getCellValue(this.cellValue)
    }
  },
  watch: {
    cellValue: {
      immediate: true,
      handler(newVal) {
        const valueIsString = typeof newVal === 'string'
        this.value = valueIsString ? newVal || '' : newVal ? JSON.stringify(newVal) : ''
      }
    }
  },
  methods: {
    editCell() {
      if (this.formatterArgs.canEdit && !this.inEditMode) {
        this.originalValue = this.value
        this.inEditMode = true
        this.$nextTick(() => {
          this.$refs.inputRef.focus()
        })
      }
    },
    getCellValue(val) {
      if (typeof this.formatterArgs.getDisplayValue === 'function') {
        const displayValue = this.formatterArgs.getDisplayValue({
          row: this.row,
          col: this.col,
          cellValue: val
        })
        return displayValue === undefined ? val : displayValue
      }
      let v = ''
      if (val && typeof val === 'object') {
        v = val['name'] || val['display_name'] || JSON.stringify(val)
      }
      return v || val
    },
    cancelEdit() {
      this.inEditMode = false
      this.value = this.originalValue
    },
    onInputEnter() {
      // Closing the input can also fire blur after Escape or Enter.
      if (!this.inEditMode) return
      this.inEditMode = false
      let validValue = this.value
      try {
        validValue = JSON.parse(validValue)
      } catch (e) {
        // pass
      }
      this.formatterArgs.onEnter({
        row: this.row,
        col: this.col,
        oldValue: this.cellValue,
        newValue: validValue
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.editInput :deep(.el-input__inner) {
  line-height: 12px;
  border: unset;
  height: 28px;
}

.editInput {
  --jms-input-padding-block: 2px;
  --jms-input-padding-inline: 2px;

  padding: -6px;
}

.edit-container {
  display: flex;
  flex-wrap: nowrap;

  .cellValue {
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
}
</style>
