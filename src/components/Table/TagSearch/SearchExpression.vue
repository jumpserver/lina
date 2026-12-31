<template>
  <div ref="root" class="filter-field" @click.self="focus" @keydown="onKey">
    <button
      class="search-submit"
      type="button"
      :aria-label="$t('Search')"
      @mousedown.prevent
      @click="submit()"
    >
      <svg-icon icon-class="search" />
    </button>
    <div class="search-input">
      <input
        ref="input"
        type="search"
        :value="draft"
        :placeholder="keywordHint ? '' : $t('Search')"
        :aria-label="$t('Search')"
        :aria-description="keywordHint || $t('SearchShortcutPlaceholder')"
        :aria-describedby="open && menuTip ? menuId + '-tip' : undefined"
        :aria-expanded="open && suggestions.length > 0"
        :aria-controls="open && suggestions.length ? menuId : undefined"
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
        @mousedown.left="onEditorMouseDown"
        @focus="onFocus"
        @blur="onBlur"
        @beforeinput="onBeforeInput"
        @input="onInput"
        @compositionstart="composing = true"
        @compositionend="onCompositionEnd"
        @click.stop="onEditorClick"
        @keyup="updateCaret(false)"
        @select="updateCaret(false)"
        @scroll="updateScroll"
      />
      <!-- Password managers can treat “Username” in a placeholder or preceding text as a login label. -->
      <div
        ref="paint"
        aria-hidden="true"
        class="search-paint"
        :style="{ transform: 'translateX(-' + scroll + 'px)' }"
      >
        <span v-for="(part, i) in painted" :key="i" :class="part.type">{{ part.text }}</span>
      </div>
      <span
        v-if="keywordHint"
        aria-hidden="true"
        class="keyword-placeholder"
        v-text="keywordHint"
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
        ref="menu"
        data-tooltip-boundary="right"
        tabindex="-1"
        :class="[
          'tag-search-field-popper',
          fieldMenuClass,
          { 'is-keyboard': active >= 0, 'is-operator': suggestions[0]?.kind === 'mode' }
        ]"
        :style="position"
        @mousedown="onMenuMouseDown"
        @focusout="onBlur"
        @keydown.esc="onKey"
      >
        <SearchMenuHeading
          v-if="menuTip"
          :key="menuTip.label"
          :menu="menu"
          :tip="menuTip"
          :label-id="menuId + '-tip'"
          @help-change="helpOpen = $event"
        />
        <div v-if="error" :id="menuId + '-error'" class="search-error" role="alert">
          {{ $tooltipText(error) }}
        </div>
        <div
          v-if="suggestions.length"
          :id="menuId"
          class="suggestion-scroll"
          role="listbox"
          :aria-label="suggestions[0].kind === 'mode' ? $t('SearchOperatorTitle') : $t('Search')"
        >
          <div
            v-for="section in menuSections"
            :key="section.kind"
            class="suggestion-group"
            :class="{ 'join-options': section.kind === 'join' }"
            role="presentation"
          >
            <SearchMenuHeading
              v-if="inlineHeadings && section.tip"
              :menu="menu"
              :tip="section.tip"
              @help-change="helpOpen = $event"
            />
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
              :aria-description="item.path || item.description"
              v-button-tooltip.verbatim="!helpOpen && (item.path || $tooltipText(item.description))"
              @pointermove="pointOption(section.offset + i, $event)"
              @pointerleave="pointed = -1"
              @click.stop="onOptionClick(item)"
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
                <svg-icon
                  v-else-if="item.icon"
                  :icon-class="item.icon"
                  class="suggestion-icon"
                  :class="{
                    'field-icon': item.kind === 'field',
                    'choice-icon': item.kind === 'choice'
                  }"
                  aria-hidden="true"
                />
                <span
                  v-button-tooltip.overflow.verbatim="!helpOpen && !item.path && item.label"
                  class="label"
                  >{{ item.label }}</span
                >
              </span>
              <span
                v-if="showSearchFieldKeys && item.kind === 'field' && item.label !== item.value"
                v-button-tooltip.overflow.verbatim="!helpOpen && item.value"
                class="key"
                >{{ item.value }}</span
              >
            </button>
          </div>
        </div>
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
import { searchFieldHint } from '@/utils/vue/searchFieldHint.js'
import settings from '@/settings'
import { clearSearchShortcut, literalSearchShortcut } from '@/components/Settings/searchShortcut'
import { SUGGESTION_LIMIT } from '../AutoDataSearch/nameOptions'
import SearchMenuHeading from './SearchMenuHeading.vue'
import { choiceIcon, choiceLogo, fieldIcon } from './fieldIcon'
import { expressionLogic, groupDraft, joinAtCaret } from './logic'
import { confirmedSyntax, replaceSyntax, searchAction, trackInput } from './searchAction'
import {
  canOr,
  canRepeat,
  choiceFor,
  fieldSyntax,
  formatExpression,
  hasOpenKeywordQuote,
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
const helpOpen = ref(false)
const draft = ref('')
const syntax = ref([])
let inputSelection
const caret = ref(0)
const scroll = ref(0)
const composing = ref(false)
const focused = ref(false)
const dismissed = ref(false)
const active = ref(-1)
const pointed = ref(-1)
const error = ref('')
const editing = ref(null)
const acceptedPrefix = ref(-1)
const typedPrefix = ref(false)
const position = ref({})
const store = useStore()
const showSearchFieldKeys = computed(
  () => settings.showSearchFieldKeys && store.state.common.debugDev
)
const keywordFields = computed(() =>
  props.schema.keyword.operators.length ? props.searchConfig.fields || [] : []
)
const keywordHint = computed(() => {
  if (!focused.value || draft.value || composing.value || !keywordFields.value.length) return ''
  return searchFieldHint(keywordFields.value)
})
function tokenizeDraft(text) {
  return tokenize(text, props.schema, { keywordOnly: hasOpenKeywordQuote(text) })
}
const parsed = computed(() => tokenizeDraft(draft.value))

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

// A new outer OR distributes over an entire AND group. Every member
// of that group must be eligible for a cross-field OR.
const supportsOuterOr = computed(() => parsed.value.clauses.every((clause) => clause.field.allowOr))

// A typed join may bypass the list of supported operators. Don't offer
// another value or fetch remote suggestions for a relation that cannot run.
const invalidJoin = computed(() => {
  const { term, field, mode } = context.value
  const { blocks, joins } = parsed.value
  const { error: issue } = parseExpression(draft.value, props.schema)
  if (issue === 'SearchUnsupportedAnd') return true
  const outerOr = blocks && joins.some((join) => !join.block && join.value === 'OR')
  return (
    (term.or && !field.allowOr && !canOr(field, mode)) ||
    (outerOr && !supportsOuterOr.value) ||
    (issue === 'SearchUnsupportedOr' && !term.or)
  )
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
// A leading minus already picks the only comparison on exact-only
// exclusions with a value list. Go straight to the choices in that case.
const choosingMode = computed(() => {
  const { field, mode, symbol, term, raw, terms, valueStart } = context.value
  if (
    field.value === 'search' ||
    term.or ||
    raw ||
    terms.length !== 1 ||
    acceptedPrefix.value === valueStart
  ) {
    return false
  }
  if (field.exclude && mode === 'exact' && (isChoice(field) || field.catalogue)) {
    return matchingModes(field).length > 1
  }
  // Only a typed "=" skips the menu for a positive catalogue lookup.
  return !(field.catalogue && typedPrefix.value && symbol === '=')
})
const catalogue = computed(() => {
  const { pos, valueStart, field } = context.value
  if (
    !focused.value ||
    dismissed.value ||
    composing.value ||
    pos < valueStart ||
    invalidJoin.value
  ) {
    return
  }
  if (choosingMode.value && canExclude(field)) return
  return exactSource(context.value)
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
const lookupDone = ref(false)
function cancelLookup() {
  clearTimeout(lookupTimer)
  pending?.controller.abort()
  pending = null
  lookupDone.value = false
}
// Enter may arrive during the debounce, during the request, or after it.
// Keep one lookup for the current draft, including a completed empty result.
function lookup(field, raw) {
  const keyword = searchValue(field, raw)
  if (pending?.search === field.search && pending.keyword === keyword) return pending.promise
  cancelLookup()
  const controller = new AbortController()
  const promise = loadChoices(field, keyword, controller.signal)
  pending = { controller, promise, keyword, search: field.search }
  return promise
}
async function loadChoices(field, keyword, signal) {
  try {
    const available = await field.search(keyword, signal)
    if (signal.aborted) return false
    lookupDone.value = true
    return available !== false
  } catch {
    if (!signal.aborted) error.value = i18n.t('LoadFailed')
    return false
  }
}
onBeforeUnmount(cancelLookup)
watch([draft, caret, focused, dismissed, composing], () => {
  cancelLookup()
  const { field, raw, pos, valueStart } = context.value
  if (
    !field.search ||
    invalidJoin.value ||
    pos < valueStart ||
    !focused.value ||
    dismissed.value ||
    composing.value ||
    (!field.tree && (!raw || choiceFor(field, raw)))
  ) {
    return
  }
  if (!raw) return lookup(field, raw)
  lookupTimer = setTimeout(() => lookup(field, raw), 250)
})

function fieldLabel(key) {
  return props.schema.labels.get(key) || key
}

function displayLabel(field) {
  return field.displayName ? field.label : fieldLabel(field.value)
}

function fieldPrefix(
  key,
  symbol = props.schema.defaultSymbols.get(key),
  label = fieldLabel(key),
  excluded = false
) {
  const { prefix, separator } = fieldSyntax(symbol, excluded)
  return prefix + label + separator
}

function canExclude(field) {
  return field.allowExclude !== false && props.schema.pairs.has(field.value)
}
// Mirror the parser's repeat rule. An exact-only field already used in
// this AND group cannot be added twice. OR siblings are independent.
const singleUseKeys = computed(() => {
  const used = new Set()
  const { clauses } = parsed.value
  const { logic } = expressionLogic(parsed.value)
  if (!logic) return used
  for (const [i, clause] of clauses.entries()) {
    const { field, mode, start } = clause
    const { block, inner, outer } = logic[i]
    if (start >= caret.value || inner === 'OR') continue
    if (outer === 'OR' && block !== context.value.block) continue
    if (!canRepeat(field, mode)) used.add(field.value)
  }
  return used
})

function availableForAnd(field) {
  return (
    !singleUseKeys.value.has(field.value) ||
    matchingModes(field).some(({ operator }) => canRepeat(field, operator))
  )
}

function excludable(field) {
  if (!canExclude(field)) return false
  const reverse = props.schema.pairs.get(field.value)
  return (
    !singleUseKeys.value.has(reverse) ||
    availableForAnd(props.schema.names.get(reverse.toLowerCase()))
  )
}

function excludeOption() {
  return {
    kind: 'join',
    label: i18n.t('SearchJoinExclude'),
    icon: 'action-remove',
    value: 'EXCLUDE'
  }
}

function fieldItems(word, previous, afterOr = false) {
  const negative = word.startsWith('-')
  const prefix = word.startsWith('^')
  let available = props.schema.fields
  if (afterOr) {
    available = previous.field.allowOr
      ? available.filter((field) => field.allowOr)
      : [previous.field]
  } else if (previous && !negative) {
    available = available.filter(availableForAnd)
  }
  if (negative) word = word.slice(1)
  if (prefix) {
    available = available.filter((field) =>
      matchingModes(field).some((item) => item.symbol === '^')
    )
    word = word.slice(1)
  }
  const items = []
  let showExclude = false
  for (const field of available) {
    const reverse = props.schema.pairs.get(field.value)
    const allowExclude =
      !prefix &&
      excludable(field) &&
      (!afterOr || (previous.field.allowOr && props.schema.byKey.get(reverse)?.allowOr))
    if (negative && !allowExclude) continue
    const item = {
      kind: 'field',
      label: displayLabel(field),
      value: negative ? reverse : field.value,
      icon: fieldIcon(field),
      description: field.helpText,
      symbol: negative ? undefined : prefix ? '^' : field.defaultSymbol,
      excluded: negative,
      afterOr
    }
    if (!matches(item, word)) continue
    items.push(item)
    if (allowExclude) showExclude = true
  }
  if (!negative && showExclude) items.push(excludeOption())
  return items
}

function matches(item, word) {
  return [item.value, item.label].some((value) =>
    String(value).toLowerCase().includes(word.toLowerCase())
  )
}

const availableJoins = computed(() => {
  const { field, mode, pos, closeAt } = context.value
  const required = joinAtCaret(parsed.value, pos)
  const results = []
  if (
    required !== 'OR' &&
    (props.schema.fields.some(availableForAnd) || canRepeat(props.schema.keyword, 'icontains'))
  ) {
    results.push({
      kind: 'join',
      label: i18n.t('SearchJoinAnd'),
      icon: 'search-and',
      value: 'AND'
    })
  }
  const { blocks, joins } = parsed.value
  const outerOr = blocks
    ? closeAt != null && closeAt < pos && !joins.some((join) => !join.block)
    : joins.some((join) => join.value === 'AND')
  if (
    required !== 'AND' &&
    (outerOr ? supportsOuterOr.value : canOr(field, mode) || field.allowOr)
  ) {
    results.push({
      kind: 'join',
      label: i18n.t('SearchJoinOr'),
      icon: 'search-or',
      value: 'OR'
    })
  }
  if (required !== 'OR' && props.schema.fields.some(excludable)) {
    results.push(excludeOption())
  }
  return results
})

const modeLabels = computed(() => ({
  icontains: i18n.t('SearchOperatorContains'),
  exact: i18n.t('SearchOperatorEquals'),
  startswith: i18n.t('SearchOperatorStartsWith')
}))

const modeDescriptions = computed(() => ({
  icontains: i18n.t('SearchContainsPlaceholder'),
  exact: i18n.t('SearchExactPlaceholder'),
  startswith: i18n.t('SearchStartsWithPlaceholder')
}))

const exclusionOptions = computed(() => ({
  exact: {
    label: i18n.t('SearchOperatorExcludeEquals'),
    icon: matchIcons.excludeExact
  },
  icontains: {
    label: i18n.t('SearchOperatorExcludeContains'),
    icon: matchIcons.excludeContains
  }
}))

function exclusionModes(field, mode) {
  if (!canExclude(field)) return []
  const reverse = field.exclude
    ? field
    : props.schema.byKey.get(props.schema.pairs.get(field.value))
  // The reverse filter can have different lookups from the positive field.
  return matchingModes(reverse)
    .filter(({ operator }) => exclusionOptions.value[operator])
    .map(({ symbol, operator }) => ({
      ...exclusionOptions.value[operator],
      kind: 'mode',
      field: reverse,
      value: '!' + symbol,
      symbol,
      excluded: true,
      selected: !!field.exclude && mode === operator
    }))
}

const suggestions = computed(() => {
  if (!focused.value || composing.value || dismissed.value || error.value) return []
  if (hasOpenKeywordQuote(draft.value)) return []
  const { start, field, valueStart, raw, pos, end, mode, terms, term, closeAt } = context.value
  const keyword = field.value === 'search'
  if (pos < valueStart) return fieldItems(draft.value.slice(start, pos))
  if (invalidJoin.value) return []
  const startingField = keyword && (terms.length === 1 || (term === terms[0] && !raw))
  const previous = startingField && parsed.value.clauses.findLast((clause) => clause.end < start)
  if (startingField && (!raw || !/\s/u.test(draft.value[pos - 1]))) {
    // Prefer a whole label such as “IP 地址” over treating IP as a keyword.
    const matches = fieldItems(raw, previous)
    if (matches.length || !raw) return matches
  }

  // A space after a complete condition opens only its possible continuations.
  // Field and value suggestions resume once the join is in the expression.
  if (raw && (pos === draft.value.length || pos === closeAt)) {
    const tail = draft.value.slice(term.textStart, pos)
    const next = /\s(\S*)$/u.exec(tail)
    if (next && (!next[1] || !choiceFor(field, raw))) {
      const at = term.textStart + next.index
      const joins = availableJoins.value.filter((item) =>
        item.value.startsWith(next[1].toUpperCase())
      )
      // Validate the current group even while its closing parenthesis is still missing.
      const insideGroup = context.value.block && (closeAt == null || closeAt === pos)
      const completed = draft.value.slice(0, at) + (insideGroup ? ')' : '')
      if (joins.length && !parseExpression(completed, props.schema).error) {
        return joins.map((item) => ({ ...item, at }))
      }
    }
  }
  if (startingField) return []

  // A keyword can continue with another keyword or an eligible field.
  // For enumerations, keep the remaining values ahead of other fields.
  let alternatives = []
  if (
    term.or &&
    (pos === end || pos === term.textStart) &&
    acceptedPrefix.value !== term.start &&
    (field.allowOr || (!keyword && canOr(field, mode)))
  ) {
    const candidates = fieldItems(raw, context.value, true)
    if (!raw || (candidates.length && !choiceFor(field, raw))) {
      if ((!isChoice(field) && !field.catalogue) || !canOr(field, mode)) return candidates
      alternatives = candidates
    }
  }
  if (choosingMode.value) {
    const exclusions = exclusionModes(field, mode)
    if (field.exclude && exclusions.length) return exclusions
    const modes = matchingModes(field)
    // Keep a manually typed colon editable, even for exact-only fields.
    // Selecting the suggested operator is the only action that rewrites it.
    if (
      exclusions.length ||
      (!isChoice(field) && (modes.length > 1 || context.value.symbol === ':'))
    ) {
      const options = modes.map((item) => ({
        kind: 'mode',
        label: modeLabels.value[item.operator],
        value: item.symbol,
        description: modeDescriptions.value[item.operator],
        selected: item.operator === mode,
        field,
        icon: matchIcons[item.operator]
      }))
      options.push(...exclusions)
      const order = [':', '!:', '!=', '^', '=']
      return options.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value))
    }
  }
  const results = []
  const multiple = canOr(field, mode)
  const choices = field.children || (catalogue.value && field.candidates)
  if (choices?.length) {
    const keyword = searchValue(field, raw)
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
          field.search
            ? child.keyword !== keyword
            : !label.toLowerCase().includes(keyword.toLowerCase())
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
        path: field.tree ? child.path : undefined
      })
      if (field.tree && results.length >= SUGGESTION_LIMIT) break
    }
  }
  return results.concat(alternatives)
})

const keywordAction = computed(() =>
  searchAction(draft.value, parsed.value, props.schema, syntax.value, caret.value)
)

// Opening a menu under a stationary pointer must not intercept Enter.
function pointOption(index, event) {
  if (event.pointerType === 'touch') return
  active.value = -1
  pointed.value = index
}

const focusedIndex = computed(() => {
  if (active.value >= 0) return active.value
  if (['mode', 'join'].includes(suggestions.value[pointed.value]?.kind)) return pointed.value
  return suggestions.value.findIndex((item) => item.kind === 'mode' && item.selected)
})

const enterItem = computed(() => suggestions.value[focusedIndex.value])
const menuSections = computed(() => {
  const groups = []
  for (const [offset, item] of suggestions.value.entries()) {
    if (groups.at(-1)?.kind !== item.kind) groups.push({ kind: item.kind, offset, rows: [] })
    groups.at(-1).rows.push(item)
  }
  return groups.map((group) => ({ ...group, tip: sectionTip(group) }))
})
// After OR, remaining values and other fields can share the menu. Keep each
// title with its own rows rather than pinning the first title over both.
const inlineHeadings = computed(() =>
  menuSections.value.some((s) => s.offset && s.kind === 'field')
)

function matchExample(fields, ...required) {
  for (const field of fields) {
    if (field.type !== 'string' || field.exclude || field.protocolPairs || isChoice(field)) continue
    const modes = matchingModes(field).map(({ operator }) => operator)
    if (required.every((mode) => modes.includes(mode))) return { field: displayLabel(field) }
  }
}

function addMatchExamples(details, fields) {
  const comparison = matchExample(fields, 'icontains', 'exact')
  const prefix = matchExample(fields, 'startswith')
  if (comparison) {
    details.push({
      label: modeLabels.value.icontains,
      value: i18n.t('ListSearchTips.ContainsExample', comparison)
    })
  }
  if (prefix) {
    details.push({
      label: modeLabels.value.startswith,
      value: i18n.t('ListSearchTips.PrefixExample', prefix)
    })
  }
  if (comparison) {
    details.push({
      label: modeLabels.value.exact,
      value: i18n.t('ListSearchTips.EqualsExample', comparison)
    })
  }
}

function addFieldTips(details, fields) {
  if (!fields.length) return
  details.push(
    { label: i18n.t('ListSearchTips.FindField'), value: i18n.t('ListSearchTips.FilterFields') },
    { label: i18n.t('ListSearchTips.Keyboard'), value: i18n.t('ListSearchTips.SelectField') }
  )
  addMatchExamples(details, fields)
}

function canAppendField(fields, exclude) {
  // A field-only list may allow a second field or a repeated value.
  const [field] = fields
  return (
    fields.length > 1 ||
    exclude ||
    matchingModes(field).some(
      ({ operator }) => canRepeat(field, operator) || canOr(field, operator)
    )
  )
}

function fieldMenuTip() {
  const { fields, keyword } = props.schema
  const fuzzy = keyword.operators.length > 0
  if (!fields.length && !fuzzy) return
  const label = fields.length
    ? i18n.t('ListSearchTips.FilterByField')
    : i18n.t('ListSearchTips.Fuzzy')
  const keywords = []
  if (fields.length && fuzzy) {
    keywords.push({
      label: i18n.t('ListSearchTips.KeywordSearch'),
      value: i18n.t('ListSearchTips.PressEnter')
    })
  }
  if (fuzzy) {
    keywords.push({
      label: i18n.t('ListSearchTips.LiteralSearch'),
      value: i18n.t('ListSearchTips.Literal')
    })
  }

  const attributes = []
  addFieldTips(attributes, fields)

  const operators = []
  const exclude = fields.some(canExclude)
  // Describe the same choices the first space after a keyword will offer.
  const joins = fuzzy ? availableJoins.value.map((item) => item.value) : []
  const canAppend = fuzzy ? joins.length > 0 : canAppendField(fields, exclude)
  if (canAppend) {
    operators.push({
      label: i18n.t('ListSearchTips.AddCondition'),
      value: i18n.t('ListSearchTips.More')
    })
  }
  if (joins.includes('AND') && joins.includes('OR')) {
    operators.push(
      { label: i18n.t('SearchJoinAnd'), value: i18n.t('ListSearchTips.MatchAll') },
      { label: i18n.t('SearchJoinOr'), value: i18n.t('ListSearchTips.MatchAny') }
    )
  }
  if (exclude) {
    operators.push({
      label: i18n.t('SearchJoinExclude'),
      value: i18n.t('ListSearchTips.Exclude')
    })
  }

  const grouping = []
  if (keyword.allowOr && canRepeat(keyword, 'icontains')) {
    grouping.push(
      { label: i18n.t('ListSearchTips.Grouping'), value: i18n.t('ListSearchTips.GroupRule') },
      { label: i18n.t('ListSearchTips.GroupExample'), value: '(A AND B AND C) OR (C OR D)' }
    )
  }
  if (canAppend) {
    grouping.push({
      label: i18n.t('ListSearchTips.SeparateSearches'),
      value: i18n.t('ListSearchTips.SeparateRule')
    })
  }

  const details = []
  for (const section of [keywords, attributes, operators, grouping]) {
    if (!section.length) continue
    if (details.length) section[0].divider = true
    details.push(...section)
  }
  return detailedTip(label, details, i18n.t('GlobalSearch.SearchTips'))
}

function detailedTip(label, details, heading) {
  if (!details.length) return { label }
  const help = details.map((row) => row.label + ' ' + row.value).join('\n')
  return { label, heading, details, help }
}

function matchMenuTip(rows) {
  const label = i18n.t('ListSearchTips.MatchType')
  if (rows.length === 1) return { label }
  const { field } = context.value
  const sample = field.children?.[0]?.label || i18n.t('ListSearchTips.Value')
  return detailedTip(
    label,
    rows.map((item) => ({
      label: item.label,
      value:
        fieldPrefix(field.value, item.symbol || item.value, displayLabel(field), item.excluded) +
        quoteValue(String(sample))
    }))
  )
}

function joinMenuTip(rows) {
  const descriptions = {
    AND: i18n.t('ListSearchTips.MatchAll'),
    OR: i18n.t('ListSearchTips.MatchAny'),
    EXCLUDE: i18n.t('ListSearchTips.MatchNone')
  }
  const details = rows.map((item) => ({ label: item.label, value: descriptions[item.value] }))
  if (joinAtCaret(parsed.value, caret.value)) {
    details.push({
      label: i18n.t('ListSearchTips.Grouping'),
      value: i18n.t('ListSearchTips.GroupRule')
    })
  }
  return detailedTip(i18n.t('ListSearchTips.AddCondition'), details)
}

function choiceMenuTip() {
  const { field, mode } = context.value
  const tip = field.exclude
    ? exclusionOptions.value[mode]
    : { label: modeLabels.value[mode], icon: matchIcons[mode] }
  if (field.tree) {
    return {
      ...tip,
      help: i18n.t('ListSearchTips.NodeHelp'),
      touchHelp: i18n.t('ListSearchTips.NodeTouchHelp')
    }
  }
  if (canOr(field, mode)) return { ...tip, help: i18n.t('ListSearchTips.MultiValue') }
  return tip
}

function sectionTip({ kind, rows, offset }) {
  if (kind === 'mode') return matchMenuTip(rows)
  if (kind === 'choice') return choiceMenuTip()
  // A trailing EXCLUDE is an action on the field list, not a separate step.
  if (kind === 'join') return offset ? undefined : joinMenuTip(rows)
  if (rows[0].excluded) {
    return {
      label: i18n.t('ListSearchTips.ExcludeFields'),
      help: i18n.t('ListSearchTips.ExcludeHelp')
    }
  }
  return fieldMenuTip()
}

const menuTip = computed(() => {
  if (!focused.value || error.value || inlineHeadings.value) return
  if (menuSections.value.length) return menuSections.value[0].tip
  if (!draft.value) return fieldMenuTip()
  const { field, raw, pos, valueStart } = context.value
  if (!field.tree || pos < valueStart || invalidJoin.value) return
  if (!raw) return { label: i18n.t('NodeFilterSearch'), status: true }
  if ((!field.search || lookupDone.value) && !choiceFor(field, raw)) {
    return { label: i18n.t('GlobalSearch.NoResults'), status: true }
  }
})

const open = computed(
  () =>
    focused.value &&
    !dismissed.value &&
    !composing.value &&
    (!!error.value || !!menuTip.value || suggestions.value.length > 0)
)
watch(
  () => focused.value || !!draft.value,
  (value) => emit('interaction-change', value)
)

// A fresh result list starts at the top. Wait for the active row and the
// final popover height before scrolling, including when ↑ reopens the menu.
watch(suggestions, () => {
  const list = menu.value?.querySelector('.suggestion-scroll')
  if (list) list.scrollTop = 0
})
watch(
  [active, () => position.value.visibility],
  () => {
    if (active.value < 0 || position.value.visibility !== 'visible') return
    const list = menu.value?.querySelector('.suggestion-scroll')
    if (!list) return
    if (active.value === 0) list.scrollTop = 0
    else list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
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
// Mouse focus fires before the browser places the caret. Don't open suggestions
// for the previous selection while the mouse button is still down.
let focusFrame
function onEditorMouseDown() {
  if (!draft.value || focused.value || focusFrame != null) return
  focusFrame = requestAnimationFrame(onEditorClick)
}
function cancelPendingFocus() {
  if (focusFrame == null) return
  cancelAnimationFrame(focusFrame)
  focusFrame = null
}
onBeforeUnmount(cancelPendingFocus)
function onEditorClick() {
  cancelPendingFocus()
  if (document.activeElement !== input.value) return
  acceptedPrefix.value = -1
  onFocus()
}
function onFocus() {
  if (focusFrame != null) return
  focused.value = true
  updateCaret(true)
}
function onMenuMouseDown(event) {
  // Keep the caret for option clicks, but allow selecting text in a side hint.
  if (!event.target.closest('.button-tooltip, .table-overflow-tooltip')) event.preventDefault()
}
function onBlur({ relatedTarget }) {
  cancelPendingFocus()
  if (relatedTarget && (menu.value?.contains(relatedTarget) || relatedTarget === input.value)) {
    return
  }
  focused.value = false
  emit('blur')
}
function onCompositionEnd() {
  composing.value = false
  onInput()
}
function onBeforeInput(event) {
  const { value, selectionStart, selectionEnd } = event.target
  inputSelection = { start: selectionStart, end: selectionEnd }
  if (event.isComposing || composing.value || !['(', '（'].includes(event.data)) return
  const proposed = value.slice(0, selectionStart) + event.data + value.slice(selectionEnd)
  if (tokenizeDraft(proposed).error !== 'SearchNestedGroup') return
  event.preventDefault()
  dismissed.value = false
  error.value = i18n.t('SearchNestedGroup')
}
function onInput() {
  const editor = input.value
  syntax.value = trackInput(
    syntax.value,
    draft.value,
    editor.value,
    editor.selectionStart,
    inputSelection
  )
  inputSelection = null
  draft.value = editor.value
  // A hand-typed separator may still need its matching mode confirmed.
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
      syntax.value = replaceSyntax(syntax.value, start, end, 2)
      draft.value = draft.value.slice(0, start) + 'OR' + draft.value.slice(end)
      if (from >= end) from--
      if (to >= end) to--
    }
    const { text, start, end, edits } = groupDraft(draft.value, parsed.value, from, to)
    for (const [at, inserted] of edits || []) {
      const spans = replaceSyntax(syntax.value, at, at, inserted.length)
      spans.push({ start: at, end: at + inserted.length, automatic: true })
      syntax.value = spans.sort((a, b) => a.start - b.start)
    }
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
  const grouped = groupDraft(text, tokenizeDraft(text), pos)
  draft.value = grouped.text
  pos = grouped.start
  syntax.value = confirmedSyntax(draft.value, parsed.value, pos)
  inputSelection = null
  input.value.value = draft.value
  input.value.focus({ preventScroll: true })
  input.value.setSelectionRange(pos, pos)
  error.value = ''
  updateCaret(true)
}

function replace(start, end, value) {
  write(draft.value.slice(0, start) + value + draft.value.slice(end), start + value.length)
}

function appendClause(at, pos, join) {
  // Keep the closing bracket on the same side of the caret. Only a user
  // who moves past it (ArrowRight or ')') starts a sibling group.
  const before = draft.value.slice(0, at).trimEnd()
  const next = before + ' ' + (join === 'EXCLUDE' ? 'AND -' : join + ' ')
  write(next + draft.value.slice(pos), next.length)
}

function choose(item) {
  const { start, valueStart, term, pos } = context.value
  acceptedPrefix.value = -1
  if (item.kind === 'field') {
    const prefix = fieldPrefix(item.value, item.symbol, item.label, item.excluded)
    if (item.afterOr) {
      const gap = context.value.openAt === term.start - 1 ? '' : ' '
      replace(term.start, pos, gap + prefix)
    } else {
      // Complete only the typed prefix. At the start of a keyword the entire
      // value, including any space before a following condition, stays intact.
      const rangeEnd = start === valueStart ? Math.max(start, pos) : valueStart
      const gap = start === valueStart && start > 0 && context.value.openAt == null ? ' ' : ''
      replace(start, rangeEnd, gap + prefix)
    }
  } else if (item.kind === 'mode') {
    const prefix = fieldPrefix(
      item.field.value,
      item.symbol ?? item.value,
      item.field.displayName ? item.field.label : undefined,
      item.excluded
    )
    acceptedPrefix.value = start + prefix.length
    replace(start, valueStart, prefix)
  } else if (item.kind === 'choice') {
    const { field } = context.value
    field.catalogue?.remember(item)
    // Replace just the value at the caret. Only an explicit OR or comma
    // starts another value, and a new selection never toggles an old one.
    const space =
      term.or && context.value.openAt !== term.start - 1
        ? ' '
        : draft.value.slice(term.start, term.textStart)
    replace(term.start, term.textStart + term.text.length, space + quoteValue(item.label))
    // Keep the chosen ID, even if the display name was disambiguated with "(2)".
    if (field.tree) dismissed.value = true
  } else if (item.value === 'EXCLUDE' && item.at == null) {
    // Negate the field being filtered, preserving its prefix and any preceding join.
    const from = term.or ? term.start : start
    replace(from, pos, draft.value.slice(from, pos).replace(/^\s*/u, '$&-'))
  } else {
    appendClause(item.at, pos, item.value)
  }
}

function onOptionClick(item) {
  choose(item)
  if (item.kind === 'choice' && !item.multiple) return submit()
}

function moveSelection(step) {
  const n = suggestions.value.length
  if (!n) return
  const current = focusedIndex.value
  pointed.value = -1
  active.value = step === 1 ? (current + 1) % n : current <= 0 ? n - 1 : current - 1
}

function confirmSelection() {
  const item = open.value && enterItem.value
  return item ? choose(item) : submit()
}

function dismissMenu() {
  active.value = pointed.value = -1
  dismissed.value = true
  input.value.blur()
  menu.value?.blur()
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
    return dismissMenu()
  }
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    dismissed.value = false
    if (!suggestions.value.length) return
    event.preventDefault()
    event.stopPropagation()
    moveSelection(key === 'ArrowDown' ? 1 : -1)
  }
  if (key === 'Enter' || (key === 'Tab' && !event.shiftKey && open.value && active.value >= 0)) {
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) return
    if (literalSearchShortcut.matches(event) && keywordAction.value) {
      return submit(keywordAction.value.value)
    }
    return confirmSelection()
  }
}

function focus() {
  input.value.focus({ preventScroll: true })
  updateCaret(true)
}
function reset(show = focused.value) {
  setEditing(null)
  draft.value = error.value = ''
  syntax.value = []
  inputSelection = null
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
  reset(false)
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
    // A partial node name filters the choices. Only a resolved node can be submitted.
    if (
      field?.tree &&
      context.value.field.tree &&
      (result.error === 'SearchInvalidChoice' ||
        (result.error === 'SearchInvalidExpression' && !context.value.raw))
    ) {
      if (suggestions.value[0]?.kind === 'choice') active.value = 0
      return
    }
    const label = field && field.value !== 'search' && displayLabel(field)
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
  // A submitted search should leave the results unobstructed. Clearing a
  // draft manually keeps focus and restores the empty field menu instead.
  dismissMenu()
  reset(false)
}

// Measure the painted text using the same metrics as the native caret.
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

function menuMaxHeight(panel, availableHeight) {
  const limit = Math.max(0, Math.min(320, availableHeight))
  const list = panel.querySelector('.suggestion-scroll')
  const rowHeight = list?.querySelector('.suggestion')?.offsetHeight
  if (!rowHeight) return limit

  // Count only complete rows, including any dividers and titles in the scroll area.
  const fixedHeight = panel.offsetHeight - list.offsetHeight
  const groups = list.querySelectorAll('.suggestion-group')
  const extras = Array.from(groups, (group) => ({
    group,
    size:
      parseFloat(getComputedStyle(group).paddingTop) +
      (group.querySelector('.search-tip')?.offsetHeight || 0)
  }))
  const extraHeight = extras.reduce((sum, item) => sum + item.size, 0)
  const rows = Math.floor((limit - fixedHeight - extraHeight) / rowHeight)
  if (rows < 1) return limit

  let height = rows * rowHeight
  const top = list.getBoundingClientRect().top
  for (const { group, size } of extras) {
    const offset = group.getBoundingClientRect().top - top
    if (offset >= height) break
    if (offset + size > 0) height += size
  }
  return fixedHeight + height
}

// Scrolling past a heading changes the available number of pixels. Keep the
// last row in view when the viewport shrinks after keyboard navigation.
function fitMenuHeight(panel, availableHeight) {
  const height = menuMaxHeight(panel, availableHeight) + 'px'
  if (panel.style.maxHeight === height) return
  const list = panel.querySelector('.suggestion-scroll')
  const row = active.value >= 0 && list?.querySelector('.is-active')
  const atBottom =
    list?.scrollTop > 0 && list.scrollTop + list.clientHeight >= list.scrollHeight - 1
  const aligned =
    row && Math.abs(row.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom) < 1
  panel.style.maxHeight = height
  if (atBottom) list.scrollTop = list.scrollHeight
  else if (aligned) row.scrollIntoView({ block: 'nearest' })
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
    // Anchor to the visible control, including its attached filter button.
    const reference =
      root.value.closest('.action-search') || root.value.closest('.auto-data-search') || root.value
    const zIndex = nextZIndex()
    position.value = { visibility: 'hidden', zIndex }
    const reposition = async () => {
      // Keep initial field filtering still. Recompute from the caret on edits
      // so removing a field separator or a space restores the original anchor.
      const { start, valueStart, pos } = context.value
      const inValue = valueStart > start && pos >= valueStart
      let left
      if (inValue || /\s/u.test(draft.value.slice(0, pos))) {
        const box = input.value.getBoundingClientRect()
        left = Math.max(box.left, Math.min(textLeft(pos), box.right))
      }
      const { x, y, placement, middlewareData } = await computePosition(reference, panel, {
        strategy: 'fixed',
        placement: 'bottom-start',
        middleware: [
          offset(({ rects }) => ({
            mainAxis: 4,
            crossAxis: left == null ? 0 : left - rects.reference.x
          })),
          flip({ padding: 8, crossAxis: false, flipAlignment: false }),
          size({
            padding: 8,
            apply({ availableWidth, availableHeight }) {
              panel.style.setProperty('--field-menu-space', availableWidth + 'px')
              fitMenuHeight(panel, availableHeight)
            }
          }),
          shift({
            padding: 8,
            boundary: props.alignFieldMenuRight && left != null ? reference : undefined
          }),
          hide()
        ]
      })
      if (panel !== menu.value) return
      panel.dataset.tooltipExtend = placement.split('-')[0]
      position.value = {
        zIndex,
        left: x + 'px',
        top: y + 'px',
        visibility: middlewareData.hide?.referenceHidden ? 'hidden' : 'visible'
      }
    }
    // Defer size changes outside ResizeObserver to avoid a loop in WebKit.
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
    // Both the caret and the painted text can move without resizing the input.
    const rowGroups = () => menuSections.value.map((group) => group.rows.length).join(',')
    onCleanup(
      watch([draft, caret, scroll, menuTip, rowGroups], schedulePosition, { flush: 'post' })
    )
    panel.addEventListener('scroll', schedulePosition, true)
    onCleanup(() => panel.removeEventListener('scroll', schedulePosition, true))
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
  // Focused native inputs clip long placeholders in both Chromium and WebKit.
  .keyword-placeholder {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 24px;
    color: var(--el-text-color-placeholder);
  }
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
    @include syntax.search-input;
    position: relative;
    z-index: 1;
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
  @include mixin.search-shortcut-key;
  pointer-events: none;
  user-select: none;
  font-family: inherit;
}

$compact-width: 190px;
@container list-search (width < #{$compact-width}) {
  .filter-field {
    padding-right: 6px;
  }
  .search-input input:focus {
    padding-inline-end: min(1ch, 12%);
  }
  .search-submit {
    width: 22px;
    margin-left: 0;
  }
}
.tag-search-field-popper {
  @include menu.colors;
  @include syntax.join-palette;
  @include menu.panel;
  $row-inset: 4px;
  $icon-width: 14px;
  $label-gap: 10px;
  $divider-gap: 4px;
  $divider-height: 2 * $divider-gap + 1px;
  $extra-width: 50px;
  position: fixed;
  display: flex;
  flex-direction: column;
  // Include breathing room in max-content sizing, then let the rows fill it.
  padding: menu.$padding-y menu.$padding-x;
  padding-inline-end: menu.$padding-x + $extra-width;
  width: max-content;
  min-width: min(var(--field-menu-width, 132px) + $extra-width, 100vw - 16px);
  max-width: min(350px + $extra-width, var(--field-menu-space, calc(100vw - 16px)));
  color: var(--dropdown-text-color);
  font-size: menu.$font-size;
  // Floating hints are mounted here too, but size themselves to their text.
  > .search-tip,
  > .search-error,
  > .suggestion-scroll {
    width: calc(100% + $extra-width);
  }
  .suggestion-scroll {
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
    &::-webkit-scrollbar {
      display: none;
    }
  }
  .suggestion-group {
    display: grid;
    grid-template-columns: minmax(0, 1fr) fit-content(54%);
    grid-auto-rows: max-content;
    column-gap: 8px;
    > .search-tip {
      grid-column: 1 / -1;
    }
  }
  .join-options {
    color: var(--search-join);
  }
  .suggestion-group + .suggestion-group {
    position: relative;
    padding-top: $divider-height;
    &::after {
      content: '';
      position: absolute;
      inset: $divider-gap 0 auto;
      height: 1px;
      background: var(--el-border-color-light);
      pointer-events: none;
    }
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
    column-gap: 8px;
    align-items: center;
    padding: 0 $row-inset;
    height: menu.$row-height;
    font-weight: 400;
    cursor: pointer;
    // Only the optional key column needs shared tracks. WebKit can otherwise
    // retain a short row's width when its label is updated in place.
    &:has(.key) {
      grid-template-columns: subgrid;
    }
    &.is-active,
    &:active {
      background: var(--dropdown-item-bg);
    }
    .suggestion-title {
      display: flex;
      align-items: center;
      gap: $label-gap;
      min-width: 0;
    }
    .suggestion-icon {
      flex: none;
      font-size: $icon-width;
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
