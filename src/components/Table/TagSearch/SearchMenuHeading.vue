<template>
  <div class="search-tip" :class="{ 'is-heading': !tip.status }">
    <svg-icon v-if="tip.icon" :icon-class="tip.icon" aria-hidden="true" />
    <span :id="labelId">{{ tip.label }}</span>
    <el-tooltip
      v-if="tip.help"
      v-model:visible="expanded"
      :disabled="!tip.heading && !$hideButtonTooltips"
      trigger="click"
      :reference-el="menu"
      :append-to="menu"
      :popper-style="{ width: 'max-content' }"
      placement="right-start"
      :fallback-placements="['left-start', 'bottom-start', 'top-start']"
      :offset="4"
      :show-after="0"
      :hide-after="0"
      :show-arrow="false"
      :persistent="false"
      popper-class="table-overflow-tooltip"
    >
      <template #content>
        <div v-if="tip.details" class="button-tooltip__details">
          <strong v-if="tip.heading">{{ tip.heading }}</strong>
          <template v-for="row in tip.details" :key="row.label">
            <hr v-if="row.divider" />
            <span>{{ row.label }}</span>
            <span>{{ row.value }}</span>
          </template>
        </div>
        <template v-else>{{ tip.touchHelp || tip.help }}</template>
      </template>
      <button
        v-button-tooltip="
          !tip.heading && {
            content: tip.details || tip.help,
            delay: 0,
            hideOnInput: true,
            safePolygon: true
          }
        "
        type="button"
        class="page-help-toggle"
        tabindex="-1"
        :aria-expanded="tip.heading || $hideButtonTooltips ? expanded : undefined"
        :aria-label="tip.heading || tip.label"
        :aria-description="$hideButtonTooltips && tip.touchHelp ? tip.touchHelp : tip.help"
      >
        <svg-icon icon-class="page-info" />
      </button>
    </el-tooltip>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  tip: { type: Object, required: true },
  menu: { type: Object, default: null },
  labelId: { type: String, default: undefined }
})
const emit = defineEmits(['helpChange'])
const expanded = ref(false)
// A field list can keep its heading when typing narrows the available fields.
watch(
  () => props.tip,
  () => {
    expanded.value = false
  }
)
watch(expanded, (visible, _, onCleanup) => {
  if (!visible) return
  emit('helpChange', true)
  onCleanup(() => emit('helpChange', false))
})
</script>

<style scoped lang="scss">
@use '@/styles/dropdown-menu' as menu;

.search-tip {
  $row-inset: 4px;
  $help-size: 24px;
  flex: none;
  padding: 4px $row-inset;
  color: color-mix(in srgb, var(--dropdown-muted-color) 88%, var(--el-bg-color-overlay));
  font-size: 11px;
  line-height: 18px;
  white-space: normal;
  word-break: normal;
  overflow-wrap: anywhere;
  > .svg-icon {
    margin-inline-end: 6px;
    font-size: 12px;
    vertical-align: -1.5px;
  }
  &.is-heading {
    @include menu.heading($row-inset);
    color: var(--dropdown-muted-color);
    .page-help-toggle {
      margin-block: -4px;
    }
  }
  // Reserve the help button's space on the last line so it wraps with the text.
  > span:has(+ .page-help-toggle) {
    padding-inline-end: $help-size;
  }
  .page-help-toggle {
    margin-inline-start: -$help-size;
    margin-block: -3px;
    vertical-align: top;
    --page-help-color: var(--color-info);

    @media (hover: hover) and (pointer: fine) {
      &:hover {
        background-color: var(--dropdown-hover-bg);
      }
    }
    &:focus-visible {
      background-color: var(--dropdown-hover-bg);
    }
    &:active {
      background-color: var(--dropdown-pressed-bg);
    }
  }
}
</style>
