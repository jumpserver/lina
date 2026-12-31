<template>
  <LabelPicker
    :selected="selected"
    :pending-groups="pendingGroups"
    :visible="visible"
    @toggle="toggleLabel"
  />
</template>

<script>
import LabelPicker from '../../LabelPicker'
import { labelsForKey } from '../../labelSelector'
import { searchScope } from '../../searchScope'

export default {
  name: 'LabelSearch',
  components: { LabelPicker },
  emits: ['update:modelValue'],
  props: {
    modelValue: { type: Array, default: () => [] },
    visible: Boolean
  },
  data() {
    return { pendingGroups: new Set() }
  },
  computed: {
    selected() {
      return this.modelValue.map(([name, value, color]) => ({ name, value, color }))
    },
    cacheKey() {
      return searchScope(this.$route, this.$store.getters)
    }
  },
  methods: {
    isSelected(key, value) {
      return this.modelValue.some(([name, item]) => name === key && item === value)
    },
    async toggleLabel({ name, value, color }) {
      if (this.pendingGroups.has(name)) return
      if (value === '*' || !this.isSelected(name, '*')) {
        this.toggleSelection(name, value, color)
        return
      }
      // An entire key may span pages. Resolve even the hidden values
      // before deselecting a single row, without modifying the search results.
      const key = this.cacheKey
      this.pendingGroups.add(name)
      try {
        const labels = await labelsForKey(this.$axios, key, name)
        if (!this.isSelected(name, '*') || this.cacheKey !== key) return
        this.$emit('update:modelValue', [
          ...this.modelValue.filter(([item]) => item !== name),
          ...labels
            .filter((label) => label.value !== value && label.value !== '*')
            .map((label) => [name, label.value, label.color])
        ])
      } catch {
        this.$message.warning(this.$t('LoadFailed'))
      } finally {
        this.pendingGroups.delete(name)
      }
    },
    toggleSelection(key, value, color) {
      if (!key || value === '' || value == null) {
        return
      }

      const next = this.modelValue.filter(
        ([name, item]) => name !== key || (value !== '*' && item !== '*' && item !== value)
      )
      if (!this.isSelected(key, value)) next.push([key, value, color])
      this.$emit('update:modelValue', next)
    }
  }
}
</script>
