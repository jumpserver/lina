<template>
  <span :style="{ background: fill }" aria-hidden="true" />
</template>

<script>
import { labelPalette, labelsForKey } from '../labelSelector'
import { searchScope } from '../searchScope'

export default {
  name: 'LabelDot',
  props: { labelKey: String, color: String },
  data() {
    return { colors: [] }
  },
  computed: {
    fill() {
      return labelPalette(this.labelKey ? this.colors : [this.color])
    },
    cacheKey() {
      return searchScope(this.$route, this.$store.getters)
    }
  },
  watch: {
    labelKey: { immediate: true, handler: 'loadPalette' },
    cacheKey: 'loadPalette'
  },
  beforeUnmount() {
    this.request?.abort()
  },
  methods: {
    async loadPalette() {
      this.request?.abort()
      this.colors = []
      if (!this.labelKey) return
      const request = new AbortController()
      this.request = request
      try {
        const labels = await labelsForKey(this.$axios, this.cacheKey, this.labelKey, request.signal)
        if (!request.signal.aborted) this.colors = labels.map((item) => item.color)
      } catch {
        // A missing color must not change the actual filter.
      }
    }
  }
}
</script>
