<template>
  <el-popover
    v-if="!source?.denied"
    ref="popover"
    v-model:visible="visible"
    :reference-el="menuAnchor"
    :popper-options="popperOptions"
    :show-arrow="false"
    :hide-after="0"
    :persistent="false"
    :trigger-keys="[]"
    :fallback-placements="['bottom-end', 'top-start', 'top-end']"
    :width="labelFilter ? 320 : searchable ? 250 : 'max-content'"
    placement="bottom-start"
    role="dialog"
    :trigger="[]"
    popper-class="el-table-filter column-filter-popper"
    @before-enter="open"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="column-filter-menu el-table__column-filter-trigger"
        :class="{ 'is-filtered': active }"
        :aria-label="translateElement('el.table.filterLabel', { column: column.label || '' })"
        :aria-expanded="visible"
        @click.stop="visible = !visible"
        @mousedown.prevent.stop
        @keydown.down.prevent.stop="visible = true"
      >
        <el-icon><svg-icon icon-class="column-filter" /></el-icon>
      </button>
    </template>
    <div class="column-filter-content" @keydown.esc.stop.prevent="close" @click.stop>
      <LabelSearch
        v-if="labelFilter"
        :visible="visible"
        :model-value="labelFilter.selected"
        @update:model-value="applySelection"
      />
      <div
        v-else
        class="label-filter"
        @keydown.up.stop="moveFocus($event, -1)"
        @keydown.down.stop="moveFocus($event, 1)"
      >
        <el-input
          v-if="searchable"
          ref="search"
          v-model="query"
          clearable
          class="label-filter__search"
          :placeholder="$t('Search')"
          :aria-label="$t('Search')"
          @keydown.enter.stop="selectMatch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <ul
          ref="list"
          v-loading="loading"
          class="label-filter__list"
          :aria-busy="loading"
          :class="{ 'using-keyboard': usingKeyboard }"
          @pointermove="usingKeyboard = false"
          @keydown="usingKeyboard = true"
        >
          <li
            v-for="option in options"
            :key="option.value == null ? 'all' : 'value:' + option.value"
          >
            <button
              type="button"
              class="label-filter__option el-table-filter__list-item"
              :class="{ 'is-active': option.checked }"
              :aria-pressed="option.checked"
              @click="select(option)"
            >
              <PlatformIcon v-if="option.platform" class="option-icon" :src="option.logo" />
              <img v-else-if="option.logo" class="option-icon" :src="option.logo" alt="" />
              <FilterValueIcon
                v-else-if="option.icon"
                class="option-icon"
                :icon="option.icon"
                :column="column"
                :field="column.prop"
                :value="option.value"
              />
              <span>{{ option.text }}</span>
            </button>
          </li>
          <li v-if="!options.length || !matches.length" class="label-filter__empty" role="status">
            <span v-if="!loading">{{ $t('NoData') }}</span>
          </li>
        </ul>
      </div>
    </div>
  </el-popover>
</template>

<script setup>
import { computed, inject, nextTick, ref, useTemplateRef, watch } from 'vue'
import { autoUpdate } from '@floating-ui/dom'
import { useLocale } from 'element-plus'
import { FOCUS_AFTER_RELEASED } from 'element-plus/es/components/focus-trap/index.mjs'
import { focusFromShortcut } from '@/components/Settings/inputModality'
import { filterPopperOptions, menuReference } from '@/components/Table/actionMenu'
import { catalogue } from '@/components/Table/AutoDataSearch/nameOptions.js'
import LabelSearch from '@/components/Table/ListTable/TableAction/LabelSearch.vue'
import FilterValueIcon from '@/components/Table/FilterValueIcon.vue'
import { choiceIcon, choiceLogo } from '@/components/Table/TagSearch/fieldIcon'
import { loadPlatformIcon } from '@/utils/jms/index'
import { orderPlatformOptions } from '@/utils/jms/platformOrder'
import {
  checkedFirst,
  focusDropdownSearch,
  keepDropdownFocus,
  moveDropdownFocus
} from '@/utils/vue/dropdownSearch'

const props = defineProps({
  column: { type: Object, required: true },
  labelFilter: Object,
  listUrl: String,
  selected: { type: Array, default: () => [] }
})
const emit = defineEmits(['change'])
const isConditionBarEmpty = inject('isConditionBarEmpty', () => false)
const { t: translateElement } = useLocale()
const popover = useTemplateRef('popover')
const trigger = useTemplateRef('trigger')
const menuAnchor = computed(() => {
  const button = trigger.value
  const label = button?.closest('th')?.querySelector('.column-header-content > span')
  return menuReference(button, label)
})
const search = useTemplateRef('search')
const list = useTemplateRef('list')
const popperOptions = filterPopperOptions({ alignEdges: true })
const visible = ref(false)
const loading = ref(false)
const query = ref('')
const keyword = computed(() => query.value.trim())
const source = computed(() => {
  const remote = props.column.remoteFilter
  return remote && catalogue(remote.source, props.listUrl)
})
const protocols = computed(() => props.column.remoteFilter?.source.kind === 'protocol_pairs')
const platform = computed(() => props.column.remoteFilter?.source.kind === 'platform')
const usingKeyboard = ref(false)
const active = computed(() => !!(props.labelFilter?.selected.length || props.selected.length))
// Remote suggestions are only a sample. Count local choices before adding "All" or filtering.
const searchable = computed(() => !!source.value || props.column.filters?.length >= 5)
const items = computed(() => {
  if (!source.value) return props.column.filters || []
  const rows = source.value.items.map(({ value, label, platformLogo }) => ({
    value,
    name: label,
    text: label,
    logo: platformLogo
  }))
  return platform.value ? orderPlatformOptions(rows) : rows
})
// A new keyword replaces the ten suggestions, not the user's other selections.
const selection = computed(() => {
  const key = (value) => (platform.value ? String(value).toLowerCase() : String(value))
  const byValue = new Map(items.value.map(({ value }) => [key(value), value]))
  return new Set(props.selected.map((entry) => byValue.get(key(entry)) ?? entry))
})
const choices = computed(() => {
  const field = { value: props.column.prop, type: 'choice', listUrl: props.listUrl?.split('?')[0] }
  const rows = [...items.value]
  if (source.value && !keyword.value) {
    for (const value of selection.value) {
      if (!rows.some((row) => row.value === value)) {
        rows.push({ value, text: props.column.remoteFilter.labels.get(value) ?? String(value) })
      }
    }
  }
  return rows
    .map(({ text, value, logo }) => ({
      text,
      value,
      platform: platform.value,
      icon: protocols.value ? undefined : choiceIcon(field, value),
      logo: platform.value
        ? logo || loadPlatformIcon(text, text.toLowerCase())
        : protocols.value
          ? undefined
          : choiceLogo(field, value),
      checked: selection.value.has(value)
    }))
    .sort(checkedFirst)
})
const matches = computed(() => {
  const term = keyword.value.toLowerCase()
  if (!term || source.value) return choices.value
  return choices.value.filter(({ text, value }) =>
    [text, value].some((part) => String(part).toLowerCase().includes(term))
  )
})
const options = computed(() => {
  if (loading.value) return []
  // "All" clears the filter. Keep it first, outside the sortable search results.
  return [
    {
      text: translateElement('el.table.clearFilter'),
      icon: protocols.value ? undefined : 'nav-grid',
      checked: !active.value
    },
    ...matches.value
  ]
})

watch(selection, () => {
  if (visible.value && usingKeyboard.value) keepDropdownFocus(list.value)
})

watch(query, () => {
  if (list.value) list.value.scrollTop = 0
})

watch([visible, source, keyword], ([shown, remote, term], _, onCleanup) => {
  if (!shown || !remote) return
  loading.value = true
  let cancelled = false
  async function load() {
    await remote.load(term)
    if (cancelled) return
    loading.value = false
    if (remote.keyword == null) visible.value = false
  }
  let timer
  if (term) timer = setTimeout(load, 250)
  else load()
  onCleanup(() => {
    cancelled = true
    clearTimeout(timer)
    remote.cancel()
    loading.value = false
  })
})

// A closing popover must not restore focus over the next column's filter.
function preserveNextFilterFocus(event) {
  const next = document.activeElement?.closest('.column-filter-popper')
  if (next && next !== event.currentTarget) event.preventDefault()
}

// Keep the menu aligned on layout changes, but dismiss it on table scroll.
watch(
  () => visible.value && popover.value?.popperRef?.popperInstanceRef,
  (instance, previous, onCleanup) => {
    if (!instance) return
    // The header moves only when the whole condition bar appears or disappears.
    onCleanup(watch(isConditionBarEmpty, close))
    const { reference, popper } = instance.state.elements
    popper.addEventListener(FOCUS_AFTER_RELEASED, preserveNextFilterFocus, { once: true })
    const button = trigger.value
    const table = button.closest('.el-data-table__body')
    const viewport = table?.querySelector('.el-table__body-wrapper .el-scrollbar__wrap')
    const left = viewport?.scrollLeft
    let top = viewport?.scrollTop
    function dismissOnScroll({ target }) {
      // The body may scroll independently of the header. Ignore the menu's own
      // scrollport and other panels, including the tree alongside the table.
      if (target !== viewport && !target.contains(button)) return
      if (target === viewport && target.scrollLeft === left) {
        // Opening from a chip reveals the column before the scroll event fires.
        if (target.scrollTop === top) return
        // Applying a filter resets the list to its first row.
        if (target.scrollTop === 0 && table.getAttribute('aria-busy') === 'true') {
          top = 0
          return
        }
      }
      visible.value = false
    }
    document.addEventListener('scroll', dismissOnScroll, true)
    onCleanup(() => document.removeEventListener('scroll', dismissOnScroll, true))
    onCleanup(
      autoUpdate(reference, popper, instance.update, {
        ancestorScroll: false,
        ancestorResize: false,
        elementResize: false
      })
    )
  },
  { flush: 'post' }
)

async function open() {
  if (props.labelFilter) return
  query.value = ''
  usingKeyboard.value = false
  await nextTick()
  if (!visible.value) return
  if (searchable.value) {
    focusDropdownSearch(search.value)
  } else {
    const initial = list.value?.querySelector('.is-active') || list.value?.querySelector('button')
    initial?.focus({ preventScroll: true })
  }
  if (list.value) list.value.scrollTop = 0
}

function close() {
  visible.value = false
  focusFromShortcut(trigger.value)
}

function moveFocus(event, direction) {
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  usingKeyboard.value = true
  // Start at the first match when moving down from the search input.
  const current =
    event.target === search.value?.input ? list.value.querySelector('button') : event.target
  moveDropdownFocus(list.value, 'button:enabled', current, direction)
}

function selectMatch(event) {
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  if (!options.value.length || !matches.value.length) return
  if (!query.value.trim()) return moveFocus(event, 1)
  select(matches.value[0])
}

function select({ value, text }) {
  // Both false and zero are valid choices.
  if (value == null) return applySelection([])
  props.column.remoteFilter?.labels.set(value, text)
  if (!props.column.multiLookup) return applySelection([value])
  const next = new Set(selection.value)
  if (!next.delete(value)) next.add(value)
  applySelection([...next])
}

function applySelection(values) {
  // Close before the first condition inserts the bar and moves the header.
  if (isConditionBarEmpty()) close()
  if (props.labelFilter) props.labelFilter.apply(values)
  else emit('change', values)
}
</script>

<style lang="scss">
@use '@/styles/dropdown-menu' as menu;

.el-popover.el-popper.column-filter-popper {
  @include menu.panel;
  display: flex;
  min-width: min(144px, calc(100vw - 16px));
  max-width: calc(100vw - 16px);
  padding: menu.$padding-y menu.$padding-x;
  overflow: hidden;
  font-size: menu.$font-size;
  line-height: 18px;

  // Hide the menu before the header moves with the condition bar.
  &.el-fade-in-linear-leave-active {
    visibility: hidden;
    pointer-events: none;
    transition: none;
  }

  ul.label-filter__list {
    padding: 0;
    margin: 0;
    list-style: none;
    max-height: min(8 * menu.$row-height, calc(100dvh - 108px));
  }

  .label-filter__list > .el-loading-mask {
    --el-loading-spinner-size: 14px;
    background-color: var(--el-bg-color-overlay);
    transition: none;

    .circular {
      display: block;
      margin-inline: auto;
    }

    .path {
      stroke: var(--dropdown-muted-color);
      stroke-width: 4px;
    }

    @media (prefers-reduced-motion: reduce) {
      .circular,
      .path {
        animation: none;
      }
    }
  }

  .label-filter__option {
    gap: 10px;
  }

  .label-filter__search {
    .el-input__wrapper {
      padding-inline-start: 10px;
    }
    .el-input__prefix .el-icon {
      font-size: 14px;
      margin-inline-end: 10px;
    }
  }

  .column-filter-content {
    display: flex;
    width: 100%;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
  }
}
</style>
