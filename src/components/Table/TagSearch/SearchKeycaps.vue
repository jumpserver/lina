<template>
  <span class="search-keys" role="img" :aria-label="shortcut">
    <kbd
      v-for="key in shortcut.split(/[+ ]/)"
      :key="key"
      :class="{ symbol: key === 'Enter' || (symbols[key] || key).length === 1 }"
    >
      <svg-icon v-if="key === 'Enter'" icon-class="key-enter" />
      <template v-else>{{ symbols[key] || key }}</template>
    </kbd>
  </span>
</template>

<script setup>
defineProps({ shortcut: { type: String, required: true } })

const symbols = {
  Meta: '⌘',
  Control: 'Ctrl',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Backspace: '⌫',
  Escape: 'Esc'
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.search-keys {
  @include mixin.search-keycaps;
  vertical-align: middle;
  kbd.symbol {
    padding-inline: 0;
  }
  .svg-icon {
    width: 9px;
    height: 9px;
  }
}
</style>
