<template>
  <el-tooltip v-if="source" :content="$t('OpsVariableSet.ProvidedByHelp')" placement="top">
    <el-tag class="provided-by-tag" size="small" type="info" disable-transitions>
      {{ $t('OpsVariableSet.ProvidedBy', { name: source }) }}
    </el-tag>
  </el-tooltip>
</template>

<script>
// Marks a parameter whose value a bound variable set also provides: the variable set
// value is used when the parameter is left empty.
export default {
  name: 'ProvidedByTag',
  props: {
    name: { type: String, default: '' },
    // Variable names (without jms_) -> variable set name.
    providedBy: { type: Object, default: () => ({}) }
  },
  computed: {
    source() {
      const name = String(this.name || '')
      const key = name.startsWith('jms_') ? name.slice(4) : name
      return this.providedBy?.[key] || ''
    }
  }
}
</script>

<style lang="scss" scoped>
.provided-by-tag {
  margin-left: 6px;
}
</style>
