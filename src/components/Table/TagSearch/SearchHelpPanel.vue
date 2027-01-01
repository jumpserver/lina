<template>
  <div
    ref="panel"
    class="search-help-panel"
    :class="{ 'is-pinned': pinned, 'is-dragging': dragging }"
    :style="panelStyle"
    role="dialog"
    aria-modal="false"
    :tabindex="pinned ? -1 : undefined"
    :aria-labelledby="sectionPrefix + 'title'"
    @pointermove="move"
    @pointerup="stop"
    @pointercancel="stop"
    @lostpointercapture="stop"
  >
    <div class="help-heading">
      <span :id="sectionPrefix + 'title'" class="help-resource">{{ helpTitle }}</span>
      <button
        v-if="pinned"
        type="button"
        class="help-move"
        :aria-label="$t('ListSearchTips.MoveHelp')"
        @pointerdown="start($event, false)"
        @keydown="nudge($event, false)"
      >
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true">
          <circle
            v-for="n in 6"
            :key="n"
            :cx="3 + 5 * ((n - 1) % 3)"
            :cy="n <= 3 ? 3.5 : 8.5"
            r="1.15"
          />
        </svg>
      </button>
      <button
        v-button-tooltip="pinLabel"
        type="button"
        class="help-pin"
        :aria-label="pinLabel"
        @mousedown.prevent
        @click.stop="togglePin"
      >
        <svg-icon v-if="pinned" icon-class="action-close" aria-hidden="true" />
        <SearchPinIcon v-else />
      </button>
    </div>
    <div ref="body" class="search-help-details" :class="{ 'single-only': singleOnly }">
      <section
        v-for="section in tip.sections"
        :key="section.id"
        class="guide-section"
        :class="section.id"
      >
        <div class="search-tips-section" role="heading" aria-level="3">
          <button
            type="button"
            class="section-toggle"
            :aria-expanded="!collapsed.has(section.id)"
            :aria-controls="sectionPrefix + section.id"
            @mousedown.prevent
            @click.stop="toggleSection(section.id, $event.currentTarget)"
          >
            <span>{{ section.title }}</span>
            <svg-icon icon-class="tree-chevron" aria-hidden="true" />
          </button>
        </div>
        <div
          v-show="!collapsed.has(section.id)"
          :id="sectionPrefix + section.id"
          :class="section.shortcuts ? 'help-shortcuts' : 'guide-rows'"
        >
          <template v-if="section.id === 'fields' && !collapsed.has(section.id)">
            <el-input
              v-model="fieldQuery"
              class="reference-filter"
              type="search"
              size="small"
              prefix-icon="Search"
              clearable
              autocomplete="off"
              spellcheck="false"
              :data-allow-global-search="pinned ? '' : undefined"
              :placeholder="$t('ListSearchTips.SearchFields')"
              :aria-label="$t('ListSearchTips.SearchFields')"
              @keydown.enter.stop
              @keydown.esc="clearFieldQuery"
            />
            <dl v-if="filteredFields.length" class="field-reference">
              <div v-for="field in filteredFields" :key="field.label" class="reference-row">
                <dt>
                  <svg-icon :icon-class="field.icon" aria-hidden="true" />
                  <span>{{ field.label }}</span>
                  <code class="reference-key" dir="ltr">{{ field.value }}</code>
                </dt>
                <dd>
                  <div class="reference-comparisons">
                    <template v-for="group in field.modeGroups" :key="group.label">
                      <span v-if="group.label" class="case-label">{{ group.label }}</span>
                      <div class="reference-modes">
                        <span v-for="mode in group.modes" :key="mode.icon">
                          {{ mode.label }}
                          <svg-icon :icon-class="mode.icon" aria-hidden="true" />
                        </span>
                      </div>
                    </template>
                  </div>
                  <div v-if="field.lookup" class="reference-lookup">{{ field.lookup }}</div>
                  <div
                    v-for="choice in field.choices"
                    :key="choice.label"
                    class="reference-choices"
                  >
                    <span v-if="field.choices.length > 1" class="reference-comparison">{{
                      choice.label
                    }}</span>
                    {{ choice.text }}
                  </div>
                </dd>
              </div>
            </dl>
            <div v-else class="reference-empty" role="status">
              {{ $t('GlobalSearch.NoResults') }}
            </div>
          </template>
          <template v-for="row in section.rows" :key="row.operator ?? row.label">
            <div v-if="row.subsection" class="help-subheading" role="heading" aria-level="4">
              {{ row.subsection }}
            </div>
            <span
              class="help-label"
              :class="{
                join: row.join,
                operator: row.operator,
                indented: row.indented || row.join,
                'help-subheading': row.heading
              }"
              :role="row.heading ? 'heading' : undefined"
              :aria-level="row.heading ? 4 : undefined"
            >
              <span>{{ row.label }}</span>
              <svg-icon v-if="row.icon" :icon-class="row.icon" aria-hidden="true" />
            </span>
            <span class="help-description" :class="{ 'keyword-fields': row.fieldList }">
              <span v-if="row.intro" class="example-intro">{{ row.intro }}</span>
              <code v-if="row.exampleParts">
                <ConditionText :parts="row.exampleParts" />
              </code>
              <i18n-t
                v-if="row.fieldList"
                keypath="ListSearchTips.PressEnterWithFields"
                scope="global"
              >
                <template #fields>
                  <span
                    v-for="(name, index) in row.fieldList.names"
                    :key="name"
                    class="keyword-entry"
                  >
                    <span class="keyword-field">{{ name }}</span
                    ><template v-if="index < row.fieldList.names.length - 1">{{
                      row.fieldList.separator
                    }}</template>
                  </span>
                </template>
              </i18n-t>
              <ConditionText v-else-if="row.descriptionParts" :parts="row.descriptionParts" />
              <LiteralSearchShortcut v-if="row.literalShortcut" />
            </span>
            <ConditionText v-if="row.noteParts" class="lookup-note" :parts="row.noteParts" />
          </template>
          <dl v-for="(group, name) in section.shortcuts" :key="name" class="shortcut-group">
            <template v-for="shortcut in group" :key="shortcut.label">
              <dt>{{ shortcut.label }}</dt>
              <dd class="shortcut-keys">
                <code v-if="shortcut.command" class="shortcut-command">{{ shortcut.command }}</code>
                <SearchKeycaps v-else :shortcut="shortcut.keys" />
                <template v-if="shortcut.alternate">
                  {{ $t('Or') }}
                  <SearchKeycaps :shortcut="shortcut.alternate" />
                </template>
              </dd>
            </template>
          </dl>
        </div>
      </section>
    </div>
    <button
      v-if="pinned"
      type="button"
      class="help-resize"
      :aria-label="$t('ListSearchTips.ResizeHelp')"
      @pointerdown="start($event, true)"
      @keydown="nudge($event, true)"
    >
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 10 10 2M7 10l3-3" /></svg>
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import i18n from '@/i18n/i18n'
import SearchPinIcon from '../ListTable/TableAction/SearchPinIcon.vue'
import ConditionText from './ConditionText.vue'
import LiteralSearchShortcut from './LiteralSearchShortcut.vue'
import SearchKeycaps from './SearchKeycaps.vue'
import { matchesOption } from './fields'

const props = defineProps({
  tip: { type: Object, required: true },
  fields: { type: Array, required: true },
  pinned: { type: Object, default: null }
})
const emit = defineEmits(['pin', 'unpin', 'section-change'])
const sectionPrefix = 'search-guide-' + useId() + '-'
const helpTitle = computed(() =>
  props.tip.resourceTitle
    ? i18n.t('ListSearchTips.ResourceHelpTitle', { resource: props.tip.resourceTitle })
    : i18n.t('ListSearchTips.HelpTitle')
)
const collapsed = ref(new Set(props.pinned?.collapsed ?? props.tip.sections.map(({ id }) => id)))
const singleOnly = computed(
  () => !collapsed.value.has('single') && collapsed.value.size === props.tip.sections.length - 1
)
const fieldQuery = ref(props.pinned?.fieldQuery ?? '')
const filteredFields = computed(() => {
  const word = fieldQuery.value.trim()
  if (!word) return props.fields
  return props.fields.filter((field) =>
    matchesOption(word, field.label, field.value, field.excludeKey)
  )
})

function clearFieldQuery(event) {
  if (event.isComposing || !fieldQuery.value) return
  event.stopPropagation()
  event.preventDefault()
  fieldQuery.value = ''
}

let resized = false
const panel = ref(null)
const body = ref(null)
const bounds = shallowRef(null)
const dragging = shallowRef(null)
const pinLabel = computed(() =>
  props.pinned ? i18n.t('ListSearchTips.UnpinHelp') : i18n.t('ListSearchTips.PinHelp')
)
const panelStyle = computed(() => {
  if (!bounds.value) return
  const { x, y, width, height } = bounds.value
  return {
    left: x + 'px',
    top: y + 'px',
    width: width + 'px',
    height: height + 'px'
  }
})

// Size the guide below the current field input, without pulling scrolled cards
// back into view as the list shrinks. A manually resized panel keeps its size.
watch(fieldQuery, async (query) => {
  const view = body.value
  const offset = view.scrollTop
  await nextTick()
  if (!panel.value || resized) return
  const start = view.firstElementChild.getBoundingClientRect().top
  const end = view.lastElementChild.getBoundingClientRect().bottom
  const top = Math.min(offset, view.querySelector('.fields').getBoundingClientRect().top - start)
  const height = end - start - top
  if (props.pinned) {
    fitToContent(height)
    await nextTick()
  } else {
    view.style.maxHeight = query && top ? height + 'px' : ''
  }
  view.scrollTop = top
})

let borderFlash
function highlight() {
  borderFlash?.cancel()
  const accent = 'var(--el-color-primary)'
  borderFlash = panel.value.animate(
    [
      { borderColor: accent },
      { borderColor: accent, offset: 0.35 },
      { borderColor: 'var(--guide-border)' }
    ],
    { duration: 800, easing: 'ease-out' }
  )
}

// When only the first card is open, its text can scroll independently on a short screen.
function scrollArea() {
  return singleOnly.value ? body.value.querySelector('.single .guide-rows') : body.value
}

function togglePin() {
  if (props.pinned) return emit('unpin')
  const { x, y, width, height } = panel.value.getBoundingClientRect()
  const { scrollTop, scrollHeight, clientHeight } = scrollArea()
  const atEnd = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1
  const stack =
    panel.value.dataset.placement === 'bottom-start'
      ? {
          menuHeight: panel.value.parentElement.offsetHeight,
          guideHeight: belowHeight(0),
          above: panel.value.parentElement.dataset.tooltipExtend === 'top'
        }
      : null
  emit('pin', {
    tip: props.tip,
    fieldQuery: fieldQuery.value,
    collapsed: [...collapsed.value],
    x,
    y,
    width,
    height,
    stack,
    scrollTop: atEnd ? scrollHeight : scrollTop
  })
}

async function toggleSection(id, trigger) {
  body.value.style.maxHeight = ''
  const opening = collapsed.value.delete(id)
  if (!opening) {
    // Keep focus inside the menu when collapsing the focused search field.
    if (trigger.closest('.guide-section').contains(document.activeElement)) {
      trigger.focus({ preventScroll: true })
    }
    collapsed.value.add(id)
  }
  if (!props.pinned) emit('section-change')
  await nextTick()
  if (!panel.value) return
  if (props.pinned && !resized) {
    fitToContent()
    await nextTick()
  }
  if (!opening || !body.value) return
  // A new card may extend beyond the viewport. Scroll only the guide, never the list.
  const card = trigger.closest('.guide-section').getBoundingClientRect()
  const viewport = body.value.getBoundingClientRect()
  const offset = Math.min(card.top - viewport.top, card.bottom - viewport.bottom)
  if (offset > 0) body.value.scrollTop += offset
}

// Measure all rows even when a smaller viewport has already clipped the body.
function contentHeight(rowsHeight = body.value.scrollHeight) {
  const el = panel.value
  const style = getComputedStyle(el)
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  const area = scrollArea()
  const hidden = area === body.value ? 0 : area.scrollHeight - area.clientHeight
  return el.offsetHeight - el.clientHeight + padding + rowsHeight + hidden
}

function fitToContent(rowsHeight) {
  const stack = pinnedStack.value
  const limit = stack?.above ? stack.guideHeight : Infinity
  fit({ ...bounds.value, height: Math.min(contentHeight(rowsHeight), limit) }, true)
}

// Anchor to the initial view. Expanding a long reference must not push the
// guide up or resize the suggestions above it.
let initialHeight
function place({ x, y, placement, rects, availableHeight }, gap) {
  const el = panel.value
  const menu = el.parentElement
  const viewport = window.visualViewport
  const left = x - (viewport?.offsetLeft ?? 0)
  const right = (viewport?.width ?? document.documentElement.clientWidth) - left - menu.offsetWidth
  const side = left > right ? 'left' : 'right'
  const width = el.offsetWidth
  const stacked = Math.max(left, right) < width + gap + 8
  el.dataset.placement = (stacked ? 'bottom' : side) + '-start'
  initialHeight ??= contentHeight()
  const above = placement.startsWith('top')

  if (stacked) {
    const dx = Math.max(8 - left, Math.min(0, menu.offsetWidth + right - width - 8))
    el.style.left = dx - menu.clientLeft + 'px'
    el.style.top = 'calc(100% + ' + (gap + menu.clientTop) + 'px)'
    // Floating UI measures again when the menu changes its number of rows.
    const space = Math.max(0, availableHeight - menu.offsetHeight - gap)
    el.style.maxHeight = (above ? Math.min(initialHeight, space) : space) + 'px'
    return initialHeight + gap
  }

  const dx = side === 'left' ? -width - gap : menu.offsetWidth + gap
  el.style.left = dx - menu.clientLeft + 'px'
  // The guide can use the full viewport beside the input. When the caret
  // puts it over the input, keep it on the same side as the suggestions.
  const anchor = rects.reference
  const overlaps = x + dx < anchor.x + anchor.width && x + dx + width > anchor.x
  const top = (viewport?.offsetTop ?? 0) + 8
  const height = (viewport?.height ?? document.documentElement.clientHeight) - 16
  const limit = Math.max(0, overlaps ? availableHeight : height)
  const guideHeight = Math.min(initialHeight, limit)
  const dy = above ? menu.offsetHeight - guideHeight : 0
  const offset = overlaps ? dy : Math.max(top - y, Math.min(dy, top + height - y - guideHeight))
  const space = overlaps && above ? guideHeight : top + height - y - offset
  el.style.maxHeight = Math.max(0, Math.min(limit, space)) + 'px'
  el.style.top = offset - menu.clientTop + 'px'
  return 0
}

function belowHeight(gap) {
  if (panel.value.dataset.placement !== 'bottom-start') return 0
  return Math.min(initialHeight, parseFloat(panel.value.style.maxHeight)) + gap
}

// A pinned guide below the suggestions keeps its space until it is moved.
const pinnedStack = computed(() => {
  const pin = props.pinned
  if (pin?.stack && pin.x === bounds.value.x && pin.y === bounds.value.y) return pin.stack
})

// Returning to the start of a query can put the next heading under a pinned
// guide. Keep the guide fixed and move the menu to the nearest free side.
function menuLeft(x, y, menu, gap) {
  const pin = bounds.value
  if (y >= pin.y + pin.height || y + menu.offsetHeight <= pin.y) return x
  const before = pin.x - menu.offsetWidth - gap
  const after = pin.x + pin.width + gap
  if (x <= before || x >= after) return x
  const viewport = window.visualViewport
  const left = (viewport?.offsetLeft ?? 0) + 8
  const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 16
  const fitsAfter = after + menu.offsetWidth <= right
  if (before >= left && (!fitsAfter || x - before < after - x)) return before
  return fitsAfter ? after : x
}

defineExpose({ highlight, place, belowHeight, pinnedStack, menuLeft })

// Keep the pin and both handles reachable, including with a soft keyboard open.
function fit({ x, y, width, height }, resize = false) {
  const viewport = window.visualViewport
  const left = (viewport?.offsetLeft ?? 0) + 8
  const top = (viewport?.offsetTop ?? 0) + 8
  const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 16
  const bottom = top + (viewport?.height ?? document.documentElement.clientHeight) - 16
  width = Math.min(Math.max(220, width), right - (resize ? x : left))
  height = Math.min(Math.max(106, height), bottom - (resize ? y : top))
  bounds.value = {
    x: Math.max(left, Math.min(x, right - width)),
    y: Math.max(top, Math.min(y, bottom - height)),
    width,
    height
  }
}

function start(event, resize) {
  if (!event.isPrimary || event.button !== 0 || dragging.value) return
  event.preventDefault()
  event.currentTarget.setPointerCapture(event.pointerId)
  dragging.value = {
    id: event.pointerId,
    resize,
    origin: bounds.value,
    x: event.clientX,
    y: event.clientY
  }
}

function adjust(origin, resize, dx, dy) {
  if (resize) {
    resized = true
    fit({ ...origin, width: origin.width + dx, height: origin.height + dy }, true)
  } else fit({ ...origin, x: origin.x + dx, y: origin.y + dy })
}

function move(event) {
  const drag = dragging.value
  if (drag?.id !== event.pointerId) return
  adjust(drag.origin, drag.resize, event.clientX - drag.x, event.clientY - drag.y)
}

function stop(event) {
  if (dragging.value?.id === event.pointerId) dragging.value = null
}

function nudge(event, resize) {
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const direction = directions[event.key]
  if (!direction) return
  event.preventDefault()
  event.stopPropagation()
  const step = event.shiftKey ? 1 : 10
  adjust(bounds.value, resize, direction[0] * step, direction[1] * step)
}

function refit() {
  dragging.value = null
  fit(bounds.value)
}

if (props.pinned) {
  fit(props.pinned)
  onMounted(() => {
    scrollArea().scrollTop = props.pinned.scrollTop
    window.addEventListener('resize', refit)
    window.visualViewport?.addEventListener('resize', refit)
    window.visualViewport?.addEventListener('scroll', refit)
  })
  onBeforeUnmount(() => {
    borderFlash?.cancel()
    window.removeEventListener('resize', refit)
    window.visualViewport?.removeEventListener('resize', refit)
    window.visualViewport?.removeEventListener('scroll', refit)
  })
}
</script>

<style lang="scss" scoped>
@use '@/styles/dropdown-menu' as menu;
@use './syntax';

.search-help-panel {
  @include menu.panel;
  @include syntax.dark-fields;
  @include syntax.dark-operators;
  --guide-border: #353b44;
  --guide-label: #c8d3df;
  display: flex;
  flex-direction: column;
  background-color: #171a20;
  border-color: var(--guide-border);
  box-shadow: 0 4px 14px rgb(20 25 32 / 17%);
  color: #96a2b3;
  font-size: menu.$font-size;
  text-align: start;
  position: absolute;
  z-index: 1;
  width: min(432px, calc(100vw - 16px));
  padding: 28px 6px;
  container: help / inline-size;
  font-weight: 400;
  line-height: 18px;
  white-space: normal;
  overflow-wrap: anywhere;
  user-select: text;
  -webkit-user-select: text;

  html.dark & {
    --guide-border: var(--el-border-color);
    background-color: var(--el-bg-color-overlay);
    box-shadow: 0 6px 20px rgb(0 0 0 / 32%);
  }

  &:not(.is-pinned):not([data-placement]) {
    visibility: hidden;
  }

  &.is-pinned {
    position: fixed;
  }

  .search-help-details {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
    &::-webkit-scrollbar {
      display: none;
    }

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 12px;
    &.single-only {
      // Leave the collapsed headings reachable even below the suggestions.
      grid-template-rows: minmax(104px, 1fr);
      .single {
        grid-template-rows: auto minmax(0, 1fr);
        .guide-rows {
          overflow-y: auto;
          overscroll-behavior: contain;
          scrollbar-width: none;
          &::-webkit-scrollbar {
            display: none;
          }
        }
      }
    }
  }

  .guide-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 8px;
    padding: 6px 9px;
    border-radius: var(--list-corner-radius, 4px);
    &.single {
      background-color: rgb(103 160 217 / 17%);
    }
    &.multiple {
      background-color: rgb(154 133 205 / 18%);
    }
    &.advanced {
      background-color: rgb(79 162 150 / 17%);
    }
    &.variables {
      background-color: rgb(92 158 187 / 17%);
    }
    &.fields {
      background-color: rgb(115 143 178 / 18%);
    }
    &.shortcuts {
      background-color: rgb(255 255 255 / 10%);
    }
    .guide-rows {
      display: grid;
      // Labels and examples align within their own card, independently of the other cards.
      grid-template-columns: fit-content(28%) fit-content(45%) minmax(0, 1fr);
      gap: 4px 12px;
      @media (max-height: 840px) {
        row-gap: 3px;
      }
    }
    .example-intro {
      display: block;
      &:not(:last-child) {
        margin-bottom: 4px;
      }
    }
    .help-description,
    .help-subheading:not(.help-label),
    .lookup-note {
      grid-column: 2 / -1;
    }
    .help-subheading {
      color: var(--guide-label);
      font-size: 11px;
      font-weight: 600;
      margin-top: 4px;
      &.help-label + .help-description {
        margin-top: 4px;
      }
    }
    .help-description + .help-label.operator {
      margin-top: 4px;
    }
    .keyword-entry {
      display: inline-block;
      max-width: 100%;
      white-space: break-spaces;
    }
    .keyword-field {
      color: #76d7c4;
    }
    .lookup-note {
      font-size: 11px;
    }
    .lookup-note,
    .keyword-fields {
      // Prefer breaks between clauses or field names in CJK text.
      word-break: keep-all;
      text-wrap: balance;
    }
    code {
      background: rgb(255 255 255 / 7%);
      font: inherit;
      padding: 1px 4px;
      border-radius: var(--list-corner-radius, 4px);
    }
    .help-label {
      grid-column: 1;
      display: flex;
      align-items: flex-start;
      gap: 4px;
      color: var(--guide-label);
      &.operator {
        grid-column: 2;
        color: var(--search-operator);
        justify-content: space-between;
      }
      &.indented {
        grid-column: 2;
        @container help (min-width: 320px) {
          & + .help-description {
            grid-column: 3 / -1;
          }
        }
      }
      &.join {
        color: var(--search-join);
        font-weight: 500;
        > span {
          // Reserve the same space for AND and OR without spreading the icons to the far edge.
          min-inline-size: 2.4em;
        }
      }
      .svg-icon {
        flex: none;
        font-size: 12px;
        margin-top: 3px;
      }
    }
  }

  .reference-filter {
    grid-column: 1 / -1;
    --el-input-height: 24px;
    --el-input-bg-color: rgb(0 0 0 / 15%);
    --el-input-text-color: var(--guide-label);
    --el-input-icon-color: #96a2b3;
    --el-input-placeholder-color: #96a2b3;
    --el-input-border-color: rgb(255 255 255 / 16%);
    --el-input-hover-border-color: rgb(255 255 255 / 32%);
    --el-input-focus-border-color: var(--search-value);
    margin-bottom: 4px;

    :deep(input) {
      @include syntax.search-input;
    }
  }

  .reference-empty {
    grid-column: 1 / -1;
    padding-block: 6px;
    text-align: center;
  }

  .field-reference {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: fit-content(32%) minmax(0, 1fr);
    column-gap: 12px;
    margin: 0;
    .reference-row {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      padding-block: 5px;
      &:first-child {
        padding-top: 0;
      }
      &:last-child {
        padding-bottom: 0;
      }
    }
    dt {
      display: grid;
      grid-template-columns: 14px minmax(0, 1fr);
      align-content: start;
      column-gap: 6px;
      color: var(--guide-label);
      font-weight: 400;
      .svg-icon {
        font-size: 14px;
        margin-top: 2px;
      }
      .reference-key {
        grid-column: 2;
        justify-self: start;
        background: none;
        padding: 0;
        color: #9db9d6;
        font:
          11px/16px ui-monospace,
          SFMono-Regular,
          Menlo,
          Consolas,
          monospace;
        user-select: all;
        -webkit-user-select: all;
      }
    }
    dd {
      margin: 0;
      font-size: 11px;
    }
    .reference-comparisons:has(.case-label) {
      display: grid;
      grid-template-columns: fit-content(35%) minmax(0, 1fr);
      gap: 2px 8px;
      .reference-modes {
        grid-column: 2;
      }
    }
    .case-label {
      color: var(--guide-label);
    }
    .reference-modes {
      display: flex;
      flex-wrap: wrap;
      column-gap: 12px;
      color: var(--search-operator);
      > span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        .svg-icon {
          flex: none;
          font-size: 12px;
        }
      }
    }
    .reference-comparison {
      margin-inline-end: 6px;
      color: var(--guide-label);
    }
    @container help (width < 340px) {
      grid-template-columns: minmax(0, 1fr);
      dd {
        margin-inline-start: 20px;
      }
    }
  }

  .search-tips-section {
    font-size: 11px;
    font-weight: 600;
    color: #f6f8fb;
    line-height: 16px;
  }

  .section-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    width: calc(100% + 10px);
    margin: -4px -5px;
    padding: 4px 5px;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    font: inherit;
    color: inherit;
    text-align: start;
    background: rgb(255 255 255 / 7%);
    cursor: pointer;
    .svg-icon {
      flex: none;
      color: var(--guide-label);
      width: 8px;
      height: 8px;
      fill: none;
    }
    &[aria-expanded='true'] .svg-icon {
      transform: rotate(90deg);
    }
    @media (hover: hover) {
      &:hover {
        background: rgb(255 255 255 / 12%);
      }
    }
    &:active {
      background: rgb(255 255 255 / 17%);
    }
    &:focus-visible {
      outline: 1px solid currentColor;
      outline-offset: -2px;
    }
  }

  .help-shortcuts {
    display: grid;
    gap: 12px;
    .shortcut-group {
      margin: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) max-content;
      align-items: center;
      gap: 4px 12px;
    }
    dt,
    dd {
      margin: 0;
    }
    .shortcut-keys {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 4px;
      color: var(--guide-label);
    }
    .shortcut-command {
      color: var(--search-operator);
      font-weight: 600;
      white-space: nowrap;
    }
  }

  .help-heading {
    position: absolute;
    inset: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .help-heading > button,
  .help-resize {
    flex: none;
    z-index: 1;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: #d0d6df;
    background: transparent;
    opacity: 0.72;
    touch-action: none;
    user-select: none;
    &:focus-visible {
      outline: 1px solid currentColor;
      outline-offset: -2px;
    }
    &:hover,
    &:focus-visible,
    &:active {
      opacity: 1;
    }
  }

  .help-resource {
    // Keep the 16px grip centered until a longer title needs the space.
    box-sizing: border-box;
    min-width: calc(50% - 16px);
    padding-left: 15px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    line-height: 28px;
    font-weight: 600;
    color: var(--guide-label);
  }

  .help-pin {
    margin: 0 6px 0 auto;
    height: 24px;
    width: 24px;
    font-size: 14px;
    cursor: pointer;
    &:hover,
    &:focus-visible {
      background-color: rgb(255 255 255 / 10%);
    }
    &:active {
      background-color: rgb(255 255 255 / 16%);
    }
  }

  .help-move {
    height: 28px;
    cursor: grab;
    // The title bar remains draggable up to the close button.
    &::before {
      content: '';
      position: absolute;
      inset: 0 30px 0 0;
    }
    svg {
      color: #b6c0cb;
    }
  }
  &.is-dragging .help-move {
    cursor: grabbing;
  }

  .help-resize {
    position: absolute;
    right: 6px;
    bottom: 2px;
    width: 24px;
    height: 24px;
    cursor: nwse-resize;
    svg {
      width: 12px;
      height: 12px;
      transform: translate(2px, 2px);
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-width: 1.5;
    }
  }
}
</style>
