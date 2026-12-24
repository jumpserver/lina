<template>
  <el-button
    ref="deleteButton"
    class="table-first-action"
    :circle="formatterArgs.compact"
    :class="{ 'is-compact': formatterArgs.compact }"
    :disabled="iDisabled"
    v-button-tooltip="$t('Remove')"
    :aria-label="$t('Remove')"
    size="small"
    type="danger"
    @click="onDelete(col, row, cellValue, reload)"
  >
    <svg-icon icon-class="action-minus" />
  </el-button>
</template>

<script>
import BaseFormatter from './base.vue'

export default {
  name: 'DeleteActionFormatter',
  extends: BaseFormatter,
  data() {
    const formatterArgs = Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    return {
      formatterArgs: formatterArgs
    }
  },
  computed: {
    iDisabled() {
      // 禁用
      if (this.formatterArgs.disabled !== undefined) {
        return this.formatterArgs.disabled
      }
      return this.disabled() || this.$store.getters.currentOrgIsRoot
    }
  },
  methods: {
    defaultOnDelete(col, row, cellValue, reload) {
      const url = col.deleteUrl + cellValue
      this.$axios
        .delete(url)
        .then((res) => {
          this.$message.success(this.$tc('DeleteSuccessMsg'))
          reload()
        })
        .catch((error) => {
          this.$message.error(this.$tc('DeleteErrorMsg') + ' ' + error)
        })
    },
    onDelete(col, row, cellValue, reload) {
      if (col.onDelete && typeof col.onDelete === 'function') {
        col.onDelete(col, row, cellValue, reload)
      } else {
        this.defaultOnDelete(col, row, cellValue, reload)
      }
    },
    disabled() {
      if (this.col.objects === 'all') {
        return false
      }
      const objectIds = this.col.objects.map((i) => i.id)
      return objectIds.indexOf(this.cellValue) === -1
    }
  }
}
</script>

<style scoped>
.el-button.is-compact {
  width: 30px;
  min-width: 30px;
  padding: 0;
}
</style>
