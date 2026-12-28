<template>
  <section class="resource-group" :style="columns" :aria-label="group.name">
    <LabelResourceOptions
      v-for="side in sides"
      :key="side"
      v-show="side !== hiddenSide"
      ref="panes"
      :selected="side === 'selected'"
      :label-id="labelId"
      :group="group"
      :disabled="disabled"
      :pending="batch === (side === 'selected' ? 'clear' : 'select')"
      @bulk="$emit('bulk', $event)"
      @toggle="toggle"
      @focus-search="$emit('focus-search')"
    />
    <LabelResourceDivider
      v-if="sides.length === 2"
      v-model="split"
      v-model:edge-inset="edgeInset"
      :inert="disabled"
      @change="updateSearchSide"
    />
  </section>
</template>

<script>
import LabelResourceDivider from './LabelResourceDivider.vue'
import LabelResourceOptions from './LabelResourceOptions.vue'
import { hasAvailableResources } from './resourceBindings'

export default {
  name: 'LabelResourceGroup',
  components: { LabelResourceDivider, LabelResourceOptions },
  props: {
    labelId: { type: String, required: true },
    group: { type: Object, required: true },
    batch: { type: String, default: null },
    disabled: Boolean
  },
  emits: ['toggle', 'focus-search', 'bulk', 'search-side'],
  data() {
    return { split: 50, edgeInset: 0, originalSearchSide: null }
  },
  computed: {
    sides() {
      return hasAvailableResources(this.group) ? ['available', 'selected'] : ['selected']
    },
    hiddenSide() {
      if (this.sides.length === 1) return null
      if (this.split === 0) return 'available'
      return this.split === 100 ? 'selected' : null
    },
    columns() {
      if (this.sides.length === 1) return
      if (this.hiddenSide) return { '--edge-inset': this.edgeInset + 'px' }
      return {
        gridTemplateColumns: `minmax(0, ${this.split}fr) var(--resource-column-gap) minmax(0, ${100 - this.split}fr)`
      }
    }
  },
  methods: {
    updateSearchSide(split) {
      if (split === 50) {
        if (this.originalSearchSide) this.$emit('search-side', this.originalSearchSide)
        this.originalSearchSide = null
        return
      }
      this.originalSearchSide ??= this.group.searchSide
      this.$emit('search-side', split > 50 ? 'available' : 'selected')
    },
    async toggle(move) {
      this.$emit('toggle', move)
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      // Restoring a removal can mount or unmount the entire available pane.
      await this.$nextTick()
      if (this.hiddenSide === (move.wasSelected ? 'available' : 'selected')) return
      const target = this.$refs.panes?.find((pane) => pane.selected !== move.wasSelected)
      target?.showArrival(move.item.id)
    }
  }
}
</script>

<style lang="scss" scoped>
.resource-group {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 100%;

  .is-selected {
    margin-inline-start: var(--edge-inset, 0);
  }
  .is-available {
    margin-inline-end: var(--edge-inset, 0);
  }
}
</style>
