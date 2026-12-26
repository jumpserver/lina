<template>
  <el-popover
    v-if="trigger"
    v-model:visible="visible"
    :virtual-ref="trigger"
    virtual-triggering
    :trigger="[]"
    :trigger-keys="[]"
    :hide-after="0"
    :offset="offset"
    :show-arrow="false"
    :width="292"
    :persistent="false"
    :popper-options="popperOptions"
    popper-class="column-settings-popper"
    placement="bottom-end"
    role="dialog"
    @before-leave="emit('close')"
    @after-leave="trigger = null"
  >
    <section
      ref="panel"
      class="column-settings"
      :aria-label="$t('ListPreference')"
      tabindex="-1"
      @keydown.tab.capture="handleTab"
      @keydown.esc.stop.prevent="handleEscape"
    >
      <header class="column-settings__heading">
        <strong>{{ $t('ListPreference') }}</strong>
        <span
          class="column-settings__count"
          role="status"
          :aria-label="countLabel"
          :title="countLabel"
          >{{ visibleRows.length }} / {{ rows.length }}</span
        >
        <button
          type="button"
          class="column-settings__close"
          :aria-label="$t('Close')"
          @click="close"
        >
          <el-icon><Close /></el-icon>
        </button>
      </header>
      <div v-if="rows.length > 8" class="column-settings__search">
        <el-input
          ref="search"
          v-model="query"
          :aria-label="$t('ColumnPreferences.Search')"
          :placeholder="$t('ColumnPreferences.Search')"
          clearable
          prefix-icon="Search"
        />
      </div>
      <div
        ref="list"
        class="column-settings__list"
        :style="{ '--column-count': rows.length }"
        role="group"
        :aria-label="$t('TableColSetting')"
      >
        <div
          v-for="item in matches"
          :key="item.prop"
          class="column-option"
          :class="{ 'is-movable': item.movable, 'is-visible': item.checked }"
          :data-prop="item.prop"
        >
          <button
            v-if="item.movable"
            type="button"
            class="column-option__grip"
            :aria-label="$t('ColumnPreferences.Reorder', { name: item.label })"
            v-button-tooltip="$t('ColumnPreferences.Reorder', { name: item.label })"
            aria-keyshortcuts="ArrowUp ArrowDown"
            @keydown.up.stop.prevent="moveByKey(item.prop, -1, $event)"
            @keydown.down.stop.prevent="moveByKey(item.prop, 1, $event)"
          >
            <svg viewBox="0 0 12 16" width="12" height="16" aria-hidden="true" fill="currentColor">
              <circle
                v-for="n in 6"
                :key="n"
                :cx="n % 2 ? 3.5 : 8.5"
                :cy="3 + 5 * Math.floor((n - 1) / 2)"
                r="1.15"
              />
            </svg>
          </button>
          <el-checkbox
            class="column-option__check"
            :model-value="item.checked"
            :disabled="!!item.lock"
            :title="item.lock || item.label"
            @change="toggle([item], $event)"
          >
            <span class="column-option__label">{{ item.label }}</span>
            <el-icon v-if="item.lock" class="column-option__lock" :aria-label="item.lock">
              <Lock />
            </el-icon>
          </el-checkbox>
          <button
            v-if="item.canMoveToTop"
            type="button"
            class="column-option__top"
            :aria-label="$t('ColumnPreferences.MoveToTop', { name: item.label })"
            v-button-tooltip="$t('ColumnPreferences.MoveToTop', { name: item.label })"
            @click="moveToTop(item.prop, $event)"
          >
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 2.5h10M8 14V5.5m-4 4 4-4 4 4" />
            </svg>
          </button>
          <button
            v-if="item.pinAction"
            type="button"
            class="column-option__pin"
            :class="{ 'is-pinned': item.pinned }"
            :aria-label="item.pinAction + ' · ' + item.label"
            :aria-description="item.pinned ? $t('ColumnPreferences.Pinned') : undefined"
            v-button-tooltip="item.pinAction"
            @click.stop="togglePin(item.prop, $event)"
          >
            <svg-icon icon-class="list-pin" />
          </button>
        </div>
        <div v-if="!matches.length" class="column-settings__empty" role="status">
          {{ $t('ColumnPreferences.NoMatches') }}
        </div>
      </div>
      <footer class="column-settings__footer">
        <el-checkbox
          class="column-settings__all"
          :model-value="allChecked"
          :indeterminate="!allChecked && selectable.some((item) => item.checked)"
          :disabled="!selectable.length"
          @change="toggle(selectable, $event)"
        >
          {{ keyword ? $t('ColumnPreferences.SelectMatches') : $t('SelectAll') }}
        </el-checkbox>
        <button
          v-if="canRestore"
          class="column-settings__reset"
          type="button"
          @click="restoreDefault"
        >
          {{ $t('RestoreButton') }}
        </button>
      </footer>
      <label v-if="debugDev" class="column-settings__search-keys">
        <span>{{ $t('ShowSearchFieldKeys') }}</span>
        <el-switch
          v-model="showSearchFieldKeys"
          size="small"
          :aria-label="$t('ShowSearchFieldKeys')"
        />
      </label>
    </section>
  </el-popover>
</template>

<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  shallowRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import Sortable from 'sortablejs'
import { eventBus } from '@/utils/vue/eventbus'
import { focusDropdownSearch } from '@/utils/vue/dropdownSearch'
import { useSearchFieldKeys } from '../../TagSearch/useSearchFieldKeys'
import { getPreferenceColumns, isColumnDraggable, reorderColumnsByHeader } from '../column-order'

const props = defineProps({
  preferences: { type: Object, required: true },
  pinStates: { type: Object, required: true },
  orderLocked: Boolean,
  url: { type: String, default: '' }
})
const emit = defineEmits(['columnsUpdate', 'columnPinToggle', 'close'])
const { t } = useI18n()
const { debugDev, showSearchFieldKeys } = useSearchFieldKeys()
const trigger = shallowRef(null)
const visible = ref(false)
const panel = ref(null)
const search = ref(null)
const list = ref(null)
const query = ref('')
const keyword = computed(() => query.value.trim().toLocaleLowerCase())
const offset = 6
const inset = 8
const popperOptions = {
  modifiers: [
    {
      name: 'fitColumnSettings',
      enabled: true,
      phase: 'beforeRead',
      fn({ state }) {
        // Size before positioning so even a toolbar halfway down a dialog
        // stays outside the panel. Popper reruns this on scroll and resize.
        const { reference, popper } = state.elements
        const { top, bottom } = reference.getBoundingClientRect()
        const space = Math.max(top, window.innerHeight - bottom) - offset - inset
        popper.style.maxHeight = `${Math.floor(space)}px`
        state.rects.popper.height = popper.offsetHeight
      }
    },
    { name: 'flip', options: { fallbackPlacements: ['top-end'], padding: inset } },
    { name: 'preventOverflow', options: { padding: inset, altAxis: true, tether: false } }
  ]
}

const checked = computed(() => new Set(props.preferences.currentCols))
const orderedColumns = computed(() => {
  const { totalColumnsList, currentCols, order } = props.preferences
  return props.orderLocked
    ? totalColumnsList
    : getPreferenceColumns(totalColumnsList, currentCols, order)
})
const canRestore = computed(() => {
  const { totalColumnsList, defaultCols } = props.preferences
  const defaults = new Set(defaultCols)
  if (orderedColumns.value.some(({ prop }) => checked.value.has(prop) !== defaults.has(prop))) {
    return true
  }
  if (props.orderLocked) return false

  // Saving moves actions past hidden slots. Compare the other fields before pinning or filtering.
  const fields = (columns) => columns.filter((col) => col.prop !== 'actions')
  const expected = fields(getPreferenceColumns(totalColumnsList, defaultCols))
  return fields(orderedColumns.value).some((col, index) => col.prop !== expected[index].prop)
})
const columns = computed(() =>
  orderedColumns.value.map(({ prop, label, type, fixed, draggable }) => {
    const pinned = props.pinStates[prop]?.pinned
    const matched =
      !keyword.value ||
      [label, prop].some((value) => String(value).toLocaleLowerCase().includes(keyword.value))
    return {
      prop,
      label,
      type,
      pinned,
      matched,
      checked: checked.value.has(prop),
      fixed: pinned ? 'left' : fixed,
      draggable: !!label && !props.orderLocked && draggable !== false
    }
  })
)
// Dragging keeps non-matches in place. Moving to the top uses the full column order.
const dragColumns = computed(() =>
  keyword.value
    ? columns.value.map((col) => (col.matched ? col : { ...col, draggable: false }))
    : columns.value
)
const firstMovable = computed(() => columns.value.find(isColumnDraggable)?.prop)
const movable = computed(() => dragColumns.value.filter(isColumnDraggable).map((col) => col.prop))

// Match Element Plus's fixed groups without changing the saved unpinned order.
function group(col) {
  if (col.fixed === 'right') return 2
  return col.fixed || ['index', 'expand'].includes(col.type) ? 0 : 1
}

const rows = computed(() => {
  const items = columns.value.filter(
    (col) => col.label && col.prop && (col.prop !== 'actions' || col.checked)
  )
  return items.sort((left, right) => group(left) - group(right))
})
const visibleRows = computed(() => rows.value.filter((col) => col.checked))
const visibleFields = computed(() =>
  visibleRows.value.filter(
    (col) => col.prop !== 'actions' && !['index', 'expand', 'selection'].includes(col.type)
  )
)
const countLabel = computed(() =>
  t('ColumnPreferences.Count', {
    count: visibleRows.value.length,
    total: rows.value.length
  })
)
const matches = computed(() => {
  return rows.value
    .filter((col) => col.matched)
    .map((col) => {
      let lock = ''
      if (props.preferences.minCols.includes(col.prop) || col.prop === 'actions') {
        lock = t('ColumnPreferences.AlwaysVisible')
      } else if (visibleFields.value.length === 1 && visibleFields.value[0] === col) {
        lock = t('ColumnPreferences.KeepOne')
      }
      return {
        ...col,
        lock,
        pinAction:
          col.checked && props.pinStates[col.prop]?.visible
            ? t(col.pinned ? 'UnpinColumn' : 'PinColumn')
            : '',
        movable: movable.value.length > 1 && isColumnDraggable(col),
        canMoveToTop: isColumnDraggable(col) && col.prop !== firstMovable.value
      }
    })
})
const selectable = computed(() => matches.value.filter((item) => !item.lock))
const allChecked = computed(
  () => matches.value.length > 0 && matches.value.every((item) => item.checked)
)

function apply(order, selection, visibilityOnly = false) {
  const names = order.map((item) => item.prop)
  emit('columnsUpdate', {
    columns: names.filter((name) => selection.has(name)),
    order: names,
    visibilityOnly
  })
}

function toggle(items, value) {
  const selection = new Set(checked.value)
  for (const item of items) {
    if (value) selection.add(item.prop)
    else selection.delete(item.prop)
  }
  const fields = visibleFields.value
  if (!value && fields.length && !fields.some((field) => selection.has(field.prop))) {
    selection.add(fields[0].prop)
  }
  apply(columns.value, selection, true)
}

function restoreDefault() {
  query.value = ''
  list.value.scrollTop = 0
  panel.value.focus({ preventScroll: true })
  emit('columnsUpdate', { columns: null })
}

function togglePin(prop, event) {
  const button = event.currentTarget
  emit('columnPinToggle', prop)
  // The row can move between fixed and movable groups. Keep keyboard focus on its action.
  nextTick(() => {
    if (!panel.value) return
    if (event.detail === 0) button.focus()
    else panel.value.focus({ preventScroll: true })
  })
}

function move(prop, to, source = dragColumns.value) {
  const order = source.filter(isColumnDraggable).map((col) => col.prop)
  const from = order.indexOf(prop)
  if (from === -1 || !Number.isInteger(to) || to < 0 || to >= order.length || from === to) return
  order.splice(from, 1)
  order.splice(to, 0, prop)
  const next = reorderColumnsByHeader(source, order, prop)
  if (next !== source) apply(next, checked.value)
}

function moveToTop(prop, event) {
  const row = event.currentTarget.closest('.column-option')
  move(prop, 0, columns.value)
  nextTick(() => {
    if (!list.value) return
    list.value.scrollTop = 0
    // The top button disappears after the move. Keep focus inside the popover.
    const handle = event.detail === 0 && row.querySelector('.column-option__grip')
    const target = handle || panel.value
    target.focus({ preventScroll: true })
  })
}

function moveByKey(prop, step, event) {
  const handle = event.currentTarget
  move(prop, movable.value.indexOf(prop) + step)
  nextTick(() => {
    handle.focus({ preventScroll: true })
    handle.scrollIntoView({ block: 'nearest' })
  })
}

watch(list, (el, _, onCleanup) => {
  if (!el) return
  let sibling
  const sortable = Sortable.create(el, {
    direction: 'vertical',
    animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150,
    draggable: '.is-movable',
    handle: '.column-option__grip',
    forceFallback: true,
    fallbackOnBody: true,
    fallbackTolerance: 4,
    ghostClass: 'column-option--ghost',
    fallbackClass: 'column-option--dragging',
    onStart: ({ item }) => {
      sibling = item.nextSibling
    },
    onMove: ({ related }) => related.classList.contains('is-movable'),
    onEnd: ({ item, newDraggableIndex }) => {
      // Undo Sortable's DOM move before Vue reconciles the keyed rows.
      if (sibling && sibling.parentNode !== el) return
      el.insertBefore(item, sibling)
      move(item.dataset.prop, newDraggableIndex)
    }
  })
  onCleanup(() => sortable.destroy())
})

watch(keyword, () => {
  if (list.value) list.value.scrollTop = 0
})

function open(button) {
  if (!button || !props.preferences.totalColumnsList.length) return
  if (visible.value) {
    visible.value = false
    return
  }
  trigger.value = button
  query.value = ''
  visible.value = true
}

function close() {
  visible.value = false
  trigger.value?.focus({ preventScroll: true })
}

function handleEscape() {
  if (query.value) {
    query.value = ''
    search.value?.focus()
  } else {
    close()
  }
}

function handleTab() {
  // Element Plus briefly restores focus to the trigger before Tab advances.
  requestAnimationFrame(() => {
    if (!panel.value?.contains(document.activeElement)) visible.value = false
  })
}

watch(
  [visible, panel],
  ([show, element]) => {
    if (!show || !element) return
    if (search.value) focusDropdownSearch(search.value)
    else element.focus({ preventScroll: true })
  },
  { flush: 'post' }
)

function openForTable({ url, trigger }) {
  if (url === props.url) open(trigger)
}

watch(
  () => props.url,
  () => {
    visible.value = false
  }
)
onMounted(() => eventBus.$on('showColumnSettingPopover', openForTable))
onBeforeUnmount(() => eventBus.$off('showColumnSettingPopover', openForTable))
onDeactivated(() => {
  visible.value = false
})
defineExpose({ open })
</script>

<style lang="scss">
.el-popover.el-popper.column-settings-popper {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  max-width: calc(100vw - 16px);
  padding: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--dialog-corner-radius, 4px);
  box-shadow: var(--el-box-shadow-light);
  overflow: hidden;
  text-align: start;
}
</style>

<style lang="scss" scoped>
@use '@/styles/mixin';

$row-inset: 2px;
$grip-width: 26px;
$row-gap: 4px;
$content-size: 12px;
$secondary-size: 11px;

.column-settings {
  --column-row-height: 34px;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  min-height: 0;
  color: var(--el-text-color-primary);
  font-size: $content-size;
  outline: none;

  button:focus-visible {
    outline: 2px solid var(--el-color-primary);
  }

  &__heading,
  &__footer {
    display: flex;
    align-items: center;
    flex: none;
    gap: 8px;
    min-height: 44px;
    padding: 0 14px;
  }

  &__heading strong {
    font-size: 13px;
    font-weight: 600;
  }

  &__count {
    padding: 0 7px;
    border-radius: 10px;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-regular);
    font-size: $secondary-size;
    line-height: 20px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  &__close,
  &__reset {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 5px;
    padding: 0;
    color: var(--el-text-color-regular);
    background-color: transparent;
    cursor: pointer;
  }

  &__close {
    margin-inline-start: auto;
    margin-inline-end: -4px;
    width: 24px;
    height: 24px;
    font-size: 15px;

    &:hover {
      background: var(--el-fill-color-light);
      color: var(--el-text-color-primary);
    }
  }

  &__search {
    flex: none;
    padding: 0 var(--dropdown-inset) 8px;

    :deep(.el-input__wrapper) {
      height: calc(var(--column-row-height) - 2px);
      padding: 0 9px;
      border-radius: 6px;
      font-size: $content-size;
    }

    :deep(.el-input__prefix-inner .el-icon) {
      margin-inline-end: 6px;
      font-size: 14px;
    }
  }

  &__list {
    min-height: 0;
    max-height: calc(10 * var(--column-row-height) + 6px);
    padding-bottom: 6px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;

    > .column-option {
      // Count the native scrollbar toward the end inset.
      margin-inline: var(--dropdown-inset);
      margin-inline-end: max(0px, var(--dropdown-inset) + 100% - 100cqi);
    }

    // Keep the search input still when a panel opens above the button.
    .column-settings-popper[data-popper-placement^='top'] & {
      height: calc(var(--column-count) * var(--column-row-height) + 6px);
    }
  }

  &__empty {
    display: grid;
    place-items: center;
    min-height: 100px;
    color: var(--el-text-color-secondary);
  }

  &__footer {
    justify-content: space-between;
    margin-inline: var(--dropdown-inset);
    padding-inline: ($row-inset + $grip-width + $row-gap) calc(14px - var(--dropdown-inset));
    border-top: 1px solid var(--el-border-color-lighter);
  }

  &__search-keys {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-inline: var(--dropdown-inset);
    padding: 6px calc(14px - var(--dropdown-inset));
    border-top: 1px solid var(--el-border-color-lighter);
    font-size: $content-size;
    font-weight: 400;
    color: var(--el-text-color-regular);
    line-height: 18px;
    cursor: pointer;
    .el-switch {
      flex: none;
    }
  }

  &__reset {
    justify-content: flex-end;
    min-width: 65px;
    min-height: 28px;
    font-size: $secondary-size;
    text-align: end;
    line-height: 1.35;
  }

  &__all.el-checkbox {
    height: auto;
    min-height: 28px;
    margin: 0;
    white-space: normal;

    :deep(.el-checkbox__label) {
      padding: 0 0 0 8px;
      color: var(--el-text-color-regular);
      font-size: $secondary-size;
      font-weight: 400;
      line-height: 1.35;
    }
  }
}

.column-settings,
.column-option--dragging {
  :deep(.el-checkbox__inner) {
    transition: none;

    &::after {
      transition: none;
    }
  }
}

.column-option {
  @include mixin.dropdown-item;

  display: grid;
  grid-template-columns: $grip-width minmax(0, 1fr) auto 24px;
  column-gap: $row-gap;
  align-items: center;
  height: var(--column-row-height, 34px);
  padding: 0 4px 0 $row-inset;
  color: var(--el-text-color-regular);

  &:is(:hover, :focus-within, :active):not(:has(.column-option__check.is-disabled:hover)) {
    background: var(--dropdown-item-bg);
  }

  @media (prefers-reduced-motion: no-preference) {
    &,
    &__grip,
    &__pin,
    &__top {
      transition:
        background-color 0.12s ease,
        color 0.12s ease,
        opacity 0.12s ease;
    }
  }

  &__grip,
  &__pin,
  &__top {
    display: inline-grid;
    place-items: center;
    width: $grip-width;
    height: 26px;
    padding: 0;
    background: transparent;
    border: 0;
    border-radius: 5px;
  }

  &__grip {
    color: var(--el-text-color-placeholder);
    cursor: grab;
    touch-action: none;

    &:hover,
    &:focus-visible {
      color: var(--el-text-color-primary);
      background: var(--el-fill-color);
    }
    &:active {
      cursor: grabbing;
    }
  }

  &__pin,
  &__top {
    width: 24px;
    height: 24px;
    color: var(--el-text-color-secondary);
    cursor: pointer;

    &:last-child {
      grid-column: 4;
    }

    @media (hover: hover) {
      &:not(.is-pinned) {
        opacity: 0;
        pointer-events: none;

        .column-option:hover &,
        &:focus-visible {
          opacity: 1;
          pointer-events: auto;
        }
      }
    }
  }

  &__pin {
    font-size: 15px;

    &.is-pinned {
      color: var(--el-color-primary);
    }

    &:hover,
    &:focus-visible {
      background-color: var(--el-fill-color);
    }
  }

  &__top {
    &:hover,
    &:focus-visible {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
  }

  &__check.el-checkbox {
    grid-column: 2;
    height: 100%;
    margin: 0;
    overflow: hidden;

    :deep(.el-checkbox__label) {
      display: flex;
      align-items: center;
      flex: 1;
      min-width: 0;
      gap: 6px;
      padding: 0 0 0 8px;
      font-size: $content-size;
      font-weight: 400;
      color: var(--el-text-color-regular);
    }
  }

  &.is-visible .column-option__check :deep(.el-checkbox__label) {
    color: var(--el-text-color-primary);
  }

  &__label {
    overflow: hidden;
    line-height: 20px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  &__lock {
    flex: none;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &--ghost {
    background: color-mix(in srgb, var(--el-color-primary) 9%, transparent);
    > * {
      opacity: 0.34;
    }
  }

  &--dragging {
    background-color: var(--el-bg-color-overlay);
    box-shadow: var(--el-box-shadow-light);
    opacity: 1 !important;
    cursor: grabbing;
  }
}
</style>
