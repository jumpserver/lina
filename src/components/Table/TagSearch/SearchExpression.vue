<template>
  <div ref="root" class="filter-field" @click.self="focus" @keydown="onKey">
    <button
      v-button-tooltip="$t('Search')"
      class="search-submit"
      type="button"
      :aria-label="$t('Search')"
      @mousedown.prevent
      @click="submit()"
    >
      <svg-icon icon-class="search" />
    </button>
    <div class="search-input">
      <div
        ref="paint"
        aria-hidden="true"
        class="search-paint"
        :style="{ transform: 'translateX(-' + scroll + 'px)' }"
      >
        <span v-for="(part, i) in painted" :key="i" :class="part.type">{{ part.text }}</span>
      </div>
      <input
        ref="input"
        v-button-tooltip.verbatim="searchHint"
        :value="draft"
        :placeholder="$t('Search')"
        :aria-label="$t('Search')"
        :aria-description="$t('SearchShortcutPlaceholder')"
        :aria-expanded="open"
        :aria-controls="open ? menuId : undefined"
        :aria-activedescendant="open && focusedIndex >= 0 ? menuId + '-' + focusedIndex : undefined"
        :aria-invalid="!!error"
        :aria-errormessage="open && error ? menuId + '-error' : undefined"
        :class="{ composing }"
        role="combobox"
        aria-autocomplete="list"
        :aria-keyshortcuts="'/ Escape ' + clearSearchShortcut.aria"
        autocomplete="off"
        spellcheck="false"
        enterkeyhint="search"
        @focus="onFocus"
        @blur="onBlur"
        @beforeinput="preventNestedGroup"
        @input="onInput"
        @compositionstart="composing = true"
        @compositionend="onCompositionEnd"
        @click.stop="onEditorClick"
        @keyup="updateCaret(false)"
        @select="updateCaret(false)"
        @scroll="updateScroll"
      />
    </div>
    <button
      v-if="draft"
      v-button-tooltip="{ content: $t('Clear'), shortcut: clearSearchShortcut.label }"
      class="clear-draft"
      type="button"
      :aria-label="$t('Clear')"
      :aria-keyshortcuts="clearSearchShortcut.aria"
      @mousedown.prevent
      @click="reset(true)"
    >
      <el-icon><CircleCloseFilled /></el-icon>
    </button>
    <kbd v-else-if="!focused" class="keydown-focus" aria-hidden="true">/</kbd>
    <Teleport to="body">
      <div
        v-if="open"
        :id="menuId"
        ref="menu"
        data-tooltip-boundary="right"
        tabindex="-1"
        :class="[
          'tag-search-field-popper',
          fieldMenuClass,
          { 'is-keyboard': active >= 0, 'is-operator': ['mode', 'join'].includes(items[0]?.kind) }
        ]"
        :style="position"
        :role="items.length ? 'listbox' : undefined"
        :aria-label="items[0]?.kind === 'mode' ? $t('SearchOperatorTitle') : $t('Search')"
        @mousedown="onMenuMouseDown"
        @blur="onBlur"
        @keydown.esc="onKey"
      >
        <div v-if="error" :id="menuId + '-error'" class="search-error" role="alert">
          {{ $tooltipText(error) }}
        </div>
        <div v-if="loadingChoices && !items.length && !error" class="heading" role="status">
          {{ $t('Loading') }}
        </div>
        <div v-else-if="emptySuggestions && !items.length && !error" class="heading" role="status">
          {{ $t('NoData') }}
        </div>
        <template v-for="section in sections" :key="section.kind">
          <div v-if="section.offset || error" class="divider" role="presentation" />
          <div
            class="suggestion-group"
            :class="{ 'join-options': section.kind === 'join' }"
            role="presentation"
          >
            <button
              v-for="(item, i) in section.rows"
              :key="item.kind === 'field' ? item.label : item.value"
              :id="menuId + '-' + (section.offset + i)"
              type="button"
              tabindex="-1"
              class="suggestion"
              role="option"
              :class="{
                'is-active': focusedIndex === section.offset + i,
                'is-selected': item.selected,
                'is-field': item.kind === 'field'
              }"
              :aria-selected="!!item.selected"
              :aria-disabled="item.disabled || undefined"
              :aria-description="item.meaning || item.description"
              v-button-tooltip="item.description"
              @pointermove="pointOption(item, section.offset + i, $event)"
              @pointerleave="pointed = -1"
              @click.stop="choose(item)"
            >
              <span class="suggestion-title">
                <PlatformIcon
                  v-if="item.platformLogo"
                  :src="item.platformLogo"
                  class="suggestion-icon choice-icon"
                  width="14"
                  height="14"
                  draggable="false"
                />
                <img
                  v-else-if="item.logo"
                  :src="item.logo"
                  class="suggestion-icon choice-icon"
                  width="14"
                  height="14"
                  alt=""
                  draggable="false"
                />
                <FilterValueIcon
                  v-else-if="item.kind === 'choice' && item.icon"
                  :icon="item.icon"
                  :field="
                    context.field.catalogue || context.field.tree ? undefined : context.field.value
                  "
                  :value="item.value"
                  class="suggestion-icon choice-icon"
                />
                <svg-icon
                  v-else-if="item.icon"
                  :icon-class="item.icon"
                  class="suggestion-icon"
                  :class="{ 'field-icon': item.kind === 'field' }"
                  aria-hidden="true"
                />
                <span v-button-tooltip.overflow.verbatim="item.label" class="label">{{
                  item.label
                }}</span>
              </span>
              <span
                v-if="showSearchFieldKeys && item.kind === 'field' && item.label !== item.value"
                v-button-tooltip.overflow.verbatim="item.value"
                class="key"
                >{{ item.value }}</span
              >
            </button>
          </div>
        </template>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useStore } from 'vuex'
import { useZIndex } from 'element-plus'
import { autoUpdate, computePosition, flip, hide, offset, shift, size } from '@floating-ui/dom'
import i18n from '@/i18n/i18n'
import settings from '@/settings'
import { clearSearchShortcut } from '@/components/Settings/searchShortcut'
import { SUGGESTION_LIMIT } from '../AutoDataSearch/nameOptions'
import FilterValueIcon from '../FilterValueIcon.vue'
import { choiceIcon, choiceLogo, fieldIcon } from './fieldIcon'
import { groupDraft, joinAtCaret } from './logic'
import {
  canOr,
  canRepeat,
  choiceFor,
  fieldSyntax,
  formatExpression,
  isChoice,
  matchIcons,
  matchingModes,
  parseExpression,
  quoteValue,
  searchValue,
  tokenize
} from './expression'

const props = defineProps({
  schema: { type: Object, required: true },
  conditions: { type: Array, required: true },
  applyDraft: { type: Function, required: true },
  searchConfig: { type: Object, required: true },
  fieldMenuClass: { type: String, default: '' },
  alignFieldMenuRight: Boolean
})
const emit = defineEmits(['interaction-change', 'blur', 'edit'])
const { nextZIndex } = useZIndex()
const menuId = 'list-search-' + useId()
const root = ref()
const input = ref()
const paint = ref()
const menu = ref()
const draft = ref('')
const caret = ref(0)
const scroll = ref(0)
const composing = ref(false)
const focused = ref(false)
const dismissed = ref(false)
const active = ref(-1)
const pointed = ref(-1)
const error = ref('')
const loadingChoices = ref(false)
const editing = ref(null)
const acceptedPrefix = ref(-1)
const typedPrefix = ref(false)
const position = ref({})
const store = useStore()
const showSearchFieldKeys = computed(
  () => settings.showSearchFieldKeys && store.state.common.debugDev
)
const searchHint = computed(() => {
  if (focused.value || draft.value) return ''
  if (props.searchConfig.operators?.length === 0) {
    return [...props.schema.labels.values()].join(' · ')
  }
  const fields = (props.searchConfig.fields || [])
    .map((field) => field.label || field.name)
    .filter(Boolean)
  return [fields.join(' · '), i18n.t('SearchContainsAnyPlaceholder')].filter(Boolean).join('\n')
})
const parsed = computed(() => tokenize(draft.value, props.schema))

const painted = computed(() => {
  const parts = []
  let start = 0
  for (const range of parsed.value.highlights) {
    if (start < range.start) parts.push({ start, text: draft.value.slice(start, range.start) })
    parts.push({
      start: range.start,
      type: range.type,
      text: draft.value.slice(range.start, range.end)
    })
    start = range.end
  }
  if (start < draft.value.length) parts.push({ start, text: draft.value.slice(start) })
  return parts
})

const context = computed(() => {
  const { clauses } = parsed.value
  const pos = caret.value
  const clause = clauses.find((item) => item.end >= pos) || clauses.at(-1)
  const term = clause.terms.find((item) => item.end >= pos) || clause.terms.at(-1)
  const raw = draft.value.slice(term.start, Math.min(term.end, pos)).trim()
  return { ...clause, term, raw, pos }
})

// The tokenizer resolves the comparison for exclusions before lookup.
// A plain colon on a positive exact-only field still needs confirmation.
function exactSource({ field, mode, symbol }) {
  if (
    field.catalogue &&
    mode === 'exact' &&
    symbol === '=' &&
    matchingModes(field).some((item) => item.operator === 'exact')
  ) {
    return field.catalogue
  }
}
const catalogue = computed(() => {
  const { pos, valueStart, raw, term, field } = context.value
  if (!focused.value || dismissed.value || composing.value || pos < valueStart) return
  const source = exactSource(context.value)
  if (!source || field.exclude) return source
  // Selecting a field with an exclusion alternative can prefill "=" while
  // the operator menu is still open. Wait for the user's choice.
  if (
    !raw &&
    !term.or &&
    !typedPrefix.value &&
    acceptedPrefix.value !== valueStart &&
    field.allowExclude !== false &&
    props.schema.pairs.has(field.value)
  ) {
    return
  }
  return source
})
const emptySuggestions = computed(() => {
  const source = catalogue.value
  return (
    source && !source.pending && !source.denied && source.keyword != null && !source.items.length
  )
})
let suggestionTimer
watch([catalogue, () => context.value.raw], ([source, raw], [previous]) => {
  clearTimeout(suggestionTimer)
  if (previous !== source) previous?.cancel()
  if (!source || source.denied) return
  const { field } = context.value
  const keyword = searchValue(field, raw)
  const exact = choiceFor(field, raw)
  if (exact && (!field.protocolPairs || exact.label === keyword)) {
    source.remember(exact)
    return
  }
  if (!keyword) return source.load()
  source.cancel()
  suggestionTimer = setTimeout(() => source.load(keyword), 250)
})
onBeforeUnmount(() => {
  clearTimeout(suggestionTimer)
  catalogue.value?.cancel()
})

// Most choices come from OPTIONS. A lazy tree may need a server lookup for
// nodes that have not yet been expanded. Typing must not change the sidebar.
let pending
let lookupTimer
function cancelLookup() {
  clearTimeout(lookupTimer)
  pending?.abort()
  pending = null
  loadingChoices.value = false
}
async function lookup(field, keyword) {
  cancelLookup()
  const controller = new AbortController()
  pending = controller
  loadingChoices.value = !field.tree
  try {
    const available = await field.search(keyword, controller.signal)
    return available !== false && !controller.signal.aborted
  } catch {
    if (!controller.signal.aborted) error.value = i18n.t('LoadFailed')
    return false
  } finally {
    if (pending === controller) cancelLookup()
  }
}
onBeforeUnmount(cancelLookup)
watch([draft, caret, focused, dismissed, composing], () => {
  cancelLookup()
  const { field, raw } = context.value
  if (
    !field.search ||
    !raw ||
    !focused.value ||
    dismissed.value ||
    composing.value ||
    (!field.tree && choiceFor(field, raw))
  ) {
    return
  }
  lookupTimer = setTimeout(() => lookup(field, raw), 250)
})

function fieldLabel(key) {
  return props.schema.labels.get(key) || key
}

function fieldPrefix(key, symbol = props.schema.defaultSymbols.get(key), label = fieldLabel(key)) {
  const excluded = symbol === '-'
  const { prefix, separator } = fieldSyntax(
    excluded ? props.schema.defaultSymbols.get(key) : symbol,
    excluded
  )
  return prefix + label + separator
}

// Keep operators at the end of a field search. Before the first value they
// explain the syntax, but cannot insert a leading AND or OR.
function fieldItems(word, previous, { append = false, afterOr = false } = {}) {
  const negative = word.startsWith('-')
  const prefix = word.startsWith('^')
  const required = joinAtCaret(parsed.value, caret.value)
  const nextJoin = required || 'AND'
  let available = props.schema.fields
  if (afterOr || (append && nextJoin === 'OR')) {
    available = previous.field.allowOr
      ? available.filter((field) => field.allowOr)
      : [previous.field]
  }
  if (negative) {
    available = available.filter(
      (field) => field.allowExclude !== false && props.schema.pairs.has(field.value)
    )
    word = word.slice(1)
  }
  if (prefix) {
    available = available.filter((field) =>
      matchingModes(field).some((item) => item.symbol === '^')
    )
    word = word.slice(1)
  }
  if (append && !word && !negative && !prefix) available = []
  const fields = available
    .map((field) => ({
      kind: 'field',
      label: field.displayName ? field.label : fieldLabel(field.value),
      value: negative ? props.schema.pairs.get(field.value) : field.value,
      icon: fieldIcon(field),
      description: field.helpText,
      symbol: negative ? '-' : prefix ? '^' : field.defaultSymbol,
      appendTo: append ? previous : undefined,
      nextJoin,
      afterOr
    }))
    .filter((item) => matches(item, word))
  if (negative || prefix) return fields
  const joins = joinItems(previous?.field || props.schema.keyword, previous?.mode || 'icontains')
  if (props.schema.pairs.size && !afterOr && (!append || nextJoin !== 'OR')) {
    joins.push({
      kind: 'join',
      label: i18n.t('SearchJoinExclude'),
      description: i18n.t('SearchOperatorExclude'),
      icon: 'action-remove',
      value: 'EXCLUDE'
    })
  }
  return [
    ...fields,
    ...joins
      .filter((item) => !required || item.value === required || item.value === 'EXCLUDE')
      .filter((item) => matches(item, word))
      .map((item) => ({
        ...item,
        previous: append ? previous : null,
        disabled: !append && item.value !== 'EXCLUDE'
      }))
  ]
}

function matches(item, word) {
  return [item.value, item.label].some((value) =>
    String(value).toLowerCase().includes(word.toLowerCase())
  )
}

function joinItems(field, mode) {
  const results = []
  if (props.schema.fields.length || canRepeat(field, mode)) {
    const all = mode === 'icontains' && canRepeat(field, mode)
    results.push({
      kind: 'join',
      label: i18n.t('SearchJoinAnd'),
      meaning: i18n.t('SearchOperatorContainsAll'),
      description: all ? i18n.t('SearchContainsAllPlaceholder') : undefined,
      icon: 'search-and',
      value: 'AND'
    })
  }
  if (canOr(field, mode) || field.allowOr) {
    results.push({
      kind: 'join',
      label: i18n.t('SearchJoinOr'),
      meaning:
        mode === 'exact' ? i18n.t('SearchOperatorEqualsAny') : i18n.t('SearchOperatorContainsAny'),
      description:
        mode === 'exact'
          ? i18n.t('SearchEqualsAnyPlaceholder')
          : i18n.t('SearchContainsAnyPlaceholder'),
      icon: 'search-or',
      value: 'OR'
    })
  }
  return results
}

const suggestions = computed(() => {
  if (!focused.value || composing.value || dismissed.value || error.value) return []
  const { start, field, valueStart, raw, pos, end, mode, terms, term, closeAt } = context.value
  const keyword = field.value === 'search'
  if (pos < valueStart) return fieldItems(draft.value.slice(start, pos))
  const startingField = keyword && terms.length === 1
  const previous = startingField && parsed.value.clauses.findLast((clause) => clause.end < start)
  if (startingField && (!raw || !/\s/u.test(draft.value[pos - 1]))) {
    // Prefer a whole label such as “IP 地址” over treating IP as a keyword.
    const matches = fieldItems(raw, previous)
    if (matches.length || !raw) return matches
  }

  // A completed value stays quiet until a space. A partial next word narrows
  // both the fields and the available joins without becoming part of the value.
  if (raw && (pos === draft.value.length || pos === closeAt)) {
    const tail = draft.value.slice(term.textStart, pos)
    const ending = /\s$/u.test(tail)
    if (ending || !choiceFor(field, raw)) {
      const from = Math.max(term.textStart, pos - props.schema.keyLengths[0] - 1)
      for (const space of draft.value.slice(from, pos).matchAll(/\s+/gu)) {
        const at = from + space.index
        const word = draft.value.slice(at + space[0].length, pos)
        if (ending && word) continue
        const results = fieldItems(
          word,
          { field, mode, end: at, valueStart, closeAt },
          { append: true }
        )
        const completed = draft.value.slice(0, at) + (closeAt === pos ? ')' : '')
        if (results.length && !parseExpression(completed, props.schema).error) {
          return results
        }
      }
    }
  }
  if (startingField) return []

  // After an enumerated value, OR offers the remaining values directly.
  // Other eligible fields follow them for a cross-field alternative.
  let alternatives = []
  if (
    !keyword &&
    term.or &&
    pos === end &&
    acceptedPrefix.value !== term.start &&
    (canOr(field, mode) || field.allowOr)
  ) {
    const candidates = fieldItems(
      raw,
      { field, mode, end: term.start - 2, valueStart },
      { afterOr: true }
    )
    if (!raw || (candidates.length && !choiceFor(field, raw))) {
      if ((!isChoice(field) && !field.catalogue) || !canOr(field, mode)) return candidates
      alternatives = candidates.filter((item) => item.kind === 'field')
    }
  }
  const modeSelected =
    field.catalogue &&
    (field.exclude || (typedPrefix.value && (context.value.symbol !== ':' || mode !== 'exact')))
  if (
    !keyword &&
    !term.or &&
    !raw &&
    terms.length === 1 &&
    acceptedPrefix.value !== valueStart &&
    !modeSelected
  ) {
    const counterpart = field.allowExclude !== false && props.schema.pairs.get(field.value)
    const excludeMode = counterpart && {
      kind: 'mode',
      label: i18n.t('SearchOperatorExclude'),
      icon: matchIcons.exclude,
      value: '-',
      field: field.exclude ? field : props.schema.names.get(counterpart.toLowerCase()),
      selected: !!field.exclude
    }
    // A leading minus fixes the mode until the user removes it.
    if (excludeMode?.selected) return [excludeMode]
    const modes = matchingModes(field)
    // Keep a manually typed colon editable, even for exact-only fields.
    // Selecting the suggested operator is the only action that rewrites it.
    const typedColon = context.value.symbol === ':' && mode === 'exact'
    if (counterpart || (!isChoice(field) && (modes.length > 1 || typedColon))) {
      const labels = {
        icontains: i18n.t('SearchOperatorContains'),
        exact: i18n.t('SearchOperatorEquals'),
        startswith: i18n.t('SearchOperatorStartsWith')
      }
      const descriptions = {
        icontains: i18n.t('SearchContainsPlaceholder'),
        exact: i18n.t('SearchExactPlaceholder'),
        startswith: i18n.t('SearchStartsWithPlaceholder')
      }
      const options = modes.map((item) => ({
        kind: 'mode',
        label: labels[item.operator],
        value: item.symbol,
        description: descriptions[item.operator],
        selected: item.operator === mode,
        field,
        icon: matchIcons[item.operator]
      }))
      if (excludeMode) options.push(excludeMode)
      const order = [':', '-', '^', '=']
      return options.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value))
    }
  }
  // Node choices are search results. Opening the field must not mirror the sidebar.
  if (field.tree && !raw) return []
  const results = []
  const multiple = canOr(field, mode)
  const choices = field.children || (catalogue.value && field.candidates)
  if (choices?.length) {
    const complete = choiceFor(field, raw)
    if (
      complete &&
      raw &&
      pos === term.textStart + term.text.length &&
      !field.tree &&
      (!field.protocolPairs || raw === complete.label)
    ) {
      return []
    }
    // An OR continuation can span the automatic split after the second join.
    // Hide values already picked on either side when editing the same field.
    const { clauses } = parsed.value
    const sameValues = clauses.every((clause, index) => !index || clause.inherited)
    const existing = sameValues ? clauses.flatMap((clause) => clause.terms) : terms
    const used = new Set(
      existing.filter((entry) => entry !== term).map((entry) => choiceFor(field, entry.text)?.value)
    )
    for (const child of choices) {
      if (used.has(child.value)) continue
      const label = field.choiceNames.labels.get(String(child.value))
      if (field.tree) {
        if (
          field.search ? child.keyword !== raw : !label.toLowerCase().includes(raw.toLowerCase())
        ) {
          continue
        }
      } else if (!field.catalogue && !complete && !matches({ value: child.value, label }, raw)) {
        continue
      }
      results.push({
        kind: 'choice',
        icon: field.protocolPairs ? undefined : choiceIcon(field, child.value),
        platformLogo: child.platformLogo,
        logo: field.protocolPairs ? undefined : choiceLogo(field, child.value),
        label,
        value: String(child.value),
        multiple,
        description: field.tree ? child.path : undefined
      })
      if (field.tree && results.length >= SUGGESTION_LIMIT) break
    }
  }
  return results.concat(alternatives)
})
// Offer a literal search where a field prefix is ambiguous, or as an
// explicit way out of a syntax error. Never reinterpret an invalid filter on Enter.
const items = computed(() => {
  const rows = suggestions.value
  if (
    !focused.value ||
    composing.value ||
    dismissed.value ||
    !props.schema.keyword.operators.length
  ) {
    return rows
  }
  const { clauses } = parsed.value
  if (clauses.length !== 1 || clauses[0].field.value === 'search') return rows
  const prefix =
    typedPrefix.value &&
    !clauses[0].field.exclude &&
    clauses[0].valueStart === draft.value.length &&
    caret.value === draft.value.length &&
    acceptedPrefix.value < 0
  // Do not flash an empty suggestion popup during an optional permission check.
  if (!error.value && (!prefix || catalogue.value?.denied || catalogue.value?.pending)) return rows
  return [
    ...rows,
    {
      kind: 'literal',
      value: draft.value.trim(),
      label: i18n.t('SearchAsText'),
      icon: 'search'
    }
  ]
})

// Opening a menu under a stationary pointer must not intercept Enter.
function pointOption(item, index, event) {
  if (event.pointerType === 'touch') return
  active.value = -1
  pointed.value = !item.disabled && ['mode', 'join', 'literal'].includes(item.kind) ? index : -1
}

const focusedIndex = computed(() => {
  if (active.value >= 0) return active.value
  if (pointed.value >= 0) return pointed.value
  return items.value.findIndex((item) => item.kind === 'mode' && item.selected)
})
const sections = computed(() => {
  const rows = items.value
  if (!rows.length) return []
  const split = rows.findIndex((item) => item.kind !== rows[0].kind)
  if (split < 0) return [{ kind: rows[0].kind, offset: 0, rows }]
  return [
    { kind: rows[0].kind, offset: 0, rows: rows.slice(0, split) },
    { kind: rows[split].kind, offset: split, rows: rows.slice(split) }
  ]
})
const open = computed(
  () =>
    focused.value &&
    !dismissed.value &&
    !composing.value &&
    (!!error.value || loadingChoices.value || emptySuggestions.value || items.value.length > 0)
)
watch(
  () => focused.value || !!draft.value,
  (value) => emit('interaction-change', value)
)

// A fresh result list starts at the top. Wait for the active row and the
// final popover height before scrolling, including when ↑ reopens the menu.
watch(items, () => {
  if (menu.value) menu.value.scrollTop = 0
})
watch(
  [active, () => position.value.visibility],
  () => {
    if (active.value < 0 || position.value.visibility !== 'visible') return
    menu.value?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' }
)

function updateScroll() {
  scroll.value = input.value?.scrollLeft || 0
}
function updateCaret(show) {
  const pos = input.value.selectionStart
  if (pos !== caret.value || show) {
    active.value = pointed.value = -1
    caret.value = pos
    if (show) dismissed.value = false
  }
  updateScroll()
}
function onEditorClick() {
  acceptedPrefix.value = -1
  updateCaret(true)
}
function onFocus() {
  focused.value = true
  updateCaret(true)
}
function onMenuMouseDown(event) {
  // Keep the caret for option clicks, but allow selecting text in a side hint.
  if (!event.target.closest('.button-tooltip')) event.preventDefault()
}
function onBlur({ relatedTarget }) {
  if (relatedTarget && (relatedTarget === menu.value || relatedTarget === input.value)) return
  focused.value = false
  emit('blur')
}
function onCompositionEnd() {
  composing.value = false
  onInput()
}
function preventNestedGroup(event) {
  if (event.isComposing || composing.value || !['(', '（'].includes(event.data)) return
  const { value, selectionStart, selectionEnd } = event.target
  const proposed = value.slice(0, selectionStart) + event.data + value.slice(selectionEnd)
  if (tokenize(proposed, props.schema).error !== 'SearchNestedGroup') return
  event.preventDefault()
  dismissed.value = false
  error.value = i18n.t('SearchNestedGroup')
}
function onInput() {
  const editor = input.value
  draft.value = editor.value
  // Only hand-typed prefixes need the option to search for their literal text.
  typedPrefix.value = editor.selectionStart === editor.value.length && /[:：=]$/u.test(editor.value)
  if (!composing.value) {
    const { selectionStart, selectionEnd } = editor
    let from = selectionStart
    let to = selectionEnd
    // Replace only a parsed field separator. Names, quoted values and bare
    // keywords may contain colons of their own. The caret stays in place.
    for (const { field, symbol, valueStart } of parsed.value.clauses) {
      if (field.exclude && symbol === '=' && /[:：]/u.test(draft.value[valueStart - 1])) {
        draft.value = draft.value.slice(0, valueStart - 1) + '=' + draft.value.slice(valueStart)
      }
    }
    for (const { type, start, end } of parsed.value.highlights.slice().reverse()) {
      if (type !== 'join' || draft.value.slice(start, end).toLowerCase() !== 'all') continue
      draft.value = draft.value.slice(0, start) + 'OR' + draft.value.slice(end)
      if (from >= end) from--
      if (to >= end) to--
    }
    const { text, start, end } = groupDraft(draft.value, parsed.value, from, to)
    draft.value = text
    if (editor.value !== draft.value) {
      editor.value = draft.value
      editor.setSelectionRange(start, end)
    }
  }
  acceptedPrefix.value = -1
  error.value =
    !composing.value && parsed.value.error === 'SearchNestedGroup'
      ? i18n.t('SearchNestedGroup')
      : ''
  if (!draft.value) setEditing(null)
  updateCaret(true)
}

function setEditing(group) {
  editing.value = group
  emit('edit', group)
}
function write(text, pos = text.length) {
  typedPrefix.value = false
  const grouped = groupDraft(text, tokenize(text, props.schema), pos)
  draft.value = grouped.text
  pos = grouped.start
  input.value.value = draft.value
  input.value.focus({ preventScroll: true })
  input.value.setSelectionRange(pos, pos)
  error.value = ''
  updateCaret(true)
}

function replace(start, end, value) {
  write(draft.value.slice(0, start) + value + draft.value.slice(end), start + value.length)
}

function appendClause(previous, pos, join, prefix = '') {
  // Keep the closing bracket on the same side of the caret. Only a user
  // who moves past it (ArrowRight or ')') starts a sibling group.
  const before = draft.value.slice(0, previous.end).trimEnd()
  const next = before + ' ' + join + ' ' + prefix
  write(next + draft.value.slice(pos), next.length)
}

function choose(item) {
  if (item.disabled) return
  if (item.kind === 'literal') return submit(JSON.stringify(item.value))
  const { start, valueStart, term, end, pos } = context.value
  acceptedPrefix.value = -1
  if (item.kind === 'field') {
    const prefix = fieldPrefix(item.value, item.symbol, item.label)
    if (item.appendTo) {
      appendClause(item.appendTo, pos, item.nextJoin, prefix)
    } else if (item.afterOr) {
      const gap = context.value.openAt === term.start - 1 ? '' : ' '
      replace(term.start, pos, gap + prefix)
    } else {
      const rangeEnd = start === valueStart ? end : valueStart
      const gap = start === valueStart && start > 0 && context.value.openAt == null ? ' ' : ''
      replace(start, rangeEnd, gap + prefix)
    }
  } else if (item.kind === 'mode') {
    const prefix = fieldPrefix(
      item.field.value,
      item.value,
      item.field.displayName ? item.field.label : undefined
    )
    acceptedPrefix.value = start + prefix.length
    replace(start, valueStart, prefix)
  } else if (item.kind === 'choice') {
    context.value.field.catalogue?.remember(item)
    // Replace just the value at the caret. Only an explicit OR or comma
    // starts another value, and a new selection never toggles an old one.
    const space =
      term.or && context.value.openAt !== term.start - 1
        ? ' '
        : draft.value.slice(term.start, term.textStart)
    replace(term.start, term.textStart + term.text.length, space + quoteValue(item.label))
    if (!item.multiple) return submit()
  } else if (item.value === 'EXCLUDE') {
    // Negation belongs to the following field, not to the previous value.
    if (item.previous) appendClause(item.previous, pos, 'AND', '-')
    else replace(start, pos, start && context.value.openAt == null ? ' -' : '-')
  } else {
    appendClause(item.previous, pos, item.value)
  }
}

function onKey(event) {
  // Keep native keyboard activation on the submit and clear buttons.
  if (event.target !== input.value && event.target !== menu.value) return
  if (composing.value || event.isComposing || event.keyCode === 229) return
  const { key } = event
  if (
    (key === ')' || key === '）') &&
    context.value.closeAt === caret.value &&
    input.value.selectionStart === input.value.selectionEnd
  ) {
    event.preventDefault()
    input.value.setSelectionRange(caret.value + 1, caret.value + 1)
    updateCaret(true)
    return
  }
  if (key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    active.value = pointed.value = -1
    dismissed.value = true
    event.target.blur()
    return
  }
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    dismissed.value = false
    const enabled = items.value.flatMap((item, index) => (item.disabled ? [] : [index]))
    const n = enabled.length
    if (!n) return
    event.preventDefault()
    event.stopPropagation()
    const current = enabled.indexOf(focusedIndex.value)
    pointed.value = -1
    active.value =
      enabled[key === 'ArrowDown' ? (current + 1) % n : current <= 0 ? n - 1 : current - 1]
  }
  if (key === 'Enter' || (key === 'Tab' && !event.shiftKey && open.value && active.value >= 0)) {
    event.preventDefault()
    event.stopPropagation()
    // Confirm the highlighted operator, or submit a complete expression.
    const item = open.value && items.value[focusedIndex.value]
    if (!item) return submit()
    return choose(item)
  }
}

function focus() {
  input.value.focus({ preventScroll: true })
  updateCaret(true)
}
function reset(show = false) {
  setEditing(null)
  draft.value = error.value = ''
  typedPrefix.value = false
  caret.value = scroll.value = 0
  acceptedPrefix.value = active.value = pointed.value = -1
  dismissed.value = !show
  if (show) write('')
}
// Removing a chip ends its edit, but never clears a separate draft.
watch(
  () => props.conditions,
  (conditions) => {
    if (editing.value && !conditions.some((tag) => tag.groupId === editing.value)) reset()
  }
)

function edit(conditions, group) {
  reset()
  setEditing(group)
  const text = formatExpression(conditions, false, props.schema)
  write(text, text.endsWith(')') ? text.length - 1 : text.length)
}
async function submit(text = draft.value) {
  if (composing.value) return
  focus()
  if (!text.trim()) return
  // A pasted expression can be submitted before its display names have
  // resolved. Reuse any in-flight requests and ignore a superseded draft.
  if (text === draft.value) {
    const missing = new Map()
    for (const clause of parsed.value.clauses) {
      const { field, terms } = clause
      const source = exactSource(clause)
      if (!source || source.namesOnly || source.denied) continue
      for (const { text: raw } of terms) {
        if (!raw) continue
        const choice = choiceFor(field, raw)
        if (choice) {
          source.remember(choice)
          continue
        }
        if (!missing.has(source)) missing.set(source, new Set())
        missing.get(source).add(searchValue(field, raw))
      }
    }
    if (missing.size) {
      clearTimeout(suggestionTimer)
      const current = (source) =>
        draft.value === text &&
        !dismissed.value &&
        focused.value &&
        parsed.value.clauses.some((clause) => exactSource(clause) === source)
      await Promise.all(
        [...missing].map(async ([source, keywords]) => {
          for (const keyword of keywords) {
            if (!current(source) || source.denied) return
            await source.load(keyword)
            const match = source.items.find((item) =>
              [item.label, item.value].some(
                (value) => String(value).toLowerCase() === keyword.toLowerCase()
              )
            )
            if (match) source.remember(match)
          }
        })
      )
      await nextTick()
      if (![...missing.keys()].every(current)) return
    }
  }
  let result = parseExpression(text, props.schema)
  if (result.error === 'SearchInvalidChoice' && result.field.search) {
    const loaded = await lookup(result.field, result.value)
    if (!loaded || draft.value !== text) return
    result = parseExpression(text, props.schema)
  }
  if (result.error) {
    const field = result.field
    const label =
      field &&
      field.value !== 'search' &&
      (field.displayName ? field.label : fieldLabel(field.value))
    if (result.error === 'SearchInvalidChoice') {
      error.value = i18n.t('SearchInvalidFieldChoice', { field: label })
      return
    }
    const messages = {
      SearchInvalidExpression: i18n.t('SearchInvalidExpression'),
      SearchMixedLogic: i18n.t('SearchMixedLogic'),
      SearchNestedGroup: i18n.t('SearchNestedGroup'),
      SearchTooManyAlternatives: i18n.t('SearchTooManyAlternatives'),
      SearchInvalidUUID: i18n.t('SearchInvalidUUID'),
      SearchUnknownField: i18n.t('SearchUnknownField'),
      SearchUnsupportedOr: i18n.t('SearchUnsupportedOr'),
      SearchUnsupportedAnd: i18n.t('SearchUnsupportedAnd')
    }
    const message = messages[result.error]
    error.value = label && parsed.value.clauses.length > 1 ? label + ' · ' + message : message
    return
  }
  // A valid draft may exceed the limit when combined with previous chips.
  const issue = props.applyDraft({ conditions: result.conditions, group: editing.value })
  if (issue) {
    error.value = i18n.t(issue)
    return
  }
  reset()
}

// Only the initial field list starts at the edge of the control. Further
// fields and joins follow the caret, including inside a parenthesized group.
const menuStart = computed(() => {
  if (error.value) return null
  const item = items.value[0]
  const { start, valueStart, term, pos } = context.value
  if (item?.kind === 'literal') return null
  if (item?.kind === 'field' || item?.kind === 'join') {
    const first = !start && !item.afterOr && !item.appendTo && !item.previous
    return first ? null : pos
  }
  if (item?.kind !== 'mode') return term.textStart
  // The minus has already fixed the mode. Confirm it at the caret after
  // the field, rather than under the minus at the start of the clause.
  if (draft.value[start] === '-') return pos
  return draft.value[start] === '^' ? start : valueStart - 1
})

// Measure the actual painted text so mixed CJK/Latin input and suggestions
// use the same cursor position, even in the middle of a token.
function textLeft(pos) {
  const index = painted.value.findLastIndex((part) => part.start <= pos)
  const token = paint.value.children[index]
  if (!token || pos === draft.value.length) return paint.value.getBoundingClientRect().right
  const offset = pos - painted.value[index].start
  if (!offset) return token.getBoundingClientRect().left
  const range = document.createRange()
  range.setStart(token.firstChild, offset)
  range.collapse(true)
  return range.getBoundingClientRect().left
}

function menuLeft(reference) {
  if (menuStart.value === null) return reference.getBoundingClientRect().left
  const box = input.value.getBoundingClientRect()
  return Math.max(box.left, Math.min(textLeft(menuStart.value), box.right))
}

// Native scrolling can run before the clear button appears, or reset on blur.
// Correct only a clipped caret after Vue has rendered the new text and width.
function revealCaret() {
  const editor = input.value
  if (
    !editor ||
    !focused.value ||
    composing.value ||
    editor.selectionStart !== editor.selectionEnd
  ) {
    return
  }
  if (editor.scrollWidth > editor.clientWidth) {
    const x = textLeft(editor.selectionStart) - paint.value.getBoundingClientRect().left
    const width = editor.clientWidth - parseFloat(getComputedStyle(editor).paddingInlineEnd)
    if (x > editor.scrollLeft + width) editor.scrollLeft = Math.ceil(x - width)
    else if (x < editor.scrollLeft) editor.scrollLeft = Math.floor(x)
  }
  updateScroll()
}
watch([draft, caret, focused, composing], revealCaret, { flush: 'post' })
watch(focused, (visible, _, onCleanup) => {
  if (!visible || typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(revealCaret)
  observer.observe(input.value)
  onCleanup(() => observer.disconnect())
})

watch(
  menu,
  (panel, _, onCleanup) => {
    if (!panel) return
    const reference = root.value.closest('.auto-data-search') || root.value
    const zIndex = nextZIndex()
    position.value = { visibility: 'hidden', zIndex }
    const reposition = async () => {
      const left = menuLeft(reference)
      const { x, y, middlewareData } = await computePosition(reference, panel, {
        strategy: 'fixed',
        placement: 'bottom-start',
        middleware: [
          offset(({ rects }) => ({
            crossAxis: left - rects.reference.x,
            mainAxis: 4
          })),
          flip({ padding: 8, crossAxis: false, flipAlignment: false }),
          size({
            padding: 8,
            apply({ rects, availableHeight, availableWidth }) {
              // Let the menu shrink first, then shift just enough to keep the
              // operator icon and label readable at the viewport edge.
              const matchControl = props.alignFieldMenuRight && menuStart.value === null
              const limit = matchControl ? rects.reference.width : 350
              const min =
                menuStart.value === null
                  ? 0
                  : Math.min(132, document.documentElement.clientWidth - 16)
              const width = Math.max(min, Math.min(limit, availableWidth)) + 'px'
              panel.style.setProperty('--field-menu-max-width', width)
              if (props.alignFieldMenuRight) panel.style.width = matchControl ? width : ''
              panel.style.maxHeight = Math.max(0, Math.min(320, availableHeight)) + 'px'
            }
          }),
          shift({ padding: 8 }),
          hide()
        ]
      })
      if (panel !== menu.value) return
      position.value = {
        zIndex,
        left: x + 'px',
        top: y + 'px',
        visibility: middlewareData.hide?.referenceHidden ? 'hidden' : 'visible'
      }
    }
    // A new prefix can move the anchor without resizing either element.
    // Typing more of the same value doesn't require a new layout measurement.
    const prefix = () => (menuStart.value === null ? null : draft.value.slice(0, menuStart.value))
    // Wait for the paint layer to follow the caret. Changing the popup's
    // width inside its own ResizeObserver callback causes a loop in WebKit.
    let frame
    function schedulePosition() {
      if (frame != null) return
      frame = requestAnimationFrame(() => {
        frame = null
        if (menu.value !== panel) return
        reposition().catch((error) => {
          if (menu.value !== panel) return
          dismissed.value = true
          console.warn('Could not position search suggestions', error)
        })
      })
    }
    onCleanup(watch([prefix, scroll], schedulePosition, { flush: 'post' }))
    onCleanup(autoUpdate(reference, panel, schedulePosition))
    onCleanup(() => cancelAnimationFrame(frame))
  },
  { flush: 'post' }
)

defineExpose({ focus, reset, edit })
</script>

<style scoped lang="scss">
@use '@/styles/mixin';
@use '@/styles/dropdown-menu' as menu;
@use './syntax';

.filter-field {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  width: 100%;
  height: 100%;
  padding-right: var(--jms-input-padding-inline, 11px);
  cursor: text;
  color: var(--el-text-color-regular);
  font-size: 13px;
  box-sizing: border-box;
}

.search-input {
  @include syntax.input-palette;
  position: relative;
  overflow: hidden;
  min-width: 0;
  flex: 1;
  input,
  .search-paint {
    display: block;
    font: inherit;
    font-kerning: none;
    letter-spacing: normal;
    line-height: 24px;
    height: 24px;
    white-space: pre;
    border: 0;
    padding: 0;
    margin: 0;
  }
  input {
    position: relative;
    width: 100%;
    outline: none;
    color: transparent;
    caret-color: var(--el-text-color-primary);
    background: transparent;
    // The native caret scrolls earlier while the paint layer can still show
    // the next characters (notably the automatically inserted closing bracket).
    &:focus {
      box-sizing: border-box;
      padding-inline-end: min(3ch, 33%);
    }
    &::selection {
      color: var(--el-text-color-primary);
      background: color-mix(in srgb, var(--search-value) 20%, var(--el-bg-color));
    }
    &::placeholder {
      color: var(--el-text-color-placeholder);
    }
    &.composing {
      color: inherit;
      background: var(--el-bg-color);
    }
  }
  .search-paint {
    position: absolute;
    pointer-events: none;
    width: max-content;
    inset: 0 auto auto 0;
    @include syntax.tokens;
    .value {
      background: var(--search-value-bg);
      border-radius: 3px;
    }
  }
}
.search-submit {
  @include mixin.search-input-action($hover-bg: transparent);
  width: 28px;
  height: 26px;
  margin-left: 2px;
  background-color: transparent;
  font-size: var(--list-search-icon-size, 15px);
  &:focus-visible {
    outline-offset: -1px;
  }
}
.clear-draft {
  @include mixin.search-input-action;
  margin-right: -4px;
}
.keydown-focus {
  pointer-events: none;
  user-select: none;
  font-family: inherit;
}

@container list-search (width < 190px) {
  .filter-field {
    padding-right: 6px;
  }
  .search-submit {
    width: 22px;
    margin-left: 0;
  }
}
kbd {
  @include mixin.search-shortcut-key;
}
.tag-search-field-popper {
  @include menu.colors;
  @include syntax.join-palette;
  @include menu.panel;
  $row-inset: 8px;
  --field-menu-max-width: min(350px, 100vw - 16px);
  position: fixed;
  padding: menu.$padding-y menu.$padding-x;
  scroll-padding-block: menu.$padding-y;
  width: max-content;
  min-width: min(var(--field-menu-width, 220px), var(--field-menu-max-width));
  max-width: var(--field-menu-max-width);
  &.is-operator {
    min-width: min(156px, var(--field-menu-max-width));
  }
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
  color: var(--dropdown-text-color);
  font-size: menu.$font-size;
  .suggestion-group {
    display: grid;
    grid-template-columns: minmax(0, 1fr) fit-content(54%);
    grid-auto-rows: max-content;
    column-gap: 8px;
  }
  .join-options {
    color: var(--search-join);
  }
  .divider {
    @include menu.divider;
    margin-block: 7px 8px;
    background: var(--el-border-color-light);
  }
  .heading {
    @include menu.heading($row-inset);
    color: var(--dropdown-muted-color);
  }
  .search-error {
    padding: $row-inset;
    line-height: 18px;
    color: var(--el-color-danger);
  }
  &:not(.is-keyboard):not(.is-operator) .suggestion-group:not(.join-options) .suggestion:hover {
    background: var(--dropdown-item-bg);
  }
  .suggestion {
    appearance: none;
    background: transparent;
    border: 0;
    text-align: start;
    font: inherit;
    color: inherit;
    @include mixin.dropdown-item;
    -webkit-tap-highlight-color: transparent;
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-columns: subgrid;
    column-gap: 8px;
    align-items: center;
    padding: 0 $row-inset;
    height: menu.$row-height;
    font-weight: 400;
    cursor: pointer;
    &[aria-disabled='true'] {
      opacity: 0.7;
      cursor: default;
    }
    &.is-active,
    &:not([aria-disabled='true']):active {
      background: var(--dropdown-item-bg);
    }
    .suggestion-title {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .suggestion-icon {
      flex: none;
      font-size: 14px;
      color: inherit;
      &.field-icon,
      &.choice-icon {
        color: var(--dropdown-muted-color);
      }
    }
    .key,
    .label {
      min-width: 0;
      line-height: 18px;
      text-align: start;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .suggestion-title:only-child {
      grid-column: 1 / -1;
    }
    &.is-field .label {
      color: var(--el-text-color-regular);
      color: color-mix(in srgb, var(--dropdown-text-color) 40%, var(--dropdown-muted-color));
    }
    .key {
      font-size: 11px;
      color: var(--dropdown-muted-color);
    }
  }
}
</style>
