<template>
  <button
    type="button"
    :aria-expanded="isActive"
    :aria-label="$t(isActive ? 'CollapseSidebar' : 'ExpandSidebar')"
    @click="toggleClick"
  >
    <svg-icon class="hamburger" icon-class="hamburger" />
  </button>
</template>

<script>
export default {
  name: 'Hamburger',
  props: {
    isActive: {
      type: Boolean,
      default: false
    }
  },
  methods: {
    toggleClick() {
      this.$emit('toggleClick')
    }
  }
}
</script>

<style lang="scss" scoped>
.hamburger {
  display: block;
  font-size: 16px;
  color: inherit;
}
</style>
