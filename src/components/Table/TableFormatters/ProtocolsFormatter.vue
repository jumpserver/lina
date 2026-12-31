<template>
  <span class="protocol-cell cell-tag-strip">
    <el-tag
      v-for="(p, index) of tags"
      :key="p.name + '/' + p.port"
      :type="getTagType(index)"
      size="small"
    >
      {{ p.name }}/{{ p.port }}
    </el-tag>
  </span>
</template>

<script>
import BaseFormatter from './base.vue'

export default {
  name: 'ProtocolsFormatter',
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {}
      }
    }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs || {}),
      types: ['primary', 'success', 'info', 'warning']
    }
  },
  computed: {
    tags() {
      return this.formatterArgs.getTags?.(this.cellValue || [], this.row) ?? this.cellValue
    }
  },
  methods: {
    getTagType(index) {
      return this.types[index % this.types.length]
    }
  }
}
</script>

<style lang="scss" scoped>
.protocol-cell {
  gap: 2px;
}
</style>
