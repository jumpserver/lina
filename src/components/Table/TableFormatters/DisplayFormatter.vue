<template>
  <StatusLabel v-if="formatterArgs.statusLabel && cellValue" :status="cellValue">
    {{ value }}
  </StatusLabel>
  <span v-else-if="status.icon" :class="status.classes">
    <StatusIcon :icon="status.icon" />
    {{ value }}
  </span>
  <span v-else :class="status.classes">{{ value }}</span>
</template>

<script setup>
import StatusLabel from './StatusLabel.vue'
import StatusIcon from './StatusIcon.vue'
</script>

<script>
import BaseFormatter from './base.vue'
import { splitStatusClasses } from './StatusIcon.vue'
export default {
  name: 'DisplayFormatter',
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    value() {
      const displayKey = this.formatterArgs.displayKey || this.col.prop + '_display'
      let value = this.row[displayKey]
      if (value === undefined) {
        value = this.row[this.col.prop]
      }
      return value
    },
    status() {
      const classes = this.formatterArgs.classChoices?.[this.cellValue]
      return classes ? splitStatusClasses(classes) : {}
    }
  },
  methods: {}
}
</script>

<style scoped></style>
