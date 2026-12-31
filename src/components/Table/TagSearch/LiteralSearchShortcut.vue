<template>
  <i18n-t
    keypath="ListSearchTips.LiteralShortcut"
    scope="global"
    tag="span"
    class="literal-shortcut"
  >
    <template #shortcut>
      <SearchKeycaps :shortcut="literalSearchShortcut.aria" />
    </template>
  </i18n-t>
</template>

<script setup>
import { literalSearchShortcut } from '@/components/Settings/searchShortcut'
import SearchKeycaps from './SearchKeycaps.vue'
</script>

<style scoped>
.literal-shortcut {
  display: block;
  line-height: 20px;
}
</style>
