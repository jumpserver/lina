<template>
  <span class="condition-text">
    <span v-for="(term, i) in terms" :key="i" :class="{ comparison: term.length > 1 }">
      <template v-for="(part, index) in term" :key="index">
        <span v-if="part.type === 'colon'" class="match-icon is-colon" aria-hidden="true">
          <svg-icon icon-class="condition-contains" />
        </span>
        <span
          v-else-if="part.match"
          class="match-icon"
          :class="{ 'is-colon': part.match === 'icontains' }"
          role="img"
          :aria-label="marks[part.match].label"
        >
          <svg-icon :icon-class="marks[part.match].icon" />
        </span>
        <span v-else :class="part.type">{{ part.text }}</span>
      </template>
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({ parts: { type: Array, required: true } })
const { t } = useI18n()

// Wrap between comparisons first. A single long value can still wrap within a chip.
const terms = computed(() => {
  const groups = []
  for (let i = 0; i < props.parts.length; ) {
    const matches =
      props.parts[i].type === 'key' &&
      props.parts[i + 1]?.match &&
      props.parts[i + 2]?.type === 'value'
    const length = matches ? 3 : 1
    const term = props.parts.slice(i, i + length)
    // Saved summaries keep a single match between the key and value.
    // Render unary operators before the key, with a neutral colon after it.
    if (matches && ['startswith', 'exclude'].includes(term[1].match)) {
      const [key, modifier, value] = term
      groups.push([modifier, key, { type: 'colon' }, value])
    } else {
      groups.push(term)
    }
    i += length
  }
  return groups
})

// Applied summaries use punctuation. The larger circled icons stay in the mode picker.
const marks = computed(() => ({
  icontains: { icon: 'condition-contains', label: t('SearchOperatorContains') },
  startswith: { icon: 'condition-prefix', label: t('SearchOperatorStartsWith') },
  exact: { icon: 'condition-equals', label: t('SearchOperatorEquals') },
  exclude: { icon: 'condition-exclude', label: t('SearchOperatorExclude') }
}))
</script>

<style scoped lang="scss">
@use './syntax';

.condition-text {
  @include syntax.tokens;
  &.condition-chip__text .comparison {
    display: inline-block;
    max-width: 100%;
    vertical-align: top;
  }
  &.condition-chip__text .join {
    // The expression carries one space on each side. Give it half an em of room.
    word-spacing: 0.25em;
  }
  .match-icon {
    display: inline-block;
    line-height: 1;
    margin-inline: 2px;
    // The dots already have 5px of whitespace on each side in the 12px icon.
    &:first-child,
    &.is-colon {
      margin-inline: 0;
    }
    vertical-align: -0.16em;
    .svg-icon {
      display: block;
    }
    font-size: 12px;
    color: color-mix(in srgb, var(--search-key, currentColor) 88%, transparent);
  }
  .join,
  .value {
    font-weight: 500;
  }
}
</style>
