<template>
  <div
    :id="paletteId"
    class="label-palette"
    role="listbox"
    :aria-label="$t('LabelColor')"
    @mousedown.prevent
  >
    <button
      v-for="(option, index) in LABEL_COLORS"
      :id="paletteId + '-' + index"
      :key="option"
      role="option"
      class="label-palette__item"
      :class="{ 'is-active': active === index }"
      type="button"
      :aria-label="option"
      :aria-selected="color === option"
      :style="labelColors(option)"
      :title="option"
      tabindex="-1"
      @mousemove="$emit('hover')"
      @click="$emit('select', option)"
      :disabled="disabled"
    >
      <svg-icon v-if="color === option" icon-class="tree-check" aria-hidden="true" />
    </button>
  </div>
</template>
<script setup>
import { LABEL_COLORS } from './colorPresets'
import { labelColors } from './labelColors'
defineProps({
  paletteId: { type: String, required: true },
  color: { type: String, default: '' },
  active: { type: Number, default: -1 },
  disabled: Boolean
})
defineEmits(['select', 'hover'])
</script>
<style lang="scss" scoped>
.label-palette {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;

  &__item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: var(--label-color);
    color: var(--label-text);
    border: 0;
    cursor: pointer;
    width: 100%;
    aspect-ratio: 1;
    border-radius: var(--list-corner-radius, 4px);
    font-size: 17px;

    &:enabled:hover {
      filter: brightness(0.94);
      outline: none;
    }

    &.is-active:not(:hover) {
      outline: 2px solid var(--el-text-color-regular);
      outline-offset: 1px;
    }
  }
}
</style>
