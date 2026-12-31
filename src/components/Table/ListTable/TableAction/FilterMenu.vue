<template>
  <div
    ref="menu"
    class="filter-menu"
    data-tooltip-boundary="right"
    @keydown.left.prevent.stop="moveSection(-1)"
    @keydown.right.prevent.stop="moveSection(1)"
    @keydown.down.prevent.stop="moveFocus($event, 1)"
    @keydown.up.prevent.stop="moveFocus($event, -1)"
    @keydown.esc.prevent.stop="$emit('close')"
  >
    <SegmentedControl
      v-model="selected"
      class="filter-options-switch"
      :aria-label="$t('Filter')"
      :options="sections"
      @keydown.enter.prevent.stop="moveFocus($event, 1)"
      block
    >
      <template #default="{ item }">
        <svg-icon :icon-class="item.icon" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </template>
    </SegmentedControl>
    <div v-if="hasQuickFilter" v-show="selected === 'quick'" class="filter-menu__panel">
      <slot />
    </div>
    <div
      v-if="hasLabelSearch"
      v-show="selected === 'labels'"
      class="filter-menu__panel filter-menu__labels"
      role="group"
      :aria-label="$t('LabelFilterTitle')"
    >
      <slot name="labels" :active="selected === 'labels'" />
    </div>
    <div
      v-if="selected === 'saved' || selected === 'recent'"
      :key="selected"
      class="filter-menu__panel search-history-menu"
      role="group"
      :aria-label="selected === 'saved' ? $t('SavedSearchHistoryHint') : $t('RecentSearches')"
    >
      <div v-if="!entries.length" class="filter-menu__empty" role="status">
        <svg-icon
          :icon-class="selected === 'saved' ? 'action-star' : 'nav-history'"
          aria-hidden="true"
        />
        {{ selected === 'saved' ? $t('SavedSearchConditionsEmpty') : $t('RecentSearchesEmpty') }}
      </div>
      <div v-for="entry in entries" :key="entry.id || entry.text" class="search-history-menu__item">
        <button
          type="button"
          v-button-tooltip.verbatim="selected === 'saved' ? presetSummary(entry) : null"
          class="search-history-menu__apply"
          :aria-current="selected === 'saved' && entry.name === activePreset ? 'true' : undefined"
          @click="selected === 'saved' ? $emit('apply', entry) : $emit('replay', entry)"
        >
          <svg-icon
            :icon-class="selected === 'saved' ? 'action-star-filled' : 'nav-history'"
            class="search-history-menu__icon filter-option-icon"
            aria-hidden="true"
          />
          <span v-if="selected === 'saved'" class="search-history-menu__name">
            {{ entry.name }}
          </span>
          <ConditionText
            v-else
            icons
            class="search-history-menu__name"
            v-button-tooltip.overflow.verbatim="formatExpression(entry.conditions, true)"
            :parts="appliedParts(entry)"
          />
        </button>
        <button
          v-button-tooltip="$t('Delete')"
          :aria-label="
            $t('Delete') + ' ' + (entry.name || formatExpression(entry.conditions, true))
          "
          class="search-history-menu__delete"
          type="button"
          @click.stop="
            selected === 'saved' ? $emit('remove', entry.id) : $emit('forget', entry.text)
          "
        >
          <svg-icon icon-class="action-delete" aria-hidden="true" />
        </button>
        <svg-icon
          v-if="selected === 'saved' && entry.name === activePreset"
          class="search-history-menu__check filter-option-icon"
          icon-class="tree-check"
          aria-hidden="true"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import SegmentedControl from '@/components/Common/SegmentedControl'
import i18n from '@/i18n/i18n'
import { labelCondition, LABEL_FOCUSABLE } from '../../labelSelector'
import { appliedParts, formatExpression } from '../../TagSearch/expression'
import ConditionText from '../../TagSearch/ConditionText.vue'

const props = defineProps({
  hasQuickFilter: Boolean,
  hasLabelSearch: Boolean,
  activePreset: { type: String, default: '' },
  saved: { type: Array, required: true },
  recent: { type: Array, required: true }
})
defineEmits(['apply', 'replay', 'remove', 'forget', 'close'])
const menu = ref()
const section = ref('')
const sections = computed(() => [
  ...(props.hasQuickFilter
    ? [{ value: 'quick', icon: 'nav-bolt', label: i18n.t('SearchQuickTab') }]
    : []),
  ...(props.hasLabelSearch
    ? [{ value: 'labels', icon: 'nav-tag', label: i18n.t('SearchLabelTab') }]
    : []),
  { value: 'saved', icon: 'action-star-filled', label: i18n.t('SavedSearchConditions') },
  { value: 'recent', icon: 'nav-history', label: i18n.t('SearchRecentTab') }
])
const selected = computed({
  get() {
    if (sections.value.some((item) => item.value === section.value)) return section.value
    if (props.hasQuickFilter || props.hasLabelSearch) return sections.value[0].value
    return props.saved.length ? 'saved' : 'recent'
  },
  set(value) {
    section.value = value
  }
})
const entries = computed(() => (selected.value === 'saved' ? props.saved : props.recent))
function presetSummary(preset) {
  if (preset.summary) return preset.summary
  return [
    formatExpression(preset.tagConditions || [], true),
    ...(preset.labelSelection || []).map(([key, value]) => labelCondition(i18n.t, key, value).text),
    preset.nodeSelection?.label
  ]
    .filter(Boolean)
    .join(' · ')
}
function moveSection(direction) {
  const tabs = sections.value
  const current = tabs.findIndex((tab) => tab.value === selected.value)
  selected.value = tabs[(current + direction + tabs.length) % tabs.length].value
  nextTick(focusSection)
}
function moveFocus(event, direction) {
  const items = Array.from(
    menu.value.querySelectorAll(
      `.item, .search-history-menu__apply, .clear-filters, ${LABEL_FOCUSABLE}`
    )
  ).filter((button) => button.getClientRects().length)
  if (!items.length) return focusSection()
  const row = event?.target.closest('.search-history-menu__item')
  const current = items.indexOf(row?.querySelector('.search-history-menu__apply') || event?.target)
  const index =
    current < 0
      ? direction > 0
        ? 0
        : items.length - 1
      : (current + direction + items.length) % items.length
  items[index].focus({ preventScroll: true })
  items[index].scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function focusSection() {
  menu.value.querySelector('.filter-options-switch input:checked')?.focus({ preventScroll: true })
}
defineExpose({
  focusOnOpen() {
    if (!menu.value.contains(document.activeElement)) focusSection()
  },
  showQuick() {
    selected.value = 'quick'
  },
  showLabels() {
    selected.value = 'labels'
  },
  focus(target) {
    if (target === 'section') focusSection()
    else moveFocus(null, 1)
  }
})
</script>

<style lang="scss">
@use '@/styles/mixin';
@use '@/styles/dropdown-menu' as menu;
@use '../../TagSearch/syntax';

.el-popover.el-popper.list-filter-popper {
  @include menu.colors;
  @include menu.panel;
  display: flex;
  flex-direction: column;
  --available-width: calc(100vw - 16px);
  width: max-content !important;
  min-width: min(320px, var(--available-width));
  max-width: min(540px, var(--available-width));
  padding: menu.$padding-y menu.$padding-x !important;

  &.has-label-tab {
    min-width: min(360px, var(--available-width));
  }

  .filter-menu {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .filter-options-switch.segmented-control {
    display: flex;
    flex: none;
    align-self: stretch;
    margin-bottom: 6px;
    overflow: hidden;
    .el-segmented__item {
      flex: 1 1 auto;
      min-width: 0;
      padding: 4px 6px;
      font-weight: 400;
      @media (width < 556px) {
        // Share the available width after fitting each title's longest word.
        flex-basis: min-content;
        padding-inline: 2px;
      }
    }
    .el-segmented__item-label {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      font-weight: 400;
      min-width: 0;
      .svg-icon {
        flex: none;
        font-size: 13px;
      }
      white-space: normal;
      overflow-wrap: break-word;
      line-height: 16px;
      > span {
        min-width: 0;
        word-break: keep-all;
      }
    }
    .el-segmented__item-selected.is-focus-visible::before {
      outline: none;
    }
  }
  .filter-option-icon {
    flex: none;
    display: inline-flex;
    width: 14px;
    height: 14px;
    font-size: 14px;
    color: var(--dropdown-muted-color);
  }
  .filter-menu__panel {
    // Let the tabs size the menu. Long saved searches must not resize it.
    contain: inline-size;
    display: flex;
    flex-direction: column;
    max-height: 360px;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    color: var(--dropdown-text-color);
    font-size: menu.$font-size;
    line-height: 18px;
  }
  .filter-menu__labels {
    // The label list scrolls independently of the search input.
    min-width: 0;
    overflow: hidden;
  }
  .filter-menu__empty {
    min-height: 88px;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 8px;
    text-align: center;
    color: var(--dropdown-muted-color);
    .svg-icon {
      color: var(--el-text-color-placeholder);
      font-size: 15px;
    }
  }
  .search-history-menu {
    display: block;
    &__item {
      @include mixin.dropdown-item;
      display: flex;
      align-items: center;
      min-width: 0;
      padding: 0 6px 0 10px;
      &:hover,
      &:has(:focus-visible),
      &:active {
        background-color: var(--dropdown-item-bg);
      }
      &:hover .search-history-menu__delete,
      &:has(:focus-visible) .search-history-menu__delete {
        opacity: 1;
      }
    }
    &__check {
      margin-inline: 6px 4px;
    }
    &__apply {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
      padding: 7px 4px 7px 0;
      min-height: menu.$row-height;
      text-align: left;
      border: 0;
      color: inherit;
      font: inherit;
      background: transparent;
      cursor: pointer;
      &:focus-visible {
        outline: none;
      }
    }
    &__name {
      @include syntax.palette;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    &__delete {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      min-width: 24px;
      font-size: 14px;
      height: 24px;
      margin-left: auto;
      padding: 0;
      color: var(--el-text-color-placeholder);
      border: 0;
      border-radius: 3px;
      background-color: transparent;
      cursor: pointer;
      @media (hover: hover) {
        opacity: 0;
      }

      &:hover,
      &:focus-visible {
        outline: none;
        color: var(--el-color-danger);
        background-color: var(--el-color-danger-light-9);
      }
    }
  }
}
</style>
