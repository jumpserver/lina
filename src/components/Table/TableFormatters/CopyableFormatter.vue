<template>
  <span v-if="isId && (cellValue == null || cellValue === '' || cellValue === '-')">-</span>
  <CellActions v-else-if="isId" :key="row.id" class="id-copy" :value="cellValue" copy />
  <span v-else class="copyable">
    <span class="copyable__text">{{ formatterArgs.shadow ? '******' : cellValue }}</span>
    <CopyButton :key="row.id" cell class="copy" :value="getCopyText" />
  </span>
</template>

<script>
import CellActions from '../CellActions.vue'
import BaseFormatter from './base.vue'

export default {
  name: 'CopyableFormatter',
  handlesCellActions: true,
  extends: BaseFormatter,
  components: { CellActions },
  computed: {
    isId() {
      if (this.formatterArgs.shadow || this.formatterArgs.getText) return false
      return this.col.prop === 'id' || this.col.prop?.endsWith('_id')
    },
    formatterArgs() {
      return this.col.formatterArgs || {}
    },
    getCopyText() {
      const { cellValue, row } = this
      const { getText } = this.formatterArgs
      return getText ? () => getText({ cellValue, row }) : cellValue
    }
  }
}
</script>

<style lang="scss" scoped>
.copyable {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}

.copyable__text {
  margin-inline-end: auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
