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
    <div class="search-input" :class="{ 'is-overflowing': overflowing }">
      <input
        ref="input"
        type="search"
        :value="draft"
        :placeholder="keywordHint ? '' : $t('Search')"
        :aria-label="$t('Search')"
        :aria-description="keywordHint || $t('SearchShortcutPlaceholder')"
        :aria-describedby="open && (menuTip || canRetryLiteral) ? menuId + '-tip' : undefined"
        :aria-expanded="open && suggestions.length > 0"
        :aria-controls="open && suggestions.length ? menuId : undefined"
        :aria-activedescendant="open && focusedIndex >= 0 ? menuId + '-' + focusedIndex : undefined"
        :aria-invalid="!!error"
        :aria-errormessage="open && error ? menuId + '-error' : undefined"
        :class="{ composing }"
        role="combobox"
        aria-autocomplete="list"
        :data-allow-global-search="pinnedHelp ? '' : undefined"
        :aria-keyshortcuts="inputShortcuts"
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
          :tip="menuTip"
          :label-id="menuId + '-tip'"
          v-bind="helpButtonState"
          @toggle-help="toggleHelp"
        />
        <div v-if="error" :id="menuId + '-error'" class="search-error" role="alert">
          <SearchMenuHeading v-if="searchGuide" error :tip="{ label: $tooltipText(error) }" />
          <template v-else>{{ $tooltipText(error) }}</template>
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
            :class="{
              'join-options': section.kind === 'join',
              'mode-options': isMatchMode(section.kind)
            }"
            role="presentation"
          >
            <div v-if="section.heading" class="mode-heading">
              {{ section.heading }}
            </div>
            <SearchMenuHeading
              v-if="inlineHeadings && section.tip"
              :tip="section.tip"
              v-bind="helpButtonState"
              @toggle-help="toggleHelp"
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
              v-button-tooltip.verbatim="
                !activeHelp && (item.path || $tooltipText(item.description))
              "
              @pointermove="pointOption(section.offset + i, $event)"
              @pointerleave="pointed = -1"
              @click.stop="onOptionClick(item)"
            >
              <span class="suggestion-title">
                <span
                  v-if="item.kind === 'command' && !item.icon"
                  class="suggestion-icon command-symbol"
                >
                  {{ item.value.slice(commandPrefix.length) }}
                </span>
                <PlatformIcon
                  v-else-if="item.platformLogo"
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
                    'choice-icon': item.kind === 'choice',
                    'command-icon': item.kind === 'command'
                  }"
                  aria-hidden="true"
                />
                <span
                  v-button-tooltip.overflow.verbatim="!activeHelp && !item.path && item.label"
                  class="label"
                  >{{ item.label }}</span
                >
              </span>
              <span v-if="isMatchMode(section.kind)" class="mode-symbol">{{ item.value }}</span>
              <span
                v-else-if="
                  showSearchFieldKeys && item.kind === 'field' && item.label !== item.value
                "
                v-button-tooltip.overflow.verbatim="!activeHelp && item.value"
                class="key"
                >{{ item.value }}</span
              >
            </button>
          </div>
        </div>
        <div v-if="canRetryLiteral" :id="menuId + '-tip'" class="literal-retry">
          <svg-icon icon-class="search-literal" aria-hidden="true" />
          <LiteralSearchShortcut />
        </div>
        <SearchHelpPanel
          v-if="activeHelp"
          ref="helpPanel"
          :tip="activeHelp"
          :fields="fieldReference"
          @pin="pinHelp"
          @section-change="onHelpSectionChange"
        />
      </div>
      <SearchHelpPanel
        v-if="pinnedHelp"
        ref="pinnedPanel"
        :style="{ zIndex: position.zIndex }"
        :tip="pinnedHelp.tip"
        :fields="fieldReference"
        :pinned="pinnedHelp"
        @unpin="pinnedHelp = null"
      />
    </Teleport>
  </div>
</template>

<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onDeactivated,
  ref,
  shallowRef,
  triggerRef,
  useId,
  watch
} from 'vue'
import { useStore } from 'vuex'
import { useZIndex } from 'element-plus'
import { autoUpdate, computePosition, flip, hide, offset, shift, size } from '@floating-ui/dom'
import i18n from '@/i18n/i18n'
import { tabIcon } from '@/layout/components/TabPage/tabIcons'
import { searchFieldHint, searchFieldList, searchFieldNames } from '@/utils/vue/searchFieldHint.js'
import settings from '@/settings'
import {
  clearSearchShortcut,
  literalSearchShortcut,
  moreSearchShortcut
} from '@/components/Settings/searchShortcut'
import { SUGGESTION_LIMIT } from '../AutoDataSearch/nameOptions'
import LiteralSearchShortcut from './LiteralSearchShortcut.vue'
import SearchMenuHeading from './SearchMenuHeading.vue'
import SearchHelpPanel from './SearchHelpPanel.vue'
import { choiceIcon, choiceLogo, fieldIcon } from './fieldIcon'
import { listOperators, matchesOption, modeFor, multiValueModes, valueLimit } from './fields'
import { expressionLogic, groupDraft, joinAtCaret } from './logic'
import { confirmedSyntax, replaceSyntax, trackInput } from './searchAction'
import {
  canOr,
  canRepeat,
  choiceFor,
  commandPrefix,
  fieldSyntax,
  formatExpression,
  hasOpenKeywordQuote,
  isChoice,
  isProtocolPair,
  matchIcons,
  matchSymbol,
  matchingModes,
  parseExpression,
  quoteValue,
  searchHelpCommand,
  searchValue,
  tokenize
} from './expression'

const props = defineProps({
  schema: { type: Object, required: true },
  conditions: { type: Array, required: true },
  applyDraft: { type: Function, required: true },
  searchConfig: { type: Object, required: true },
  resourceTitle: { type: String, default: '' },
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
const helpPanel = ref()
const pinnedPanel = ref()
const pinnedStack = computed(() => pinnedPanel.value?.pinnedStack)
const activeHelp = shallowRef(null)
const pinnedHelp = shallowRef(null)
const helpButtonState = computed(() => ({
  expanded: !!activeHelp.value || !!pinnedHelp.value,
  pinned: !!pinnedHelp.value
}))

function openHelp() {
  if (pinnedHelp.value) return pinnedPanel.value.highlight()
  if (!activeHelp.value) activeHelp.value = prepareHelp(searchGuide.value)
}

function toggleHelp() {
  if (!activeHelp.value) return openHelp()
  if (menu.value?.contains(document.activeElement)) focus()
  activeHelp.value = null
}

function onHelpSectionChange() {
  // Reposition after the section changes the guide's height.
  triggerRef(activeHelp)
}

function pinHelp(snapshot) {
  if (menu.value?.contains(document.activeElement)) focus()
  activeHelp.value = null
  // The pinned sibling shares the menu layer so reopening it cannot cover the close button.
  pinnedHelp.value = snapshot
}

onDeactivated(() => {
  activeHelp.value = null
  pinnedHelp.value = null
})

const draft = ref('')
const syntax = ref([])
// Only a separator inserted by picking an IN value is provisional.
const pendingComma = ref(null)
let inputSelection
const caret = ref(0)
const scroll = ref(0)
const overflowing = ref(false)
const composing = ref(false)
const focused = ref(false)
const dismissed = ref(false)
const active = ref(-1)
const pointed = ref(-1)
const error = ref('')
const editing = ref(null)
const typedPrefix = ref(false)
const position = ref({})
const store = useStore()
const showSearchFieldKeys = computed(
  () => settings.showSearchFieldKeys && store.state.common.debugDev
)
const supportsLiteral = computed(() => props.schema.keyword.operators.length > 0)
const keywordFields = computed(() => (supportsLiteral.value ? props.searchConfig.fields || [] : []))
const keywordHint = computed(() => {
  if (!focused.value || draft.value || composing.value || !keywordFields.value.length) return ''
  return searchFieldHint(keywordFields.value)
})
function tokenizeDraft(text) {
  return tokenize(text, props.schema, { keywordOnly: hasOpenKeywordQuote(text) })
}
const parsed = computed(() => tokenizeDraft(draft.value))
const draftIssue = computed(() => parseExpression(draft.value, props.schema).error)

const painted = computed(() => {
  if (commandText.value === commandPrefix || currentCommand.value) {
    return [{ start: 0, type: 'operator', text: draft.value }]
  }
  const parts = highlightedParts(draft.value, parsed.value.highlights)
  // Preview a field shortcut only while the whole term filters available fields.
  // The parser still treats an unselected shortcut as literal search text.
  const { raw, term } = context.value
  if (!raw || raw !== term.text) return parts
  const field = suggestions.value.find((item) => item.kind === 'field')
  if (!field?.explicitMode && !field?.excluded) return parts

  const start = term.textStart
  const index = parts.findIndex((part) => part.start === start && part.type === 'value')
  if (index < 0) return parts
  const n = field.shortcutLength
  parts[index] = { start, type: 'operator', text: raw.slice(0, n) }
  if (raw.length > n) {
    parts.splice(index + 1, 0, { start: start + n, type: 'key', text: raw.slice(n) })
  }
  return parts
})

function highlightedParts(text, highlights) {
  const parts = []
  let start = 0
  for (const range of highlights) {
    if (start < range.start) parts.push({ start, text: text.slice(start, range.start) })
    parts.push({ start: range.start, type: range.type, text: text.slice(range.start, range.end) })
    start = range.end
  }
  if (start < text.length) parts.push({ start, text: text.slice(start) })
  return parts
}

const context = computed(() => {
  const { clauses } = parsed.value
  const pos = caret.value
  const clause = clauses.find((item) => item.end >= pos) || clauses.at(-1)
  const term = clause.terms.find((item) => item.end >= pos) || clause.terms.at(-1)
  const raw = draft.value.slice(term.start, Math.min(term.end, pos)).trim()
  const inList = clause.list && pos >= clause.valueStart && pos <= (clause.listEnd ?? clause.end)
  return { ...clause, term, raw, pos, inList }
})

// The same rendered ^field: or field= can start with a shortcut or a field.
// Tie the selection to the parsed prefix so edits to its value keep that distinction.
const acceptedPrefix = computed(() => {
  const { start, valueStart } = context.value
  return syntax.value.find((span) => span.match && span.start === start && span.end === valueStart)
})

// A new outer OR distributes over an entire AND group. Every member
// of that group must be eligible for a cross-field OR.
const supportsOuterOr = computed(() => parsed.value.clauses.every((clause) => clause.field.allowOr))

// A typed join may bypass the list of supported operators. Don't offer
// another value or fetch remote suggestions for a relation that cannot run.
const invalidJoin = computed(() => {
  const { term, field, mode } = context.value
  const { blocks, joins } = parsed.value
  const issue = draftIssue.value
  if (issue === 'SearchUnsupportedAnd') return true
  const outerOr = blocks && joins.some((join) => !join.block && join.value === 'OR')
  return (
    (term.or && !field.allowOr && !canOr(field, mode)) ||
    (outerOr && !supportsOuterOr.value) ||
    (issue === 'SearchUnsupportedOr' && !term.or)
  )
})

// A typed join is only complete after its trailing space. Rely on tokens so
// literal text such as "a and" and words ending in "or" stay ordinary values.
const awaitingJoinSpace = computed(() => {
  const { pos, closeAt } = context.value
  if (pos !== draft.value.length && pos !== closeAt) return false
  return parsed.value.joins.some((join) => !join.implicit && join.end === pos)
})

// Only exact matches resolve remote values. ANY and ALL take free-form
// keywords, and a colon on an exact-only field still needs confirmation.
function candidateSource({ field, symbol }) {
  if (!field.catalogue || (symbol !== '=' && symbol !== 'IN')) return
  const modes = symbol === 'IN' ? multiValueModes(field) : matchingModes(field)
  if (modes.some((item) => item.symbol === symbol)) return field.catalogue
}
// A typed "=" goes straight to the value list, with IN as an optional shortcut.
const directLookup = computed(() => {
  const { field, symbol } = context.value
  return typedPrefix.value && symbol === '=' && !!field.catalogue
})
// A leading minus already picks the only comparison on exact-only
// exclusions with a value list. Go straight to the choices in that case.
const choosingMode = computed(() => {
  const { field, mode, symbol, term, raw, terms } = context.value
  if (
    context.value.list ||
    field.value === 'search' ||
    symbol === '^' ||
    term.or ||
    raw ||
    terms.length !== 1 ||
    acceptedPrefix.value
  ) {
    return false
  }
  if (field.exclude && mode === 'exact' && (isChoice(field) || field.catalogue)) {
    return matchingModes(field).length > 1
  }
  return true
})
const catalogue = computed(() => {
  const { pos, valueStart, field } = context.value
  if (
    !focused.value ||
    dismissed.value ||
    composing.value ||
    pos < valueStart ||
    draftIssue.value === 'SearchTooManyValues' ||
    invalidJoin.value ||
    awaitingJoinSpace.value
  ) {
    return
  }
  if (choosingMode.value && !directLookup.value && canExclude(field)) return
  if (context.value.list && !context.value.inList) return
  return candidateSource(context.value)
})
const suggestionTimer = ref()
function clearSuggestionTimer() {
  clearTimeout(suggestionTimer.value)
  suggestionTimer.value = undefined
}
watch([catalogue, () => context.value.raw], ([source, raw], [previous]) => {
  clearSuggestionTimer()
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
  source.cancel({ keepFirstPage: context.value.symbol === 'IN' })
  suggestionTimer.value = setTimeout(() => {
    suggestionTimer.value = undefined
    source.load(keyword)
  }, 250)
})
onBeforeUnmount(() => {
  clearSuggestionTimer()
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
    awaitingJoinSpace.value ||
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
const firstSingleUse = computed(() => {
  const used = new Map()
  const { clauses } = parsed.value
  const { logic } = expressionLogic(parsed.value)
  if (!logic) return used
  for (const [i, clause] of clauses.entries()) {
    const { field, mode, start } = clause
    const { block, inner, outer } = logic[i]
    if (start >= caret.value || inner === 'OR') continue
    if (outer === 'OR' && block !== context.value.block) continue
    if (!canRepeat(field, mode) && !used.has(field.value)) used.set(field.value, start)
  }
  return used
})

// When editing a field, its own comparison is still available. Only an earlier
// comparison in the same group can rule out a matching mode.
function availableModes(field) {
  const modes = matchingModes(field)
  const first = firstSingleUse.value.get(field.value)
  if (first == null || first >= context.value.start) return modes
  return modes.filter(({ operator }) => canRepeat(field, operator))
}

function availableForAnd(field) {
  return (
    !firstSingleUse.value.has(field.value) ||
    matchingModes(field).some(({ operator }) => canRepeat(field, operator))
  )
}

function excludable(field) {
  if (!canExclude(field)) return false
  const reverse = props.schema.pairs.get(field.value)
  return (
    !firstSingleUse.value.has(reverse) ||
    availableForAnd(props.schema.names.get(reverse.toLowerCase()))
  )
}

// Only a complete word is a shortcut. "info" and "alliance" still filter
// fields (or search as keywords) just as they did before.
const listShortcut = (word) => word.match(/^(ANY|ALL|IN)(?=\s|$)/iu)?.[1].toUpperCase()

function availableListModes(field, modes) {
  return multiValueModes(field).filter(({ symbol }) =>
    modes.some(({ operator }) => operator === (symbol === 'IN' ? 'exact' : 'icontains'))
  )
}

function fieldFilter(text, currentList) {
  // Chinese IMEs can emit a pair of dashes or ellipses in one keystroke.
  const list = currentList || listShortcut(text)
  const symbolLength = /^(?:——|……)/u.test(text) ? 2 : 1
  const shortcutLength = currentList ? 0 : (list?.length ?? symbolLength)
  const first = matchSymbol(text.slice(0, shortcutLength))
  const negative = first === '-'
  const requestedSymbol = list ?? (modeOrder.includes(first) ? first : undefined)
  const word = negative || requestedSymbol ? text.slice(shortcutLength).trimStart() : text
  return { word, list, shortcutLength, negative, requestedSymbol }
}

function selectableFields(afterOr) {
  const { fields } = props.schema
  if (!afterOr) return fields
  const { field } = context.value
  return field.allowOr ? fields.filter((item) => item.allowOr) : [field]
}

function fieldShortcuts(candidates) {
  const modes = new Map()
  const listModes = new Map()
  for (const { field, supported } of candidates) {
    for (const mode of supported) modes.set(mode.symbol, mode)
    for (const mode of availableListModes(field, supported)) listModes.set(mode.symbol, mode)
  }
  const filters = modeOptions([...modes.values()])
  if (candidates.some((item) => item.canNegate)) filters.push({ ...excludeMatch.value, value: '-' })
  return [
    ...filters.map((item) => ({ ...item, kind: 'field-mode' })),
    ...modeOptions([...listModes.values()]).map((item) => ({ ...item, kind: 'field-multi-mode' }))
  ]
}

function fieldCandidate(field, { word, negative, requestedSymbol, list }, afterOr) {
  const label = displayLabel(field)
  const reverse = props.schema.pairs.get(field.value)
  if (!matchesOption(word, label, field.value, negative ? reverse : undefined)) return
  const canNegate =
    excludable(field) &&
    (!afterOr || (context.value.field.allowOr && props.schema.byKey.get(reverse)?.allowOr))
  const supported = availableModes(field)
  if (negative ? !canNegate : !supported.length) return
  if (requestedSymbol) {
    const matches = list ? availableListModes(field, supported) : supported
    if (!matches.some((mode) => mode.symbol === requestedSymbol)) return
  }
  return { field, label, reverse, supported, canNegate }
}

function fieldItems(text, { afterOr = false, currentList } = {}) {
  const filter = fieldFilter(text, currentList)
  const { list, shortcutLength, negative, requestedSymbol } = filter
  const candidates = selectableFields(afterOr)
    .map((field) => fieldCandidate(field, filter, afterOr))
    .filter(Boolean)
  const items = candidates.map(({ field, label, reverse }) => ({
    kind: 'field',
    label,
    value: negative ? reverse : field.value,
    icon: fieldIcon(field),
    description: field.helpText,
    symbol: negative ? undefined : (requestedSymbol ?? field.defaultSymbol),
    list,
    explicitMode: !!requestedSymbol,
    shortcutLength,
    excluded: negative,
    afterOr
  }))
  // Shortcuts start a field search. Once filtering, only list matching fields.
  return text || currentList ? items : items.concat(fieldShortcuts(candidates))
}

const joinIcons = { AND: 'search-and', OR: 'search-or' }

const availableJoins = computed(() => {
  const { field, mode, pos, closeAt } = context.value
  const required = joinAtCaret(parsed.value, pos)
  const results = []
  if (
    required !== 'OR' &&
    (props.schema.fields.some((item) => availableForAnd(item) || excludable(item)) ||
      canRepeat(props.schema.keyword, 'icontains'))
  ) {
    results.push({
      kind: 'join',
      label: i18n.t('SearchJoinAnd'),
      icon: joinIcons.AND,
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
      icon: joinIcons.OR,
      value: 'OR'
    })
  }
  return results
})

const modeLabels = computed(() => ({
  icontains: i18n.t('SearchOperatorContains'),
  exact: i18n.t('SearchOperatorEquals'),
  startswith: i18n.t('SearchOperatorStartsWith'),
  icontains_any: i18n.t('SearchOperatorContainsAny'),
  icontains_all: i18n.t('SearchOperatorContainsAll'),
  in: i18n.t('SearchOperatorEqualsAny')
}))

function caseLabel(field, operator) {
  const sensitive = field?.caseSensitive?.[operator]
  if (typeof sensitive !== 'boolean') return ''
  return sensitive
    ? i18n.t('ListSearchTips.CaseSensitive')
    : i18n.t('ListSearchTips.CaseInsensitive')
}

function withCaseHint(tip, field = context.value.field, operator = context.value.mode) {
  const label = caseLabel(field, operator)
  return label && tip?.label ? { ...tip, label: tip.label + ' · ' + label } : tip
}

const modeDescriptions = computed(() => ({
  icontains: i18n.t('SearchContainsPlaceholder'),
  exact: i18n.t('SearchExactPlaceholder'),
  startswith: i18n.t('SearchStartsWithPlaceholder'),
  icontains_any: i18n.t('ListSearchTips.ContainsAnyDescription'),
  icontains_all: i18n.t('ListSearchTips.ContainsAllDescription'),
  in: i18n.t('ListSearchTips.EqualsAnyDescription')
}))

function matchOption({ operator, symbol }, field) {
  return {
    operator,
    label: modeLabels.value[operator],
    value: symbol,
    description: [modeDescriptions.value[operator], caseLabel(field, operator)]
      .filter(Boolean)
      .join(' · '),
    icon: matchIcons[operator]
  }
}

function listOptions(field, modes = multiValueModes(field)) {
  return modes.map((mode) => ({ ...matchOption(mode, field), kind: 'multi-mode', field }))
}

// Until a mode is picked, a typed field name is still a searchable keyword.
// Offer comparisons only for a whole field label or key, never for a field's value.
function typedListOptions(at, prefix) {
  const { field, term, terms } = context.value
  if (!term.or && (field.value !== 'search' || terms.length !== 1)) return []
  const name = draft.value.slice(term.textStart, at).trimEnd()
  const target = props.schema.names.get(name.toLowerCase())
  if (!target || (term.or && (!field.allowOr || !target.allowOr))) return []
  const modes = availableListModes(target, availableModes(target))
  return listOptions(target, modes)
    .filter((item) => item.value.startsWith(prefix))
    .map((item) => ({ ...item, at: term.textStart + name.length }))
}

const modeOrder = [':', '^', '=', ...Object.keys(listOperators)]
const isFieldMode = (kind) => kind === 'field-mode' || kind === 'field-multi-mode'
const isMatchMode = (kind) => isFieldMode(kind) || kind === 'mode' || kind === 'multi-mode'
function modeOptions(modes, field) {
  return modes
    .map((mode) => matchOption(mode, field))
    .sort((a, b) => modeOrder.indexOf(a.value) - modeOrder.indexOf(b.value))
}

const excludeMatch = computed(() => ({
  label: i18n.t('SearchOperatorExcludeMatch'),
  icon: matchIcons.exclude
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

function supportedExclusions(field) {
  return matchingModes(field).filter(({ operator }) => exclusionOptions.value[operator])
}

function exclusionModes(field, mode) {
  if (field.exclude ? !canExclude(field) : !excludable(field)) return []
  const reverse = field.exclude
    ? field
    : props.schema.byKey.get(props.schema.pairs.get(field.value))
  // A positive field offers one exclusion action. Only ask for a second
  // comparison if the reverse filter actually supports more than one.
  const modes = supportedExclusions(reverse)
  if (!modes.length) return []
  if (!field.exclude || modes.length === 1) {
    return [
      {
        ...excludeMatch.value,
        kind: 'mode',
        field: reverse,
        value: '-',
        symbol: modes[0].symbol,
        excluded: true,
        chooseComparison: modes.length > 1,
        selected: !!field.exclude,
        description: i18n.t('ListSearchTips.MatchNone')
      }
    ]
  }
  return modes.map(({ symbol, operator }) => ({
    ...exclusionOptions.value[operator],
    kind: 'mode',
    field: reverse,
    value: '!' + symbol,
    symbol,
    excluded: true,
    selected: mode === operator
  }))
}

const helpCommand = computed(() => ({
  kind: 'command',
  value: searchHelpCommand,
  label: i18n.t('ListSearchTips.ViewHelp'),
  run: openHelp
}))
const commands = computed(() => [helpCommand.value])
// Only compare the whole, unquoted draft. Never normalize the user's actual search text.
const commandText = computed(() => {
  if (composing.value) return
  const text = draft.value.trim()
  if (/^[>＞]/u.test(text) && searchGuide.value) return text.normalize('NFKC')
})
const currentCommand = computed(
  () => commandText.value && commands.value.find((item) => item.value === commandText.value)
)

const suggestions = computed(() => {
  if (!focused.value || composing.value || dismissed.value) return []
  if (error.value) {
    return searchGuide.value ? [{ ...helpCommand.value, icon: tabIcon('docs') }] : []
  }
  if (commandText.value === commandPrefix) return commands.value
  if (currentCommand.value || hasOpenKeywordQuote(draft.value)) return []
  const { start, field, valueStart, raw, pos, end, mode, terms, term, closeAt, list, inList } =
    context.value
  const keyword = field.value === 'search'
  if (pos < valueStart) {
    if (!list) return fieldItems(draft.value.slice(start, pos))
    // Changing the field of a list must keep its comparison and all values.
    const { symbol, fieldEnd } = context.value
    return fieldItems(draft.value.slice(start, Math.min(pos, fieldEnd)), { currentList: symbol })
  }
  if (invalidJoin.value || awaitingJoinSpace.value) return []
  const startingField = keyword && (terms.length === 1 || (term === terms[0] && !raw))
  if (startingField && (!raw || listShortcut(raw) || !/\s/u.test(draft.value[pos - 1]))) {
    // Prefer a whole label such as “IP 地址” over treating IP as a keyword.
    const matches = fieldItems(raw)
    if (matches.length || !raw) return matches
  }

  // A space after a recognized field can start a list comparison or a new condition.
  if (!inList && raw && (pos === draft.value.length || pos === closeAt)) {
    const tail = draft.value.slice(term.textStart, pos)
    const next = /\s(\S*)$/u.exec(tail)
    if (next && (!next[1] || !choiceFor(field, raw))) {
      const at = term.textStart + next.index
      const prefix = next[1].toUpperCase()
      const joins = availableJoins.value.filter((item) => item.value.startsWith(prefix))
      const modes = typedListOptions(at, prefix)
      // Validate the current group even while its closing parenthesis is still missing.
      const insideGroup = context.value.block && (closeAt == null || closeAt === pos)
      const completed = draft.value.slice(0, at) + (insideGroup ? ')' : '')
      if (joins.length && !parseExpression(completed, props.schema).error) {
        return joins.map((item) => ({ ...item, at })).concat(modes)
      }
      if (modes.length) return modes
    }
  }
  if (startingField || (list && !inList)) return []

  // A keyword can continue with another keyword or an eligible field.
  // For enumerations, keep the remaining values ahead of other fields.
  let alternatives = []
  if (
    term.or &&
    (pos === end || pos === term.textStart) &&
    acceptedPrefix.value?.end !== term.start &&
    (field.allowOr || (!keyword && canOr(field, mode)))
  ) {
    const candidates = fieldItems(raw, { afterOr: true })
    if (!raw || (candidates.length && !choiceFor(field, raw))) {
      if ((!isChoice(field) && !field.catalogue) || !canOr(field, mode)) return candidates
      alternatives = candidates
    }
  }
  let listModes = []
  if (choosingMode.value) {
    const exclusions = exclusionModes(field, mode)
    if (field.exclude && exclusions.length) return exclusions
    const modes = availableModes(field)
    listModes = listOptions(field, availableListModes(field, modes))
    // Keep a manually typed colon editable, even for exact-only fields.
    // Selecting the suggested operator is the only action that rewrites it.
    if (directLookup.value) {
      listModes = listModes.filter((item) => item.value === 'IN')
    } else if (
      exclusions.length ||
      (!isChoice(field) &&
        (modes.length > 1 ||
          context.value.symbol === ':' ||
          (listModes.length && !field.catalogue)))
    ) {
      const options = modeOptions(modes, field).map((item) => ({
        ...item,
        kind: 'mode',
        field,
        selected: item.operator === mode
      }))
      return options.concat(exclusions, listModes)
    }
  }
  const results = []
  const multiple = list || canOr(field, mode)
  const choices = field.children || (catalogue.value && field.candidates)
  if (choices?.length) {
    const keyword = searchValue(field, raw)
    const complete = choiceFor(field, raw)
    // Trailing spaces must not reopen a completed choice when no join is available.
    if (
      complete &&
      raw &&
      pos >= term.textStart + term.text.length &&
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
      // A comma in a stored value cannot round-trip through the CSV lookup.
      if (list && /[,，]/u.test(child.value)) continue
      const label = field.choiceNames.labels.get(String(child.value))
      if (field.tree) {
        if (
          field.search
            ? child.keyword !== keyword
            : !label.toLowerCase().includes(keyword.toLowerCase())
        ) {
          continue
        }
      } else if (!field.catalogue && !complete && !matchesOption(raw, label, child.value)) {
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
  // Keep IN visible even with a long list of choices. Single values are
  // still one click away, with no intermediate mode selection.
  return listModes.concat(results, alternatives)
})

const canRetryLiteral = computed(
  () => supportsLiteral.value && !!error.value && draftIssue.value === 'SearchInvalidExpression'
)
const inputShortcuts = computed(() => {
  const shortcuts = ['/', 'Escape', clearSearchShortcut.aria]
  if (supportsLiteral.value) shortcuts.push(literalSearchShortcut.aria)
  return shortcuts.join(' ')
})

// Opening a menu under a stationary pointer must not intercept Enter.
function pointOption(index, event) {
  if (event.pointerType === 'touch') return
  active.value = -1
  pointed.value = index
}

const focusedIndex = computed(() => {
  if (active.value >= 0) return active.value
  if (['mode', 'multi-mode', 'join', 'command'].includes(suggestions.value[pointed.value]?.kind)) {
    return pointed.value
  }
  return suggestions.value.findIndex(
    (item) => (item.kind === 'command' && !error.value) || (item.kind === 'mode' && item.selected)
  )
})

const enterItem = computed(() => suggestions.value[focusedIndex.value])
const menuSections = computed(() => {
  const groups = []
  for (const [offset, item] of suggestions.value.entries()) {
    if (groups.at(-1)?.kind !== item.kind) groups.push({ kind: item.kind, offset, rows: [] })
    groups.at(-1).rows.push(item)
  }
  for (const [index, group] of groups.entries()) {
    const next = groups[index + 1]
    if (next?.kind !== 'multi-mode' && next?.kind !== 'field-multi-mode') continue
    if (group.kind === 'mode' || group.kind === 'field-mode') {
      group.heading = i18n.t('SearchOperatorSingleValueGroup')
    }
    next.heading = i18n.t('SearchOperatorMultipleValueGroup')
  }
  return groups.map((group) => ({ ...group, tip: sectionTip(group) }))
})
// After OR, remaining values and other fields can share the menu. Keep each
// title with its own rows rather than pinning the first title over both.
const inlineHeadings = computed(() =>
  menuSections.value.some((s) => s.offset && s.kind === 'field')
)

// The guide teaches the same syntax on every list. Build its sample tokens
// directly so even a list without a Name field renders the same example.
function guideExample(exampleParts) {
  return { example: exampleParts.map((part) => part.text).join(''), exampleParts }
}

function matchTips(sample) {
  const name = i18n.t('Name').trim()
  const params = { value: sample }
  return [
    ['icontains', ':', i18n.t('ListSearchTips.ContainsExample', params)],
    ['startswith', '^', i18n.t('ListSearchTips.PrefixExample', params)],
    ['exact', '=', i18n.t('ListSearchTips.EqualsExample', params)],
    ['exclude', '=', i18n.t('ListSearchTips.Exclude', params)]
  ].map(([operator, symbol, value]) => {
    const { prefix, separator } = fieldSyntax(symbol, operator === 'exclude')
    const exampleParts = [
      ...(prefix ? [{ type: 'operator', text: prefix }] : []),
      { type: 'key', text: name },
      { type: 'operator', text: separator },
      { type: 'value', text: sample }
    ]
    return {
      operator,
      label: operator === 'exclude' ? excludeMatch.value.label : modeLabels.value[operator],
      icon: matchIcons[operator],
      ...guideExample(exampleParts),
      value
    }
  })
}

function listMatchTips(sample) {
  const available = new Set(
    props.schema.fields.flatMap(multiValueModes).map((mode) => mode.operator)
  )
  const params = { first: sample, second: i18n.t('ListSearchTips.SecondExampleValue') }
  const examples = {
    ANY: i18n.t('ListSearchTips.ContainsAnyExample', params),
    ALL: i18n.t('ListSearchTips.ContainsAllExample', params),
    IN: i18n.t('ListSearchTips.EqualsAnyExample', params)
  }
  return Object.entries(listOperators)
    .filter(([, operator]) => available.has(operator))
    .map(([symbol, operator]) => ({
      label: modeLabels.value[operator],
      icon: matchIcons[operator],
      operator,
      value: examples[symbol],
      ...guideExample([
        { type: 'key', text: i18n.t('Name').trim() },
        { type: 'operator', text: fieldSyntax(symbol).separator },
        { type: 'value', text: params.first },
        { type: 'operator', text: ',' },
        { type: 'value', text: params.second },
        { type: 'operator', text: ')' }
      ])
    }))
}

// Describe the whole list, independently of the current draft's AND/OR restrictions.
// Read only metadata here. A fetched page of names or nodes is not a list of fixed choices.
function describeField(field) {
  const modes = modeOptions(matchingModes(field))
  const lists = listOptions(field)
  // Keep the same multi-value order even when IN and ALL have different case rules.
  const groups = new Map(lists.map(({ operator }) => [caseLabel(field, operator), []]))
  function addMode(source, operator, mode) {
    const label = caseLabel(source, operator)
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label).push(mode)
  }
  for (const mode of modes) addMode(field, mode.operator, mode)
  const searchable = []
  const choices = []
  function addValues(source, label) {
    if (source.tree || (source.catalogue && !source.catalogue.denied)) {
      searchable.push(label)
    } else if (source.children?.length) {
      const names = source.children.map(({ value }) => source.choiceNames.labels.get(String(value)))
      const text = searchFieldNames(names)
      if (text && !choices.some((item) => item.text === text)) choices.push({ label, text })
    }
  }
  const exact = modes.find(({ operator }) => operator === 'exact')
  if (exact || field.children?.length) addValues(field, (exact ?? modes[0]).label)
  for (const { label, value, icon, operator } of lists) {
    addMode(field, operator, { label, icon })
    if (candidateSource({ field, symbol: value })) addValues(field, value)
  }
  const excludeKey = canExclude(field) ? props.schema.pairs.get(field.value) : undefined
  if (excludeKey) {
    const reverse = props.schema.byKey.get(excludeKey)
    for (const { operator } of supportedExclusions(reverse)) {
      const exclusion = exclusionOptions.value[operator]
      addMode(reverse, operator, exclusion)
      if (operator === 'exact' || reverse.children?.length) addValues(reverse, exclusion.label)
    }
  }
  return {
    label: displayLabel(field),
    value: field.value,
    excludeKey,
    icon: fieldIcon(field),
    modeGroups: Array.from(groups, ([label, modes]) => ({ label, modes })),
    choices,
    lookup: searchable.length
      ? i18n.t('ListSearchTips.FindCandidates', { modes: searchFieldNames(searchable) })
      : ''
  }
}

const fieldReference = computed(() => props.schema.fields.map(describeField))

function searchGuideLabel(hasFields, fuzzy) {
  if (!hasFields) return i18n.t('ListSearchTips.Fuzzy')
  return fuzzy ? i18n.t('ListSearchTips.FilterOrSearch') : i18n.t('ListSearchTips.FilterByField')
}

const searchGuide = computed(() => {
  const fuzzy = supportsLiteral.value
  const hasFields = props.schema.fields.length > 0
  if (!hasFields && !fuzzy) return
  const label = searchGuideLabel(hasFields, fuzzy)
  const single = []
  if (fuzzy) {
    const fields = searchFieldList(keywordFields.value)
    single.push({
      label: i18n.t('ListSearchTips.KeywordSearch'),
      fieldList: fields.text ? fields : null,
      value: fields.text
        ? i18n.t('ListSearchTips.PressEnterWithFields', { fields: fields.text })
        : i18n.t('ListSearchTips.PressEnter')
    })
  }
  const sample = i18n.t('ListSearchTips.ExampleValue')
  const matches = matchTips(sample)
  matches[0].subsection = i18n.t('SearchOperatorSingleValueGroup')
  matches.at(-1).note = i18n.t('ListSearchTips.LookupCandidates')
  const listMatches = listMatchTips(sample)
  if (listMatches.length) {
    listMatches[0].subsection = i18n.t('SearchOperatorMultipleValueGroup')
    listMatches.at(-1).note = i18n.t('ListSearchTips.MoreListValues')
  }
  const keyword = 'admin'
  const combined = fuzzy &&
    hasFields && {
      ...guideExample([
        { type: 'value', text: keyword },
        { type: 'join', text: ' AND ' },
        ...matches[0].exampleParts
      ]),
      value: i18n.t('ListSearchTips.CombinedRule', { keyword, value: sample })
    }
  single.push(
    { label: i18n.t('ListSearchTips.FieldSearch'), value: i18n.t('ListSearchTips.ChooseField') },
    ...matches,
    ...listMatches
  )
  const multiple = [
    {
      label: i18n.t('ListSearchTips.AddCondition'),
      intro: i18n.t('ListSearchTips.More'),
      ...combined
    },
    {
      subsection: i18n.t('ListSearchTips.LogicalOperators'),
      join: true,
      icon: joinIcons.AND,
      label: i18n.t('SearchJoinAnd'),
      value: i18n.t('ListSearchTips.MatchAll')
    },
    {
      join: true,
      icon: joinIcons.OR,
      label: i18n.t('SearchJoinOr'),
      value: i18n.t('ListSearchTips.MatchAny')
    },
    {
      heading: true,
      label: i18n.t('ListSearchTips.Grouping'),
      example: '(A AND B) OR (C OR D) OR (E AND F)'
    },
    {
      indented: true,
      label: i18n.t('ListSearchTips.WithinGroup'),
      value: i18n.t('ListSearchTips.WithinRule')
    },
    {
      indented: true,
      label: i18n.t('ListSearchTips.BetweenGroups'),
      value: i18n.t('ListSearchTips.BetweenRule')
    },
    {
      indented: true,
      label: i18n.t('ListSearchTips.Nesting'),
      value: i18n.t('ListSearchTips.NestingRule')
    },
    {
      heading: true,
      label: i18n.t('ListSearchTips.SeparateSearches'),
      value: i18n.t('ListSearchTips.SeparateRule')
    }
  ]
  const advanced = [
    { label: i18n.t('ListSearchTips.FindField'), value: i18n.t('ListSearchTips.FilterFields') }
  ]
  if (fuzzy) {
    advanced.push({
      label: i18n.t('ListSearchTips.LiteralSearch'),
      value: i18n.t('ListSearchTips.Literal'),
      literalShortcut: i18n.t('ListSearchTips.LiteralShortcut', {
        shortcut: literalSearchShortcut.aria
      })
    })
  }
  const sections = [
    { id: 'single', title: i18n.t('ListSearchTips.SingleCondition'), rows: single },
    { id: 'multiple', title: i18n.t('ListSearchTips.MultipleConditions'), rows: multiple },
    { id: 'advanced', title: i18n.t('ListSearchTips.AdvancedActions'), rows: advanced }
  ]
  const shortcuts = {
    commands: [
      { command: commandPrefix, label: i18n.t('ListSearchTips.ListCommands') },
      ...commands.value.map(({ value, label }) => ({ command: value, label }))
    ],
    focus: [
      { keys: '/', label: i18n.t('ListSearchTips.FocusSearch') },
      { keys: moreSearchShortcut.aria, label: i18n.t('MoreSearch') }
    ],
    selection: [
      { keys: 'ArrowUp ArrowDown', label: i18n.t('ListSearchTips.MoveSelection') },
      { keys: 'Enter', alternate: 'Tab', label: i18n.t('ListSearchTips.ChooseSuggestion') }
    ],
    search: [{ keys: 'Enter', label: i18n.t('ListSearchTips.RunSearch') }],
    editing: [
      { keys: clearSearchShortcut.aria, label: i18n.t('ListSearchTips.ClearInput') },
      { keys: 'Escape', label: i18n.t('ListSearchTips.CloseMenu') }
    ]
  }
  if (fuzzy) {
    shortcuts.search.push({
      keys: literalSearchShortcut.aria,
      label: i18n.t('ListSearchTips.LiteralSearch')
    })
  }
  const help = sections.map(({ title, rows }) => title + '\n' + describeRows(rows)).join('\n')
  if (hasFields) sections.push({ id: 'fields', title: i18n.t('ListSearchTips.FieldReference') })
  sections.push({ id: 'shortcuts', title: i18n.t('ListSearchTips.QuickCommands'), shortcuts })
  return { label, help, sections, resourceTitle: props.resourceTitle }
})

// Only syntax mentioned in the copy gets a color. A quoted phrase is one value.
function descriptionParts(
  value,
  syntax = /("[^"]+"|'[^']+'|\b(?:AND|OR|ANY|ALL|IN)\b|\B[:^=-]\B)/gu
) {
  return value.split(syntax).map((text, i) => {
    if (i % 2 === 0) return { text }
    if (text.length === 1 || Object.hasOwn(listOperators, text)) return { type: 'operator', text }
    return { type: /^["']/u.test(text) ? 'value' : 'join', text }
  })
}

// Tokenize only the examples when the guide opens, never on every keystroke.
function prepareHelp(tip) {
  const sections = tip.sections.map((section) => ({
    ...section,
    rows: section.rows?.map((row) => ({
      ...row,
      descriptionParts:
        row.value && !row.fieldList && descriptionParts(row.example ? ' ' + row.value : row.value),
      // The localized tip label can end with a colon. Only = and - are syntax here.
      noteParts: row.note && descriptionParts(row.note, /(\B[=-]\B)/gu),
      exampleParts:
        row.exampleParts ??
        (row.example &&
          highlightedParts(row.example, tokenize(row.example, props.schema).highlights))
    }))
  }))
  return { ...tip, sections }
}

function describeRows(rows) {
  return rows
    .map(({ subsection, label, intro, example, value, note, literalShortcut }) =>
      [subsection, [label, intro, example, value, note, literalShortcut].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n')
}

function detailedTip(label, details) {
  return details.length ? { label, help: describeRows(details) } : { label }
}

function matchMenuTip(rows) {
  const selected = enterItem.value
  const tip = { label: i18n.t('ListSearchTips.MatchType') }
  const { label } = selected
    ? withCaseHint(
        tip,
        selected.field,
        selected.operator || modeFor(selected.field, selected.symbol)
      )
    : tip
  if (rows.length === 1) return { label }
  const { field } = context.value
  const sample = field.children?.[0]?.label || i18n.t('ListSearchTips.Value')
  return detailedTip(
    label,
    rows.map((item) => ({
      label: item.label,
      icon: item.icon,
      example:
        fieldPrefix(field.value, item.symbol || item.value, displayLabel(field), item.excluded) +
        quoteValue(String(sample))
    }))
  )
}

function joinMenuTip(rows) {
  const descriptions = {
    AND: i18n.t('ListSearchTips.MatchAll'),
    OR: i18n.t('ListSearchTips.MatchAny')
  }
  const details = rows.map((item) => ({
    join: true,
    label: item.label,
    value: descriptions[item.value]
  }))
  if (joinAtCaret(parsed.value, caret.value)) {
    details.push({
      label: i18n.t('ListSearchTips.Grouping'),
      value: i18n.t('ListSearchTips.GroupRule')
    })
  }
  const label = suggestions.value.some((item) => item.kind === 'multi-mode')
    ? i18n.t('ListSearchTips.AddConditionOrListTitle')
    : i18n.t('ListSearchTips.AddConditionTitle')
  return detailedTip(label, details)
}

const valueHints = computed(() => ({
  icontains: i18n.t('ListSearchTips.EnterContains'),
  startswith: i18n.t('ListSearchTips.EnterPrefix'),
  exact: i18n.t('ListSearchTips.EnterEquals')
}))

function choiceMatchTip(field, mode) {
  if (!field.exclude) return { label: valueHints.value[mode] }
  if (mode === 'exact') return { label: i18n.t('ListSearchTips.ExcludeEqualsLookupTitle') }
  return exclusionOptions.value[mode]
}

function listValueTip() {
  const { field, raw } = context.value
  if (pendingComma.value != null) {
    if (isChoice(field) && !suggestions.value.length) {
      return { label: i18n.t('ListSearchTips.SubmitSearch') }
    }
    return { label: i18n.t('ListSearchTips.ContinueList') }
  }
  if (raw && (!isChoice(field) || choiceFor(field, raw))) {
    return { label: i18n.t('ListSearchTips.MoreListValues') }
  }
  const canPick = field.children?.length || (catalogue.value && !catalogue.value.denied)
  return {
    label: canPick
      ? i18n.t('ListSearchTips.PickListValues')
      : i18n.t('ListSearchTips.EnterListValues')
  }
}

function choiceMenuTip() {
  if (context.value.inList) return listValueTip()
  const { field, mode } = context.value
  const tip = choiceMatchTip(field, mode)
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

function sectionTip({ kind, rows }) {
  if (isFieldMode(kind)) return
  if (kind === 'multi-mode' && rows[0].at != null) {
    return { label: i18n.t('SearchOperatorMultipleValueGroup') }
  }
  if (kind === 'multi-mode' || kind === 'choice') return withCaseHint(choiceMenuTip())
  if (kind === 'command') return { label: i18n.t('ListSearchTips.SelectCommand') }
  if (kind === 'mode') return matchMenuTip(rows)
  if (kind === 'join') return joinMenuTip(rows)
  if (rows[0].explicitMode) {
    const { symbol, value } = rows[0]
    const operator = modeFor(props.schema.byKey.get(value), symbol)
    return { label: symbol + ' · ' + modeLabels.value[operator] }
  }
  if (rows[0].excluded) {
    return {
      label: i18n.t('ListSearchTips.ExcludeFields'),
      help: i18n.t('ListSearchTips.ExcludeHelp')
    }
  }
  const { field, raw, pos, closeAt } = context.value
  if (!raw || field.value !== 'search' || draftIssue.value) return searchGuide.value
  const canAppend = (pos === draft.value.length || pos === closeAt) && availableJoins.value.length
  return {
    ...searchGuide.value,
    label: canAppend
      ? i18n.t('ListSearchTips.FieldHintWithAppend')
      : i18n.t('ListSearchTips.FilterOrPressEnter')
  }
}

function emptyValueHint(field, mode) {
  if (field.value === 'search') return
  if (field.exclude) {
    if (mode === 'exact') return i18n.t('ListSearchTips.EnterExcludeEquals')
    return exclusionOptions.value[mode]?.label
  }
  if (matchingModes(field).some((item) => item.operator === mode)) return valueHints.value[mode]
}

const menuTip = computed(() => {
  if (!focused.value || error.value || inlineHeadings.value) return
  if (currentCommand.value) return currentCommand.value
  if (menuSections.value.length) return menuSections.value[0].tip
  if (!draft.value) return searchGuide.value
  const { field, mode, term, raw, pos, valueStart, closeAt } = context.value
  if (pos < valueStart || invalidJoin.value) return
  if (awaitingJoinSpace.value) {
    return { label: i18n.t('ListSearchTips.SpaceAfterJoin') }
  }
  if (context.value.inList) return withCaseHint(listValueTip())
  // Keep the same title across the debounce and the request, before choices arrive.
  if (catalogue.value && (suggestionTimer.value || catalogue.value.pending)) {
    return withCaseHint(choiceMenuTip())
  }
  if (field.tree && field.search && !lookupDone.value) return withCaseHint(choiceMenuTip())
  if (!term.text) {
    const label = emptyValueHint(field, mode)
    if (label) return withCaseHint({ label })
  }
  if (field.tree && !raw) return { label: i18n.t('NodeFilterSearch') }
  if (field.tree && !choiceFor(field, raw)) {
    return { label: i18n.t('GlobalSearch.NoResults') }
  }

  // A completed condition has no selectable row. Offer Space only when
  // typing it here would actually open the list of logical operators.
  if (!raw || (pos !== draft.value.length && pos !== closeAt) || draftIssue.value) return
  const canAppend = availableJoins.value.length && !hasOpenKeywordQuote(draft.value)
  return withCaseHint({
    label: canAppend
      ? i18n.t('ListSearchTips.SearchOrAppend')
      : i18n.t('ListSearchTips.SubmitSearch')
  })
})

const open = computed(
  () =>
    focused.value &&
    !dismissed.value &&
    !composing.value &&
    (!!error.value || !!menuTip.value || suggestions.value.length > 0)
)
const interacting = computed(() => focused.value || !!draft.value)
watch(interacting, (value) => emit('interaction-change', value))

// Every heading in the same search controls one guide, including split menus.
watch(open, (visible) => {
  if (!visible) activeHelp.value = null
})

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
function finishPendingComma() {
  const at = pendingComma.value
  if (at == null) return
  pendingComma.value = null
  input.value.setRangeText('', at, at + 1, 'preserve')
  draft.value = input.value.value
  syntax.value = replaceSyntax(syntax.value, at, at + 1, 0)
}
function updateCaret(show) {
  if (!input.value) return
  if (pendingComma.value != null && input.value.selectionStart !== pendingComma.value + 1) {
    finishPendingComma()
  }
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
  activeHelp.value = null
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
  onFocus()
}
function onFocus() {
  if (focusFrame != null) return
  focused.value = true
  updateCaret(true)
}
function onMenuMouseDown(event) {
  // Keep the caret for option clicks, but allow selecting text in a side hint.
  if (!event.target.closest('.search-help-panel')) event.preventDefault()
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
function undoEmptyMatch(value, pos) {
  const { start, valueStart, term, listEnd, field, fieldEnd } = context.value
  if (pos !== valueStart || term.text) return false
  const shortcut = acceptedPrefix.value?.match.shortcut
  if (listEnd === pos) {
    const label = value.slice(start, fieldEnd)
    replace(start, pos + 1, shortcut || fieldPrefix(field.value, undefined, label))
    return true
  }
  if (shortcut) {
    replace(start, valueStart, shortcut)
    return true
  }
  // Field first: keep its spelling and separator, then offer the modes again.
  if (matchSymbol(value[start]) !== '^' || matchSymbol(value[pos - 1]) !== ':') return false
  replace(start, valueStart, value.slice(start + 1, valueStart))
  return true
}
// Typing a separator already inserted by a list choice should not duplicate it.
function skipListDelimiter(event) {
  const { selectionStart: pos, selectionEnd } = event.target
  if (event.inputType !== 'insertText' || !event.cancelable || pos !== selectionEnd) return false
  if (pendingComma.value != null && pos === pendingComma.value + 1 && /^[,，]$/u.test(event.data)) {
    return true
  }
  if (pos !== context.value.listEnd) return false
  if (/[)）]/u.test(event.data)) {
    input.value.setSelectionRange(pos + 1, pos + 1)
    updateCaret(true)
    return true
  }
  return pos === context.value.valueStart && /[(（]/u.test(event.data)
}
function onBeforeInput(event) {
  const { value, selectionStart, selectionEnd } = event.target
  inputSelection = { start: selectionStart, end: selectionEnd }
  if (event.isComposing || composing.value) return
  if (skipListDelimiter(event)) return event.preventDefault()
  if (
    event.inputType === 'deleteContentBackward' &&
    event.cancelable &&
    selectionStart === selectionEnd &&
    undoEmptyMatch(value, selectionStart)
  ) {
    event.preventDefault()
    return
  }
  // A typed symbol selects a visible matching mode. Leave pasted text,
  // replacement selections and symbols inside values to the native editor.
  const symbol = matchSymbol(event.data)
  if (
    event.inputType === 'insertText' &&
    event.cancelable &&
    ['^', '=', ':', '-'].includes(symbol) &&
    selectionStart === selectionEnd &&
    selectionStart === context.value.valueStart &&
    open.value
  ) {
    const mode = suggestions.value.find((item) => item.kind === 'mode' && item.value === symbol)
    if (mode) {
      event.preventDefault()
      return choose(mode)
    }
  }
  if (!['(', '（'].includes(event.data)) return
  const proposed = value.slice(0, selectionStart) + event.data + value.slice(selectionEnd)
  if (tokenizeDraft(proposed).error !== 'SearchNestedGroup') return
  event.preventDefault()
  dismissed.value = false
  error.value = i18n.t('SearchNestedGroup')
}
function onInput() {
  const editor = input.value
  pendingComma.value = null
  const previousCommand = currentCommand.value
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
  typedPrefix.value =
    editor.selectionStart === editor.value.length && /[:：=＝]$/u.test(editor.value)
  if (!composing.value) {
    let { selectionStart: from, selectionEnd: to } = editor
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
      syntax.value = replaceSyntax(syntax.value, at, at, inserted.length)
    }
    draft.value = text
    if (editor.value !== draft.value) {
      editor.value = draft.value
      editor.setSelectionRange(start, end)
    }
  }
  error.value =
    !composing.value && parsed.value.error === 'SearchNestedGroup'
      ? i18n.t('SearchNestedGroup')
      : ''
  if (!draft.value) setEditing(null)
  updateCaret(true)
  // Preview only the guide. Other commands must wait for an explicit selection.
  if (currentCommand.value === helpCommand.value) openHelp()
  else if (previousCommand === helpCommand.value) activeHelp.value = null
}

function setEditing(group) {
  editing.value = group
  emit('edit', group)
}
function write(text, pos = text.length) {
  pendingComma.value = null
  typedPrefix.value = false
  const tokens = tokenizeDraft(text)
  // A selection confirms only parsed operators, never punctuation inside a value.
  for (const { type, start } of tokens.highlights) {
    if (type !== 'operator') continue
    const symbol = matchSymbol(text[start])
    if (symbol !== text[start]) text = text.slice(0, start) + symbol + text.slice(start + 1)
  }
  const grouped = groupDraft(text, tokens, pos)
  const previous = draft.value
  draft.value = grouped.text
  pos = grouped.start
  // Choosing a value or another field must not forget earlier shortcut choices.
  const matches = trackInput(
    syntax.value.filter((span) => span.match),
    previous,
    draft.value,
    pos
  )
  syntax.value = confirmedSyntax(draft.value, parsed.value)
  for (const { start, end, match } of matches) {
    const span = syntax.value.find((item) => item.start === start && item.end === end)
    if (span) span.match = match
  }
  inputSelection = null
  input.value.value = draft.value
  input.value.focus({ preventScroll: true })
  input.value.setSelectionRange(pos, pos)
  error.value = ''
  updateCaret(true)
}

function replace(start, end, value, suffix = '') {
  write(draft.value.slice(0, start) + value + suffix + draft.value.slice(end), start + value.length)
}

function appendClause(at, pos, join) {
  // Keep the closing bracket on the same side of the caret. Only a user
  // who moves past it (ArrowRight or ')') starts a sibling group.
  const before = draft.value.slice(0, at).trimEnd()
  const next = before + ' ' + join + ' '
  write(next + draft.value.slice(pos), next.length)
}

function acceptMode(shortcut) {
  const span = syntax.value.find((item) => item.end === caret.value)
  if (span) span.match = { shortcut }
}

// Only a confirmed menu choice inserts a list call. Typed words may be ordinary keywords.
function insertList(start, valueStart, prefix) {
  const { term } = context.value
  const end = Math.max(valueStart, term.textStart + term.text.length)
  const text =
    draft.value.slice(0, start) +
    prefix +
    draft.value.slice(valueStart, end) +
    ')' +
    draft.value.slice(end)
  write(text, start + prefix.length)
}

function chooseValue(item) {
  const { field, symbol, term, listEnd, openAt, valueStart } = context.value
  field.catalogue?.remember(item)
  const space =
    term.or && openAt !== term.start - 1 ? ' ' : draft.value.slice(term.start, term.textStart)
  const value = space + quoteValue(item.label)
  // Picking the last value also completes a manually typed IN(. Leave a
  // temporary comma at the caret, just like a list inserted from the menu.
  if (symbol === 'IN' && term.end === (listEnd ?? draft.value.length)) {
    const close = draft.value[valueStart - 1] === '（' ? '）' : ')'
    replace(term.start, term.end, value + ',', listEnd == null ? close : '')
    pendingComma.value = caret.value - 1
  } else {
    // A middle item already has its own separator. Never replace its neighbours.
    replace(term.start, term.textStart + term.text.length, value)
  }
  // Keep the chosen ID, even if the display name was disambiguated with "(2)".
  if (field.tree) dismissed.value = true
}

function choose(item) {
  if (item.kind === 'command') {
    // The error's help row is an action on the existing draft, not a typed command.
    if (error.value) return toggleHelp()
    reset(true)
    return item.run()
  }
  const { start, valueStart, term, pos } = context.value
  if (isFieldMode(item.kind)) {
    const prefix = item.kind === 'field-multi-mode' ? item.value + ' ' : item.value
    return replace(pos, Math.max(pos, valueStart), prefix)
  }
  if (item.kind === 'field') {
    const prefix = fieldPrefix(item.value, item.symbol, item.label, item.excluded)
    // Complete only the typed prefix. Preserve both the value to the right
    // of the caret and the rest of the surrounding expression.
    const from = item.afterOr ? term.start : start
    const fieldEnd = start === valueStart ? Math.max(start, pos) : valueStart
    const to = item.afterOr ? pos : fieldEnd
    const needsGap = item.afterOr
      ? context.value.openAt !== term.start - 1
      : start === valueStart && start > 0 && context.value.openAt == null
    const text = (needsGap ? ' ' : '') + prefix
    if (item.list && !context.value.list) insertList(from, to, text)
    else replace(from, to, text)
    if (item.explicitMode) acceptMode(item.symbol)
    if (item.excluded && matchingModes(context.value.field).length === 1) acceptMode('-')
  } else if (item.kind === 'multi-mode') {
    if (item.at != null) {
      // Preserve the spelling of the field and replace only the typed mode prefix.
      return insertList(item.at, pos, fieldSyntax(item.value).separator)
    }
    const prefix = fieldPrefix(item.field.value, item.value, displayLabel(item.field))
    // Switching modes while the caret is before an existing value wraps it
    // in place. The next field and any surrounding group remain untouched.
    insertList(start, valueStart, prefix)
  } else if (item.kind === 'mode') {
    const prefix = fieldPrefix(
      item.field.value,
      item.symbol ?? item.value,
      item.field.displayName ? item.field.label : undefined,
      item.excluded
    )
    replace(start, valueStart, prefix)
    if (!item.chooseComparison) acceptMode()
  } else if (item.kind === 'choice') {
    chooseValue(item)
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
  // Keep the first Down on a candidate when IN precedes a direct value list.
  if (
    current < 0 &&
    step === 1 &&
    suggestions.value[0].kind === 'multi-mode' &&
    suggestions.value[1]?.kind === 'choice'
  ) {
    active.value = 1
    return
  }
  active.value = step === 1 ? (current + 1) % n : current <= 0 ? n - 1 : current - 1
}

function confirmSelection() {
  const item = open.value && enterItem.value
  return item ? choose(item) : submit()
}

function dismissMenu({ keepFocus = false } = {}) {
  // Restore focus from the help panel before dismissing, since focus reopens suggestions.
  if (keepFocus) input.value.focus({ preventScroll: true })
  active.value = pointed.value = -1
  dismissed.value = true
  if (!keepFocus) {
    input.value.blur()
    menu.value?.blur()
  }
}

function onKey(event) {
  // Keep native keyboard activation on the submit and clear buttons.
  if (event.target !== input.value && event.currentTarget !== menu.value) return
  if (composing.value || event.isComposing || event.keyCode === 229) return
  const { key } = event
  if (
    (key === ')' || key === '）') &&
    (context.value.closeAt === caret.value || context.value.listEnd === caret.value) &&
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
    if (!event.repeat) dismissMenu({ keepFocus: open.value })
    return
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
    if (literalSearchShortcut.matches(event) && supportsLiteral.value) {
      // Quote the entire visible draft, even when the menu has a highlighted suggestion.
      if (draft.value.trim()) return submit(JSON.stringify(draft.value))
      return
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
  pendingComma.value = null
  draft.value = error.value = ''
  syntax.value = []
  inputSelection = null
  typedPrefix.value = false
  caret.value = scroll.value = 0
  active.value = pointed.value = -1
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

function missingAliases(clauses) {
  const missing = new Map()
  for (const clause of clauses) {
    const source = candidateSource(clause)
    if (!source || source.namesOnly || source.denied) continue
    const { field, terms, symbol } = clause
    for (const { text } of terms) {
      const choice = choiceFor(field, text)
      if (choice) {
        source.remember(choice)
        continue
      }
      const keyword = searchValue(field, text)
      if (symbol === 'IN' && isProtocolPair(field, keyword)) continue
      if (!missing.has(source)) missing.set(source, new Map())
      missing.get(source).set(keyword.toLowerCase(), keyword)
    }
  }
  return missing
}

// A single suggestions page may resolve several pasted labels.
async function loadAliases(source, keywords, current) {
  for (const keyword of keywords.values()) {
    if (!current(source) || source.denied) return
    await source.load(keyword)
    if (!current(source)) return
    for (const item of source.items) {
      const label = keywords.delete(item.label.toLowerCase())
      const value = keywords.delete(String(item.value).toLowerCase())
      if (label || value) source.remember(item)
    }
  }
}

// Reuse in-flight requests and ignore results for a superseded draft.
async function resolveAliases(missing, text) {
  const current = (source) =>
    draft.value === text &&
    !dismissed.value &&
    focused.value &&
    parsed.value.clauses.some((clause) => candidateSource(clause) === source)
  await Promise.all([...missing].map(([source, words]) => loadAliases(source, words, current)))
  await nextTick()
  return [...missing.keys()].every(current)
}

async function submit(text = draft.value) {
  if (composing.value) return
  if (text === draft.value && pendingComma.value != null) {
    finishPendingComma()
    text = draft.value
  }
  focus()
  if (text === draft.value && currentCommand.value) return choose(currentCommand.value)
  if (!text.trim()) return
  // Validate the whole expression before fetching any unresolved labels.
  // An invalid paste must never generate a request for each list item.
  let result = parseExpression(text, props.schema)
  if (text === draft.value) clearSuggestionTimer()
  if (result.error === 'SearchInvalidChoice' && result.field.search) {
    const loaded = await lookup(result.field, result.value)
    if (!loaded || draft.value !== text) return
    result = parseExpression(text, props.schema)
  }
  if (!result.error && text === draft.value) {
    const missing = missingAliases(parsed.value.clauses)
    if (missing.size) {
      if (!(await resolveAliases(missing, text))) return
      result = parseExpression(text, props.schema)
    }
  }
  if (result.error) {
    const field = result.field
    if (
      result.error === 'SearchInvalidExpression' &&
      parsed.value.clauses.some(
        (clause) =>
          clause.list && (clause.listEnd == null || clause.terms.some((term) => !term.text))
      )
    ) {
      error.value = i18n.t('ListSearchTips.CompleteList')
      return
    }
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
    if (result.error === 'SearchTooManyValues') {
      error.value = i18n.t('ListSearchTips.TooManyValues', {
        field: label,
        limit: valueLimit(field)
      })
      return
    }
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

function menuMaxHeight(panel, availableHeight, stackedHelpHeight) {
  let limit = Math.max(0, Math.min(320, availableHeight))
  const list = panel.querySelector('.suggestion-scroll')
  const rowHeight = list?.querySelector('.suggestion')?.offsetHeight
  if (!rowHeight) return limit

  // Count only complete rows, including any dividers and titles in the scroll area.
  const fixedHeight = panel.offsetHeight - list.offsetHeight
  if (stackedHelpHeight) {
    // Keep up to three options reachable when the full guide needs the space.
    const reserve = Math.min(limit, availableHeight / 2, fixedHeight + 3 * rowHeight)
    limit = Math.min(limit, Math.max(reserve, availableHeight - stackedHelpHeight))
  }
  // Headings below the visible fields must not displace rows at the top.
  const space = limit - fixedHeight
  let height = Math.floor(space / rowHeight) * rowHeight
  let headings = 0
  const top = list.getBoundingClientRect().top
  for (const group of list.querySelectorAll('.suggestion-group')) {
    const offset = group.getBoundingClientRect().top - top
    if (offset >= height) break
    const size =
      Number.parseFloat(getComputedStyle(group).paddingTop) +
      (group.querySelector('.search-tip, .mode-heading')?.offsetHeight || 0)
    if (offset + size <= 0) continue
    headings += size
    const rows = Math.floor((space - headings) / rowHeight)
    if (rows < 1) return limit
    height = rows * rowHeight + headings
  }
  return height > 0 ? fixedHeight + height : limit
}

// Scrolling past a heading changes the available number of pixels. Keep the
// last row in view when the viewport shrinks after keyboard navigation.
function fitMenuHeight(panel, availableHeight, stackedHelpHeight) {
  const height = menuMaxHeight(panel, availableHeight, stackedHelpHeight) + 'px'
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
function updateInputViewport() {
  const editor = input.value
  if (!editor) return
  // Text can still be clipped with the caret at the start, or after blur.
  overflowing.value = !!draft.value && editor.scrollWidth > editor.clientWidth
  if (!focused.value || composing.value || editor.selectionStart !== editor.selectionEnd) {
    return
  }
  if (overflowing.value) {
    const x = textLeft(editor.selectionStart) - paint.value.getBoundingClientRect().left
    const width = editor.clientWidth - parseFloat(getComputedStyle(editor).paddingInlineEnd)
    if (x > editor.scrollLeft + width) editor.scrollLeft = Math.ceil(x - width)
    else if (x < editor.scrollLeft) editor.scrollLeft = Math.floor(x)
  }
  updateScroll()
}
watch([draft, caret, focused, composing], updateInputViewport, { flush: 'post' })
watch(interacting, (visible, _, onCleanup) => {
  if (!visible || typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(updateInputViewport)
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
    position.value = { visibility: 'hidden', zIndex: nextZIndex() }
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
      const gap = 4
      const { x, y, placement, middlewareData } = await computePosition(reference, panel, {
        strategy: 'fixed',
        placement: 'bottom-start',
        middleware: [
          offset(({ rects }) => ({
            mainAxis: gap,
            crossAxis: left == null ? 0 : left - rects.reference.x
          })),
          flip({ padding: 8, crossAxis: false, flipAlignment: false }),
          shift({
            padding: 8,
            boundary: props.alignFieldMenuRight && left != null ? reference : undefined
          }),
          size({
            padding: 8,
            apply(state) {
              panel.style.setProperty('--field-menu-space', state.availableWidth + 'px')
              const stackedHelpHeight = helpPanel.value?.place(state, gap)
              const limit = Math.min(
                state.availableHeight,
                pinnedStack.value?.menuHeight ?? Infinity
              )
              fitMenuHeight(panel, limit, stackedHelpHeight)
            }
          }),
          hide()
        ]
      })
      if (panel !== menu.value) return
      panel.dataset.tooltipExtend = placement.split('-')[0]
      // When the list opens upward, keep its help below it and clear of the input.
      const pinnedLift = pinnedStack.value?.above ? pinnedStack.value.guideHeight + gap : 0
      const lift = placement.startsWith('top')
        ? (helpPanel.value?.belowHeight(gap) ?? pinnedLift)
        : 0
      const top = y - lift
      const menuLeft = pinnedPanel.value?.menuLeft(x, top, panel, gap) ?? x
      position.value = {
        zIndex: position.value.zIndex,
        left: menuLeft + 'px',
        top: top + 'px',
        visibility: middlewareData.hide?.referenceHidden ? 'hidden' : 'visible'
      }
    }
    let frame
    function updatePosition() {
      if (menu.value !== panel) return
      reposition().catch((error) => {
        if (menu.value !== panel) return
        dismissed.value = true
        console.warn('Could not position search suggestions', error)
      })
    }
    // Defer observer-driven size changes to avoid resize loops in WebKit.
    function schedulePosition() {
      if (frame != null) return
      frame = requestAnimationFrame(() => {
        frame = null
        updatePosition()
      })
    }
    // Move the menu in the same render as the new rows. Waiting a frame here
    // would flash the match menu at the previous field menu's position.
    const rowGroups = () => menuSections.value.map((group) => group.rows.length).join(',')
    onCleanup(watch([draft, caret, menuTip, rowGroups], updatePosition, { flush: 'post' }))
    onCleanup(watch([scroll, activeHelp, pinnedStack], schedulePosition, { flush: 'post' }))
    function onScroll(event) {
      if (event.target.matches('.suggestion-scroll')) schedulePosition()
    }
    panel.addEventListener('scroll', onScroll, true)
    onCleanup(() => panel.removeEventListener('scroll', onScroll, true))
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
  @include syntax.operator-palette;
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
  > .literal-retry,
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
  .mode-options {
    color: var(--search-operator);
  }
  .mode-heading {
    @include menu.heading($row-inset);
    grid-column: 1 / -1;
    padding-block: 3px;
    color: var(--dropdown-muted-color);
  }
  .mode-symbol {
    font:
      12px/18px ui-monospace,
      'SFMono-Regular',
      Consolas,
      monospace;
    text-align: right;
    color: var(--dropdown-muted-color);
  }
  // Keep the divider inside the measured heading so the menu ends on a full row.
  .search-tip:has(+ :is(.suggestion-scroll, .suggestion)),
  .search-error:has(+ .suggestion-scroll),
  .suggestion-scroll + .literal-retry,
  .suggestion-group + .suggestion-group {
    position: relative;
    &::after {
      content: '';
      position: absolute;
      inset: auto 0 $divider-gap;
      height: 1px;
      background: var(--el-border-color-light);
      pointer-events: none;
    }
  }
  > .search-tip:has(+ .suggestion-scroll),
  .suggestion-group > .search-tip {
    padding-bottom: menu.$padding-y + $divider-height;
  }
  .suggestion-scroll + .literal-retry::after,
  .suggestion-group + .suggestion-group::after {
    inset-block: $divider-gap auto;
  }
  .suggestion-group + .suggestion-group {
    padding-top: $divider-height;
  }
  .search-error {
    padding: $row-inset;
    line-height: 18px;
    color: var(--el-color-danger);
    &:has(+ .suggestion-scroll) {
      padding-bottom: $row-inset + $divider-height;
    }
  }
  > .literal-retry {
    @include menu.heading($row-inset);
    padding-block: $row-inset;
    display: flex;
    align-items: flex-start;
    gap: $label-gap;
    color: var(--dropdown-muted-color);
    > .svg-icon {
      flex: none;
      font-size: $icon-width;
      margin-top: 3px;
    }
  }
  .suggestion-scroll + .literal-retry {
    padding-top: $row-inset + $divider-height;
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
      &.command-symbol {
        width: $icon-width;
        text-align: center;
        font-weight: 600;
        color: var(--dropdown-muted-color);
      }
      &.field-icon,
      &.choice-icon,
      &.command-icon {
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
