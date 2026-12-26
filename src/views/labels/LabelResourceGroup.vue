<template>
  <section class="resource-group" :aria-label="group.name">
    <LabelResourceOptions
      v-for="side in sides"
      :key="side"
      :selected="side === 'selected'"
      :label-id="labelId"
      :group="group"
      :disabled="disabled"
      :pending="batch === (side === 'selected' ? 'clear' : 'select')"
      @bulk="$emit('bulk', $event)"
      @toggle="$emit('toggle', $event)"
      @focus-search="$emit('focus-search')"
    />
  </section>
</template>

<script>
import LabelResourceOptions from './LabelResourceOptions.vue'

export default {
  name: 'LabelResourceGroup',
  components: { LabelResourceOptions },
  props: {
    labelId: { type: String, required: true },
    group: { type: Object, required: true },
    batch: { type: String, default: null },
    disabled: Boolean
  },
  emits: ['toggle', 'focus-search', 'bulk'],
  computed: {
    sides() {
      // A delete-only role can restore removals before confirming.
      const { canAssign, original, selected } = this.group
      const available = canAssign || original.size > selected.size
      return available ? ['available', 'selected'] : ['selected']
    }
  }
}
</script>

<style lang="scss" scoped>
.resource-group {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  height: 100%;
  gap: 12px;

  @media (max-width: 460px) {
    gap: 8px;
  }
}
</style>
