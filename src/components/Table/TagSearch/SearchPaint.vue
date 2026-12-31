<template>
  <span ref="element" aria-hidden="true" class="search-tokens">
    <span v-for="(part, index) in parts" :key="index" :class="part.type">{{ part.text }}</span>
  </span>
</template>

<script setup>
import { ref } from 'vue'

const props = defineProps({ parts: { type: Array, required: true } })
const element = ref()

// Measure the glyphs in each rendering. The preview and input can use different sizes.
function textLeft(pos) {
  const index = props.parts.findLastIndex((part) => part.start <= pos)
  const token = element.value.children[index]
  if (!token) return element.value.getBoundingClientRect().right
  const offset = pos - props.parts[index].start
  if (!offset) return token.getBoundingClientRect().left
  if (offset >= props.parts[index].text.length) return token.getBoundingClientRect().right
  const range = document.createRange()
  range.setStart(token.firstChild, offset)
  range.collapse(true)
  return range.getBoundingClientRect().left
}

defineExpose({ element, textLeft })
</script>

<style scoped lang="scss">
@use './syntax';

.search-tokens {
  @include syntax.input-palette;
  @include syntax.tokens;
  color: var(--el-text-color-regular);
  white-space: pre;
  &.search-paint .value {
    background: var(--search-value-bg);
    border-radius: 3px;
  }
}
</style>
