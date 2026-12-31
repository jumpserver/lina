<template>
  <Teleport v-if="target" defer :to="target">
    <slot />
  </Teleport>
  <slot v-else-if="inline" />
  <div v-else v-bind="$attrs">
    <FormGroupHeader
      :group="{ title, subgroup: true }"
      :line="false"
      :collapsed="!expanded"
      @toggle="expanded = !expanded"
    />
    <div v-show="expanded" class="target-variable-section__body">
      <slot />
    </div>
  </div>
</template>

<script>
import FormGroupHeader from '@/components/Form/FormGroupHeader/index.vue'

export default {
  name: 'TargetVariableSection',
  components: { FormGroupHeader },
  inheritAttrs: false,
  props: {
    target: { type: String, default: '' },
    title: { type: String, required: true },
    inline: Boolean,
    defaultExpanded: Boolean,
    hasValues: Boolean,
    invalid: Boolean
  },
  data() {
    return { expanded: this.defaultExpanded || this.hasValues || this.invalid }
  },
  watch: {
    hasValues(value) {
      if (value) this.expanded = true
    },
    invalid(value) {
      if (value) this.expanded = true
    }
  }
}
</script>

<style scoped>
.target-variable-section__body {
  padding-top: 6px;
}
</style>
