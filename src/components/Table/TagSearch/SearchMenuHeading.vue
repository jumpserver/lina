<template>
  <!-- WebKit can redirect a tap in the gap to the nearby book button. -->
  <div class="search-tip" :class="{ 'error-heading': error }" @touchend.self.prevent>
    <svg-icon class="tip-info" icon-class="page-info" aria-hidden="true" />
    <span :id="labelId" class="tip-label">
      <svg-icon v-if="tip.icon" :icon-class="tip.icon" aria-hidden="true" />
      <span v-if="tip.alternateLabel" class="tip-variants">
        <span>{{ tip.label }}</span>
        <span aria-hidden="true">{{ tip.alternateLabel }}</span>
      </span>
      <template v-else>{{ tip.label }}</template>
    </span>
    <button
      v-if="!error"
      v-button-tooltip.verbatim="
        !expanded &&
        $t('ListSearchTips.ViewHelp') +
          '\n' +
          $t('ListSearchTips.ViewHelpHint', { command: searchHelpCommand })
      "
      class="help-book"
      :class="{ 'is-pinned': pinned }"
      type="button"
      tabindex="-1"
      aria-haspopup="dialog"
      :aria-expanded="expanded"
      :aria-label="$t('ListSearchTips.ViewHelp')"
      :aria-description="$hideButtonTooltips && tip.touchHelp ? tip.touchHelp : tip.help"
      @click.stop="emit('toggleHelp')"
    >
      <svg-icon :icon-class="tabIcon('docs')" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup>
import { tabIcon } from '@/layout/components/TabPage/tabIcons'
import { searchHelpCommand } from './expression'

defineProps({
  tip: { type: Object, required: true },
  error: Boolean,
  expanded: Boolean,
  pinned: Boolean,
  labelId: { type: String, default: undefined }
})
const emit = defineEmits(['toggleHelp'])
</script>

<style scoped lang="scss">
@use '@/styles/dropdown-menu' as menu;

.search-tip {
  $row-inset: 4px;
  $icon-size: 14px;
  $hover-size: 18px;
  flex: none;
  text-align: start;
  @include menu.heading($row-inset);
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: var(--dropdown-muted-color);
  white-space: normal;
  word-break: normal;
  overflow-wrap: anywhere;
  // Shift the content without moving the divider or changing the measured row.
  > * {
    position: relative;
    top: 1px;
  }
  .tip-info {
    flex: none;
    margin: 3px 0 0 2px;
    font-size: 10px;
    color: var(--dropdown-muted-color);
  }
  .tip-label {
    flex: auto;
    min-width: 0;
    .tip-variants {
      display: grid;
      > span {
        grid-area: 1 / 1;
      }
      [aria-hidden] {
        visibility: hidden;
      }
    }
    .svg-icon {
      margin-inline-end: 6px;
      font-size: 12px;
    }
  }
  &.error-heading {
    width: 100%;
    padding: 0;
    font: inherit;
    .tip-info {
      margin-top: 4px;
    }
    .tip-info,
    .tip-label {
      color: var(--el-color-danger);
    }
  }
  .help-book {
    flex: none;
    display: grid;
    place-items: center;
    width: $hover-size;
    height: $hover-size;
    margin: -1px -2px -1px 2px;
    padding: 0;
    appearance: none;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    background: transparent;
    color: inherit;
    font-size: $icon-size;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    &[aria-expanded='true'] {
      color: var(--el-color-info);
      background-color: var(--dropdown-hover-bg);
    }
    @media (hover: hover) and (pointer: fine) {
      &:hover {
        background-color: var(--dropdown-hover-bg);
      }
    }
    &:focus-visible {
      background-color: var(--dropdown-hover-bg);
    }
    &:active,
    &.is-pinned {
      background-color: var(--dropdown-pressed-bg);
    }
  }
}
</style>
