<template>
  <span class="condition-text">
    <span v-for="(term, i) in terms" :key="i" :class="{ comparison: term.length > 1 }">
      <template v-for="(part, index) in term" :key="index">
        <span
          v-if="icons && part.match"
          class="match-icon"
          :class="{ 'is-colon': part.match === 'icontains' }"
          role="img"
          :aria-label="marks[part.match].label"
        >
          <svg-icon :icon-class="marks[part.match].icon" />
        </span>
        <span v-else-if="part.match" class="operator">{{ marks[part.match].symbol }}</span>
        <span v-else :class="part.type">{{ part.text }}</span>
      </template>
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({ parts: { type: Array, required: true }, icons: Boolean })
const { t } = useI18n()

// Group each comparison so prefix operators stay with their field.
const terms = computed(() => {
  const groups = []
  for (let i = 0; i < props.parts.length; ) {
    const matches =
      props.parts[i].type === 'key' &&
      props.parts[i + 1]?.match &&
      props.parts[i + 2]?.type === 'value'
    const length = matches ? 3 : 1
    const term = props.parts.slice(i, i + length)
    if (matches && term[1].excluded) {
      // Keep the comparison between the key and value even when negated.
      groups.push([{ match: 'exclude' }, ...term])
    } else if (matches && term[1].match === 'startswith') {
      const [key, modifier, value] = term
      groups.push([modifier, key, { match: 'icontains' }, value])
    } else {
      groups.push(term)
    }
    i += length
  }
  return groups
})

// Search history uses compact icons. Applied filters use the editor's punctuation.
const marks = computed(() => ({
  icontains: { symbol: ':', icon: 'condition-contains', label: t('SearchOperatorContains') },
  startswith: { symbol: '^', icon: 'condition-prefix', label: t('SearchOperatorStartsWith') },
  exact: { symbol: '=', icon: 'condition-equals', label: t('SearchOperatorEquals') },
  exclude: { symbol: '-', icon: 'condition-exclude', label: t('SearchOperatorExclude') }
}))
</script>

<style scoped lang="scss">
@use './syntax';

.condition-text {
  @include syntax.tokens;
  &.condition-chip__text {
    @include syntax.input-palette;
    .comparison {
      display: inline-block;
      max-width: 100%;
      vertical-align: top;
    }
    .join {
      // The expression carries one space on each side. Give it half an em of room.
      word-spacing: 0.25em;
    }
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
