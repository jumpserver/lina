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
        @copy="copyDraft"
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
              @click.stop="choose(item)"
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
                v-else-if="showSearchFieldKeys && item.kind === 'field' && item.label !== item.key"
                v-button-tooltip.overflow.verbatim="!activeHelp && item.key"
                class="key"
                >{{ item.key }}</span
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
import {
  acceptsComma,
  listOperators,
  matchesOption,
  modeFor,
  multiValueModes,
  valueLimit
} from './fields'
import { expressionLogic, groupForJoin, joinAtCaret } from './logic'
import { replaceSyntax, trackInput } from './searchAction'
import {
  canOr,
  canRepeat,
  choiceFor,
  commandPrefix,
  copyExpression,
  editableExpression,
  fieldSyntax,
  draftExpression,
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
// Only unchanged menu completions and restored tokens carry search semantics.
const syntaxSpans = ref([])
// Only a separator inserted by picking an IN value is provisional.
const pendingComma = ref(null)
// Keep one menu action, never a history of keystrokes.
let beforeCompletion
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
const position = ref({})
const store = useStore()
const supportsLiteral = computed(() => props.schema.keyword.operators.length > 0)
const keywordFields = computed(() => (supportsLiteral.value ? props.searchConfig.fields || [] : []))
const keywordHint = computed(() => {
  if (!focused.value || draft.value || composing.value || !keywordFields.value.length) return ''
  return searchFieldHint(keywordFields.value)
})
const draftInput = computed(() => draftExpression(draft.value, syntaxSpans.value))
const explicit = computed(() => !!draftInput.value.options.expression)
const inExpression = computed(() => {
  const { first, last } = draftInput.value
  return explicit.value && caret.value > first && caret.value <= last
})
const literalPosition = computed(() =>
  draftInput.value.quotes.some(({ start, end }) => caret.value > start && caret.value <= end)
)
const suppressCompletions = computed(
  () => literalPosition.value || (explicit.value && !inExpression.value)
)
const showSearchFieldKeys = computed(
  () => inExpression.value || (settings.showSearchFieldKeys && store.state.common.debugDev)
)
function parseDraft({ source, options } = draftInput.value) {
  return parseExpression(source, props.schema, options)
}
function tokenizeDraft({ source, options }, caret) {
  return tokenize(source, props.schema, { ...options, caret })
}
const parsed = computed(() =>
  tokenizeDraft(draftInput.value, inExpression.value ? caret.value : undefined)
)
const draftIssue = computed(() => parseDraft().error)

const painted = computed(() => {
  if (commandText.value === commandPrefix || currentCommand.value) {
    return [{ start: 0, type: 'operator', text: draft.value }]
  }
  const { highlights } = parsed.value
  if (!explicit.value) return highlightedParts(draft.value, highlights)
  const { first, last } = draftInput.value
  return highlightedParts(draft.value, [
    { start: first, end: first + 1, type: 'operator' },
    ...highlights,
    { start: last, end: last + 1, type: 'operator' }
  ])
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

function clauseAt({ clauses }, pos) {
  return clauses.find((item) => item.end >= pos) || clauses.at(-1)
}

const context = computed(() => {
  const pos = caret.value
  const clause = clauseAt(parsed.value, pos)
  const term = clause.terms.find((item) => item.end >= pos) || clause.terms.at(-1)
  const raw = draftInput.value.source.slice(term.start, Math.min(term.end, pos)).trim()
  const inList = clause.list && pos >= clause.valueStart && pos <= (clause.listEnd ?? clause.end)
  const atEnd = pos === draftInput.value.source.length || pos === clause.closeAt
  return { ...clause, term, raw, pos, inList, atEnd }
})

const requiredJoin = computed(() => joinAtCaret(parsed.value, caret.value))

const fieldCompletion = computed(() => {
  const { start, valueStart } = context.value
  return syntaxSpans.value.find(
    (span) => span.kind === 'field' && span.start === start && span.end === valueStart
  )
})
const acceptedPrefix = computed(() => fieldCompletion.value?.accepted && fieldCompletion.value)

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
const editingJoin = computed(() => {
  const { pos, atEnd } = context.value
  if (!inExpression.value && !atEnd) return
  return parsed.value.joins.find((join) => !join.implicit && join.start < pos && pos <= join.end)
})
const continuations = computed(() => {
  const { inList, raw, atEnd } = context.value
  return !inList && raw && atEnd ? continuationOptions() : []
})

// When the user starts typing an operator, that text isn't a value lookup.
const completingOperator = computed(
  () => !!editingJoin.value || (inExpression.value && continuations.value.length > 0)
)

function candidateSource({ field, mode }) {
  if (!field.catalogue || (mode !== 'exact' && mode !== 'in')) return
  const modes = mode === 'in' ? multiValueModes(field) : matchingModes(field)
  if (modes.some((item) => item.operator === mode)) return field.catalogue
}
// A leading minus already picks the only comparison on exact-only
// exclusions with a value list. Go straight to the choices in that case.
const choosingMode = computed(() => {
  const { field, mode, symbol, term, raw, terms } = context.value
  if (
    context.value.list ||
    field.value === 'search' ||
    symbol === '^' ||
    (inExpression.value && symbol === '=' && !fieldCompletion.value) ||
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
  const { pos, valueStart, field, symbol } = context.value
  if (
    suppressCompletions.value ||
    !focused.value ||
    dismissed.value ||
    composing.value ||
    pos < valueStart ||
    draftIssue.value === 'SearchTooManyValues' ||
    invalidJoin.value ||
    completingOperator.value
  ) {
    return
  }
  if (choosingMode.value && (symbol === ':' || canExclude(field))) return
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
  const keyword = searchValue(field, raw, context.value.term.plain)
  const exact = choiceFor(field, raw, context.value.term.plain)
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
function lookup(field, raw, plain = context.value.term.plain) {
  const keyword = searchValue(field, raw, plain)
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
    completingOperator.value ||
    pos < valueStart ||
    suppressCompletions.value ||
    !focused.value ||
    dismissed.value ||
    composing.value ||
    (!field.tree && (!raw || choiceFor(field, raw, context.value.term.plain)))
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

function fieldMode(field, { list, requestedSymbol }) {
  const modes = availableModes(field)
  if (requestedSymbol) {
    const supported = list ? availableListModes(field, modes) : modes
    return supported.find((mode) => mode.symbol === requestedSymbol)
  }
  // Replacing a field in an expression should keep its comparison when supported.
  const { pos, valueStart, symbol } = context.value
  if (inExpression.value && pos < valueStart) {
    return modes.find((mode) => mode.symbol === symbol) ?? modes[0]
  }
  return modes[0]
}

function fieldCandidate(field, filter, afterOr) {
  const { word, negative, requestedSymbol, list, shortcutLength } = filter
  const label = displayLabel(field)
  const reverse = negative ? props.schema.pairs.get(field.value) : undefined
  // Plain input filters visible labels only. An expression also exposes the API keys.
  const matches = inExpression.value
    ? matchesOption(word, label, field.value, reverse)
    : matchesOption(word, label)
  if (!matches) return
  const mode = negative ? undefined : fieldMode(field, filter)
  if (negative) {
    if (!excludable(field)) return
    if (afterOr && (!context.value.field.allowOr || !props.schema.byKey.get(reverse)?.allowOr)) {
      return
    }
  } else if (!mode) return
  return {
    kind: 'field',
    label,
    value: negative ? reverse : field.value,
    key: field.value,
    spelling: inExpression.value && !field.displayName && word !== label ? field.value : label,
    icon: fieldIcon(field),
    description: field.helpText,
    symbol: mode?.symbol,
    list,
    explicitMode: !!requestedSymbol,
    shortcutLength,
    excluded: negative,
    afterOr
  }
}

function fieldItems(text, { afterOr = false, currentList } = {}) {
  const filter = fieldFilter(text, currentList)
  return selectableFields(afterOr)
    .map((field) => fieldCandidate(field, filter, afterOr))
    .filter(Boolean)
}

const joinIcons = { AND: 'search-and', OR: 'search-or' }

const availableJoins = computed(() => {
  const { field, mode, pos, closeAt } = context.value
  const required = requiredJoin.value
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

function withCaseHint(tip) {
  const { field, mode, term, terms, inherited } = context.value
  // Show the rule only while waiting for the first value of a comparison.
  // Moving the caret or adding another list item must not bring it back.
  if (term.text || terms.length > 1 || inherited) return tip
  const label = caseLabel(field, mode)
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

function matchOption({ operator, symbol }) {
  return {
    operator,
    label: modeLabels.value[operator],
    value: symbol,
    description: modeDescriptions.value[operator],
    icon: matchIcons[operator]
  }
}

function listOptions(field, modes = multiValueModes(field)) {
  return modes.map((mode) => ({ ...matchOption(mode), kind: 'multi-mode', field }))
}

const modeOrder = [':', '^', '=', ...Object.keys(listOperators)]
const isMatchMode = (kind) => kind === 'mode' || kind === 'multi-mode'
function modeOptions(modes) {
  return modes
    .map(matchOption)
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
  if (composing.value || syntaxSpans.value.length) return
  const text = draft.value.trim()
  if (/^[>＞]/u.test(text) && searchGuide.value) return text.normalize('NFKC')
})
const currentCommand = computed(
  () => commandText.value && commands.value.find((item) => item.value === commandText.value)
)

function canAppendJoin(text) {
  // A prefix cut at the caret has no closing tick. Keep the enclosing grammar.
  const read = (source, spans) =>
    inExpression.value ? { source, options: { expression: true } } : draftExpression(source, spans)
  const prefix = read(text, syntaxSpans.value)
  const { error } = parseDraft(prefix)
  if (error !== 'SearchMixedLogic') return !error
  // The menu can offer to complete a mixed draft. Enter alone never groups it.
  const grouped = groupForJoin(text, tokenizeDraft(prefix), text.length, syntaxSpans.value)
  return grouped.text !== text && !parseDraft(read(grouped.text, grouped.spans)).error
}

// Only an explicit expression can treat a typed name followed by a space
// as a field. Leave a plain keyword's menu limited to logical joins.
function expressionListOptions(at, prefix) {
  const { field, term, terms } = context.value
  if (!inExpression.value || (!term.or && (field.value !== 'search' || terms.length !== 1))) {
    return []
  }
  const name = draft.value.slice(term.textStart, at).trimEnd()
  const target = props.schema.names.get(name.toLowerCase())
  if (!target || target.value === 'search') return []
  if (term.or && (!field.allowOr || !target.allowOr)) return []
  const modes = availableListModes(target, availableModes(target))
  return listOptions(target, modes)
    .filter((item) => item.value.startsWith(prefix))
    .map((item) => ({ ...item, name }))
}

function continuationOptions() {
  const { field, term, raw, pos, block, closeAt } = context.value
  const next = /\s(\S*)$/u.exec(draft.value.slice(term.textStart, pos))
  if (!next || (next[1] && choiceFor(field, raw, term.plain))) return []
  const at = term.textStart + next.index
  const prefix = next[1].toUpperCase()
  const modes = expressionListOptions(at, prefix)
  const joins = availableJoins.value.filter((item) => item.value.startsWith(prefix))
  // Validate the current group even while its closing parenthesis is still missing.
  const insideGroup = block && (closeAt == null || closeAt === pos)
  const completed = draftInput.value.source.slice(0, at) + (insideGroup ? ')' : '')
  if (!joins.length || !canAppendJoin(completed)) return modes
  return joins.map((item) => ({ ...item, at })).concat(modes)
}

const suggestions = computed(() => {
  if (!focused.value || composing.value || dismissed.value) return []
  if (error.value) {
    return searchGuide.value ? [{ ...helpCommand.value, icon: tabIcon('docs') }] : []
  }
  if (commandText.value === commandPrefix) return commands.value
  if (currentCommand.value || suppressCompletions.value) return []
  const { start, field, valueStart, raw, pos, end, mode, terms, term, list, inList } = context.value
  const keyword = field.value === 'search'
  if (editingJoin.value) {
    if (!inExpression.value || invalidJoin.value) return []
    const { start, end } = editingJoin.value
    const word = draft.value.slice(start, pos).toUpperCase()
    return availableJoins.value
      .filter((item) => item.value.startsWith(word))
      .map((item) => ({ ...item, at: start - 1, to: end + Number(draft.value[end] === ' ') }))
  }
  if (pos < valueStart) {
    if (!list) return fieldItems(draft.value.slice(start, pos))
    // Changing the field of a list must keep its comparison and all values.
    const { symbol, fieldEnd } = context.value
    return fieldItems(draft.value.slice(start, Math.min(pos, fieldEnd)), { currentList: symbol })
  }
  if (invalidJoin.value) return []
  const startingField = keyword && (terms.length === 1 || (term === terms[0] && !raw))
  if (startingField && (!raw || listShortcut(raw) || !/\s/u.test(draft.value[pos - 1]))) {
    // Prefer a whole label such as “IP 地址” over treating IP as a keyword.
    const matches = fieldItems(raw)
    if (matches.length || !raw) return matches
  }

  if (continuations.value.length) return continuations.value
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
    if (!raw || (candidates.length && !choiceFor(field, raw, context.value.term.plain))) {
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
    if (
      exclusions.length ||
      (!isChoice(field) &&
        (modes.length > 1 ||
          context.value.symbol === ':' ||
          (listModes.length && !field.catalogue)))
    ) {
      const options = modeOptions(modes).map((item) => ({
        ...item,
        kind: 'mode',
        field,
        selected: item.operator === mode
      }))
      return options.concat(exclusions, listModes)
    }
  }
  const results = []
  const choices = field.children || (catalogue.value && field.candidates)
  if (choices?.length) {
    const keyword = searchValue(field, raw, context.value.term.plain)
    const complete = choiceFor(field, raw, context.value.term.plain)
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
      existing
        .filter((entry) => entry !== term)
        .map((entry) => choiceFor(field, entry.text, entry.plain)?.value)
    )
    for (const child of choices) {
      if (used.has(child.value)) continue
      // A comma in a stored value cannot round-trip through the CSV lookup.
      if (/[,，]/u.test(child.value) && !acceptsComma(field, mode)) continue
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

const defaultIndex = computed(() =>
  suggestions.value.findIndex(
    (item) => (item.kind === 'command' && !error.value) || (item.kind === 'mode' && item.selected)
  )
)
const focusedIndex = computed(() => {
  if (active.value >= 0) return active.value
  if (['mode', 'multi-mode', 'join', 'command'].includes(suggestions.value[pointed.value]?.kind)) {
    return pointed.value
  }
  return defaultIndex.value
})

// Hover is visual only. A pointer crossing a suggestion cannot turn a typed
// word into a logical operator when the user presses Enter to search.
const enterItem = computed(
  () => suggestions.value[active.value >= 0 ? active.value : defaultIndex.value]
)
const menuSections = computed(() => {
  const groups = []
  for (const [offset, item] of suggestions.value.entries()) {
    if (groups.at(-1)?.kind !== item.kind) groups.push({ kind: item.kind, offset, rows: [] })
    groups.at(-1).rows.push(item)
  }
  if (groups[1]?.kind === 'multi-mode') {
    if (groups[0].kind === 'mode') groups[0].heading = i18n.t('SearchOperatorSingleValueGroup')
    groups[1].heading = i18n.t('SearchOperatorMultipleValueGroup')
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

function expressionExample(parts) {
  const delimiter = { type: 'operator', text: '`' }
  return guideExample([delimiter, ...parts, delimiter])
}

// Use the same user-list examples everywhere. Only the field reference
// describes the current list's variable names and available comparisons.
function variableTips(sample) {
  const name = { type: 'key', text: 'name' }
  const contains = [name, { type: 'operator', text: ':' }, { type: 'value', text: sample }]
  return [
    { label: i18n.t('VariableName'), value: i18n.t('ListSearchTips.VariableRule') },
    {
      subsection: i18n.t('ListSearchTips.UserExamples'),
      label: i18n.t('ListSearchTips.FindField'),
      ...expressionExample([name]),
      value: i18n.t('ListSearchTips.SelectVariable', { field: i18n.t('Name').trim() })
    },
    {
      label: i18n.t('ListSearchTips.LiteralSearch'),
      ...guideExample([{ type: 'value', text: 'name:' + sample }]),
      value: i18n.t('ListSearchTips.DirectText')
    },
    {
      label: i18n.t('ListSearchTips.Expression'),
      ...expressionExample(contains),
      value: i18n.t('ListSearchTips.ContainsExample', { value: sample }),
      note: i18n.t('ListSearchTips.BacktickCaret')
    },
    {
      label: i18n.t('ListSearchTips.MultipleConditions'),
      ...expressionExample([
        ...contains,
        { type: 'join', text: ' AND ' },
        { type: 'key', text: 'username' },
        { type: 'operator', text: '=' },
        { type: 'value', text: 'admin' }
      ]),
      note: i18n.t('ListSearchTips.OneBacktickPair')
    }
  ]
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
    if (candidateSource({ field, mode: operator })) addValues(field, value)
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
  const advanced = []
  if (hasFields) {
    advanced.push({
      label: i18n.t('ListSearchTips.FindField'),
      value: i18n.t('ListSearchTips.FilterFields')
    })
  }
  if (fuzzy) {
    advanced.push({
      label: i18n.t('ListSearchTips.LiteralSearch'),
      ...guideExample([{ type: 'value', text: 'name:123 AND test' }]),
      value: i18n.t('ListSearchTips.Literal'),
      literalShortcut: i18n.t('ListSearchTips.LiteralShortcut', {
        shortcut: literalSearchShortcut.aria
      })
    })
  }
  advanced.push({
    label: i18n.t('ListSearchTips.Expression'),
    intro: i18n.t('ListSearchTips.ParseRule'),
    ...expressionExample([
      ...(hasFields
        ? [
            { type: 'key', text: i18n.t('Name').trim() },
            { type: 'operator', text: ':' }
          ]
        : []),
      { type: 'value', text: '"A AND B"' }
    ]),
    note: i18n.t('ListSearchTips.CopyRule')
  })
  const sections = [
    { id: 'single', title: i18n.t('ListSearchTips.SingleCondition'), rows: single },
    { id: 'multiple', title: i18n.t('ListSearchTips.MultipleConditions'), rows: multiple },
    { id: 'advanced', title: i18n.t('ListSearchTips.AdvancedActions'), rows: advanced },
    { id: 'variables', title: i18n.t('ListSearchTips.VariableSearch'), rows: variableTips(sample) }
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
  const label = i18n.t('ListSearchTips.MatchType')
  if (rows.length === 1) return { label }
  const { field } = context.value
  const sample = field.children?.[0]?.label || i18n.t('ListSearchTips.Value')
  const details = rows.map((item) => ({
    label: item.label,
    icon: item.icon,
    example:
      fieldPrefix(field.value, item.symbol || item.value, displayLabel(field), item.excluded) +
      quoteValue(String(sample))
  }))
  return detailedTip(label, details)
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
  if (requiredJoin.value) {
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

function canPickValue(field) {
  return field.children?.length || (catalogue.value && !catalogue.value.denied)
}

function choiceMatchTip(field, mode) {
  if (field.exclude) {
    if (mode === 'exact') return { label: i18n.t('ListSearchTips.ExcludeEqualsLookupTitle') }
    return exclusionOptions.value[mode]
  }
  if (field.tree) return { label: i18n.t('NodeFilterSearch') }
  if (mode === 'exact' && canPickValue(field)) {
    return { label: i18n.t('ListSearchTips.PickListValues') }
  }
  return { label: valueHints.value[mode] }
}

function listValueTip() {
  const { field, raw } = context.value
  if (pendingComma.value != null) {
    if (isChoice(field) && !suggestions.value.length) {
      return { label: i18n.t('ListSearchTips.SubmitSearch') }
    }
    return { label: i18n.t('ListSearchTips.ContinueList') }
  }
  if (raw && (!isChoice(field) || choiceFor(field, raw, context.value.term.plain))) {
    return { label: i18n.t('ListSearchTips.MoreListValues') }
  }
  return {
    label: canPickValue(field)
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

// Enter fills a keyboard selection before it can submit the draft. Keep
// both captions in the same space when moving between the input and rows.
function selectionTip(tip, kind) {
  const label = i18n.t('ListSearchTips.EnterToFill')
  const selected = enterItem.value?.kind === kind
  return {
    ...tip,
    label: selected ? label : tip.label,
    alternateLabel: selected ? tip.label : label
  }
}

function sectionTip({ kind, rows }) {
  if (kind === 'multi-mode' && rows[0].name) {
    return { label: i18n.t('SearchOperatorMultipleValueGroup') }
  }
  if (kind === 'multi-mode' || kind === 'choice') {
    return selectionTip(withCaseHint(choiceMenuTip()), 'choice')
  }
  if (kind === 'command') return { label: i18n.t('ListSearchTips.SelectCommand') }
  if (kind === 'mode') return matchMenuTip(rows)
  if (kind === 'join') return joinMenuTip(rows)
  return fieldMenuTip(rows[0])
}

function fieldMenuTip({ explicitMode, excluded, symbol, value }) {
  if (explicitMode || excluded) {
    const mode = excluded
      ? excludeMatch.value.label
      : modeLabels.value[modeFor(props.schema.byKey.get(value), symbol)]
    return {
      label: i18n.t('ListSearchTips.MatchByField', { mode }),
      help: excluded ? i18n.t('ListSearchTips.ExcludeHelp') : undefined
    }
  }
  const { field, raw, atEnd } = context.value
  if (!raw || field.value !== 'search' || draftIssue.value) {
    return selectionTip(searchGuide.value, 'field')
  }
  const canAppend = atEnd && availableJoins.value.length
  const label = canAppend
    ? i18n.t('ListSearchTips.FieldHintWithAppend')
    : i18n.t('ListSearchTips.FilterOrPressEnter')
  return selectionTip({ ...searchGuide.value, label }, 'field')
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
  if (literalPosition.value) return
  if (explicit.value && !inExpression.value) {
    return {
      label: draftIssue.value
        ? i18n.t('ListSearchTips.Expression')
        : i18n.t('ListSearchTips.SubmitExpression')
    }
  }
  if (editingJoin.value && editingJoin.value.end === caret.value) {
    return { label: i18n.t('ListSearchTips.SpaceAfterJoin') }
  }
  if (menuSections.value.length) return menuSections.value[0].tip
  if (!draft.value) return searchGuide.value
  const { field, mode, term, raw, pos, valueStart, atEnd } = context.value
  if (pos < valueStart || invalidJoin.value) return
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
  if (field.tree && !choiceFor(field, raw, context.value.term.plain)) {
    return { label: i18n.t('GlobalSearch.NoResults') }
  }

  // A completed condition has no selectable row. Offer Space only when
  // typing it here would actually open the list of logical operators.
  if (!raw || !atEnd || draftIssue.value) return
  const canAppend = availableJoins.value.length
  return {
    label: canAppend
      ? i18n.t('ListSearchTips.SearchOrAppend')
      : i18n.t('ListSearchTips.SubmitSearch')
  }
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
  syntaxSpans.value = replaceSyntax(syntaxSpans.value, at, at + 1, 0)
}
function updateCaret(show) {
  if (!input.value) return
  if (pendingComma.value != null && input.value.selectionStart !== pendingComma.value + 1) {
    finishPendingComma()
  }
  const pos = input.value.selectionStart
  if (pos !== caret.value || show) {
    beforeCompletion = null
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
function copyDraft(event) {
  const { selectionStart, selectionEnd } = event.target
  if (
    selectionStart ||
    selectionEnd !== draft.value.length ||
    explicit.value ||
    !syntaxSpans.value.length
  ) {
    return
  }
  // An IN suggestion leaves a temporary comma until the caret moves.
  const at = pendingComma.value
  const text = at == null ? draft.value : draft.value.slice(0, at) + draft.value.slice(at + 1)
  const spans = at == null ? syntaxSpans.value : replaceSyntax(syntaxSpans.value, at, at + 1, 0)
  const { conditions } = parseDraft(draftExpression(text, spans))
  copyExpression(event, conditions, props.schema)
}
// Backspace immediately after a menu choice also undoes any generated
// brackets. Once typing resumes, only an empty chosen mode can be unwound.
function onBeforeInput(event) {
  const { selectionStart: start, selectionEnd: end } = event.target
  inputSelection = { start, end }
  if (
    event.inputType !== 'deleteContentBackward' ||
    !event.cancelable ||
    event.isComposing ||
    composing.value ||
    start !== end
  ) {
    return
  }
  if (beforeCompletion && start === caret.value) {
    event.preventDefault()
    const previous = beforeCompletion
    write(previous.text, previous.start, previous.spans)
    pendingComma.value = previous.comma
    input.value.setSelectionRange(previous.start, previous.end)
    return
  }
  const completion = acceptedPrefix.value
  if (completion?.restore == null || completion.end !== start) return
  const { list, listEnd, term } = context.value
  if (term.text || (list && listEnd !== start)) return
  event.preventDefault()
  // The default comparison may already look identical to the restored prefix.
  // Consume the choice once so the next Backspace deletes the separator.
  const { text, field } = completion.restore
  replace(completion.start, list ? start + 1 : start, text)
  if (field) markField(completion.start, text.length)
}
function onInput(event) {
  const editor = input.value
  pendingComma.value = null
  const previousCommand = currentCommand.value
  syntaxSpans.value = trackInput(
    syntaxSpans.value,
    draft.value,
    editor.value,
    editor.selectionStart,
    inputSelection
  )
  inputSelection = null
  draft.value = editor.value
  // Move only when typing the second backtick. Paste, IME composition
  // and deleting a value between two backticks keep the native caret.
  const pos = editor.selectionStart
  if (
    !composing.value &&
    event?.inputType === 'insertText' &&
    !event.isComposing &&
    event.data?.endsWith('`') &&
    editor.value[pos - 2] === '`'
  ) {
    editor.setSelectionRange(pos - 1, pos - 1)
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
function write(text, pos = text.length, spans) {
  pendingComma.value = null
  // A menu choice changes its own range only. Keep all other spelling,
  // punctuation and grouping exactly as entered.
  syntaxSpans.value = spans ?? []
  draft.value = text
  inputSelection = null
  input.value.value = draft.value
  input.value.focus({ preventScroll: true })
  input.value.setSelectionRange(pos, pos)
  error.value = ''
  updateCaret(true)
}

function replace(start, end, value, suffix = '') {
  const spans = replaceSyntax(syntaxSpans.value, start, end, value.length + suffix.length)
  write(
    draft.value.slice(0, start) + value + suffix + draft.value.slice(end),
    start + value.length,
    spans
  )
}

function appendClause(at, pos, join) {
  // Only picking AND/OR writes inferred brackets into the visible draft.
  const prefix = draft.value.slice(0, at + 1) + join + ' '
  const text = prefix + draft.value.slice(pos)
  const spans = replaceSyntax(syntaxSpans.value, at + 1, pos, join.length + 1)
  spans.push({ kind: 'join', start: at + 1, end: at + 1 + join.length })
  const input = draftExpression(text, spans)
  const next = groupForJoin(input.source, tokenizeDraft(input), prefix.length, spans)
  if (input.options.expression) {
    // Group only the expression body, preserving both delimiters and surrounding whitespace.
    const from = input.first + 1
    next.text = text.slice(0, from) + next.text.slice(from) + text.slice(input.last)
  }
  write(next.text, next.pos, next.spans)
}

function markField(start, length, accepted = false, restore) {
  const end = start + length
  syntaxSpans.value = [
    ...syntaxSpans.value.filter((span) => span.start !== start),
    { kind: 'field', start, end, accepted, restore }
  ]
}

function acceptMode(start, prefix, original) {
  markField(start, prefix.length, true, { text: original, field: true })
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
  const spans = replaceSyntax(syntaxSpans.value, end, end, 1)
  write(text, start + prefix.length, replaceSyntax(spans, start, valueStart, prefix.length))
}

function chooseValue(item) {
  const { field, symbol, term, listEnd, openAt, valueStart } = context.value
  field.catalogue?.remember(item)
  const space = term.or && openAt !== term.start - 1 && term.start === term.textStart ? ' ' : ''
  const value =
    space + (context.value.list || inExpression.value ? quoteValue(item.label) : item.label)
  // Picking the last value also completes a manually typed IN(. Leave a
  // temporary comma at the caret, just like a list inserted from the menu.
  if (symbol === 'IN' && term.end === (listEnd ?? draftInput.value.source.length)) {
    const close = draft.value[valueStart - 1] === '（' ? '）' : ')'
    replace(term.textStart, term.end, value + ',', listEnd == null ? close : '')
    pendingComma.value = caret.value - 1
  } else {
    // A middle item already has its own separator. Never replace its neighbours.
    replace(term.textStart, term.textStart + term.text.length, value)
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
  const previous = {
    text: draft.value,
    start: input.value.selectionStart,
    end: input.value.selectionEnd,
    spans: syntaxSpans.value.slice(),
    comma: pendingComma.value
  }
  fillSuggestion(item)
  beforeCompletion = previous
}

function fillSuggestion(item) {
  const { start, valueStart, term, pos, keyStart, fieldEnd } = context.value
  const typedName =
    inExpression.value && keyStart != null ? draft.value.slice(keyStart, fieldEnd) : undefined
  if (item.kind === 'field') {
    const prefix = fieldPrefix(item.value, item.symbol, item.spelling, item.excluded)
    // Complete only the typed prefix. Preserve both the value to the right
    // of the caret and the rest of the surrounding expression.
    const inline = item.afterOr || start === valueStart
    const from = inline ? Math.min(pos, term.textStart) : start
    const to = inline ? pos : valueStart
    const needsGap = inline && from > 0 && !/[\s(（]/u.test(draftInput.value.source[from - 1])
    const text = (needsGap ? ' ' : '') + prefix
    const shortcut = draft.value.slice(from, from + item.shortcutLength)
    const accepted =
      item.explicitMode ||
      (item.excluded && matchingModes(props.schema.byKey.get(item.value)).length === 1)
    if (item.list && !context.value.list) insertList(from, to, text)
    else replace(from, to, text)
    markField(
      from + Number(needsGap),
      prefix.length,
      accepted,
      accepted ? { text: shortcut } : undefined
    )
  } else if (item.kind === 'multi-mode') {
    const from = item.name ? term.textStart : start
    const to = item.name ? pos : valueStart
    const original = draft.value.slice(from, to)
    const prefix = fieldPrefix(
      item.field.value,
      item.value,
      item.name ?? typedName ?? displayLabel(item.field)
    )
    // Switching modes while the caret is before an existing value wraps it
    // in place. The next field and any surrounding group remain untouched.
    insertList(from, to, prefix)
    acceptMode(from, prefix, original)
  } else if (item.kind === 'mode') {
    const original = draft.value.slice(start, valueStart)
    const prefix = fieldPrefix(
      item.field.value,
      item.symbol ?? item.value,
      typedName ?? (item.field.displayName ? item.field.label : undefined),
      item.excluded
    )
    replace(start, valueStart, prefix)
    if (item.chooseComparison) markField(start, prefix.length)
    else acceptMode(start, prefix, original)
  } else if (item.kind === 'choice') {
    chooseValue(item)
  } else {
    appendClause(item.at, item.to ?? pos, item.value)
  }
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
  // Enter on the default comparison confirms the current syntax in place.
  // Only an explicit selection may replace a parameter name or separator.
  if (item?.kind === 'mode' && active.value < 0) {
    beforeCompletion = null
    const { start, valueStart } = context.value
    const prefix = draft.value.slice(start, valueStart)
    return acceptMode(start, prefix, prefix)
  }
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
      if (draft.value.trim()) return submit(true)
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
  beforeCompletion = null
  pendingComma.value = null
  draft.value = error.value = ''
  syntaxSpans.value = []
  inputSelection = null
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
  const { text, spans, caret } = editableExpression(conditions, props.schema)
  write(text, caret, spans)
}

function missingAliases(clauses) {
  const missing = new Map()
  for (const clause of clauses) {
    const source = candidateSource(clause)
    if (!source || source.namesOnly || source.denied) continue
    const { field, terms, symbol } = clause
    for (const { text, input = text, plain } of terms) {
      const choice = choiceFor(field, input, plain)
      if (choice) {
        source.remember(choice)
        continue
      }
      const keyword = searchValue(field, input, plain)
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

function incompleteExpressionHint() {
  const { clauses, joins } = parsed.value
  const incompleteList = clauses.some(
    (clause) => clause.list && (clause.listEnd == null || clause.terms.some((term) => !term.text))
  )
  if (incompleteList) return i18n.t('ListSearchTips.CompleteList')
  const last = joins.at(-1)
  if (last && !last.implicit && last.end === draftInput.value.source.trimEnd().length) {
    return i18n.t('ListSearchTips.MissingCondition', { operator: last.value })
  }
}

async function submit(literal = false) {
  if (composing.value) return
  if (!literal && pendingComma.value != null) finishPendingComma()
  const text = draft.value
  focus()
  if (!literal && currentCommand.value) return choose(currentCommand.value)
  if (!text.trim()) return
  // Validate the whole expression before fetching any unresolved labels.
  // An invalid paste must never generate a request for each list item.
  let result = literal ? parseExpression(JSON.stringify(text), props.schema) : parseDraft()
  clearSuggestionTimer()
  if (result.error === 'SearchInvalidChoice' && result.field.search) {
    const loaded = await lookup(result.field, result.value)
    if (!loaded || draft.value !== text) return
    result = parseDraft()
  }
  if (!literal && !result.error && text === draft.value) {
    const missing = missingAliases(parsed.value.clauses)
    if (missing.size) {
      if (!(await resolveAliases(missing, text))) return
      result = parseDraft()
    }
  }
  if (result.error) {
    const field = result.field
    const hint = result.error === 'SearchInvalidExpression' && incompleteExpressionHint()
    if (hint) {
      error.value = hint
      return
    }
    // A partial node name filters the choices. Only a resolved node can be submitted.
    if (
      !explicit.value &&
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
    if (result.error === 'SearchMixedLogic' && !parsed.value.blocks) {
      error.value = i18n.t('ListSearchTips.MixedLogicLevel')
      return
    }
    const messages = {
      SearchInvalidExpression: i18n.t('SearchInvalidExpression'),
      SearchMixedLogic: result.betweenGroups
        ? i18n.t('SearchMixedLogic')
        : i18n.t('ListSearchTips.GroupRule'),
      SearchNestedGroup: i18n.t('SearchNestedGroup'),
      SearchTooManyAlternatives: i18n.t('SearchTooManyAlternatives'),
      SearchInvalidUUID: i18n.t('SearchInvalidUUID'),
      SearchInvalidIP: i18n.t('SearchInvalidIP'),
      SearchInvalidProtocol: i18n.t('SearchInvalidProtocol'),
      SearchUnknownField: i18n.t('SearchUnknownField'),
      SearchUnsupportedOr: i18n.t('SearchUnsupportedOr'),
      SearchUnsupportedAnd: i18n.t('SearchUnsupportedAnd')
    }
    const fieldLabel = parsed.value.clauses.length > 1 && label
    const invalidTerm = result.invalidTerm && result.invalidTerm.length <= 64 && result.invalidTerm
    error.value = [fieldLabel, invalidTerm, messages[result.error]].filter(Boolean).join(' · ')
    return
  }
  // Keep one copy per submission, independent of the translated chip labels.
  if (!literal && explicit.value) result.conditions[0].expressionText = text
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
      text-align: right;
      color: var(--dropdown-muted-color);
    }
  }
}
</style>
