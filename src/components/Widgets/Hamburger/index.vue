<template>
  <button
    type="button"
    :aria-expanded="isActive"
    :aria-label="$t(isActive ? 'CollapseSidebar' : 'ExpandSidebar')"
    @click="toggleClick"
  >
    <svg-icon :class="{ 'is-active': isActive }" class="hamburger" icon-class="arrow-to-left" />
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
  display: inline-block;
  vertical-align: middle;
  font-size: 13px;
  color: inherit;
}

.hamburger.is-active {
  transform: rotate(180deg);
}
</style>
