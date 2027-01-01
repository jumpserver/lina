<template>
  <SearchExpression
    ref="editor"
    :schema="editorSchema"
    :conditions="conditionItems"
    :apply-draft="handleConfirm"
    :search-config="searchConfig"
    :resource-title="resourceTitle"
    :field-menu-class="fieldMenuClass"
    :align-field-menu-right="alignFieldMenuRight"
    @blur="$emit('blur')"
    @edit="$emit('edit', $event)"
    @interaction-change="$emit('interaction-change', $event)"
  />
</template>

<script>
import { isEqual } from 'lodash-es'
import SearchExpression from './SearchExpression.vue'
import { compileAlternatives, groupSubmissions } from './logic'
import { conflictsWith } from './conflicts'
import {
  acceptsComma,
  fieldKey,
  lookupOperator,
  operators,
  scalarWithComma,
  valueLimit
} from './fields'
import {
  displayOption,
  formatExplicitExpression,
  isSearchExpression,
  keywordBatches,
  matchChoiceNames,
  quotedKeyword,
  searchFields,
  validSearchConditions,
  validSearchValue
} from './expression'

// The parser also compresses same-field OR into a single multi-value lookup.
// Treat it as one complete expression just like a multi-field group.
function compoundGroups(tags) {
  const seen = new Set()
  const compound = new Set()
  for (const tag of tags) {
    if (!tag.groupId) continue
    // The protocol header can edit the complete CSV lookup. A second clause
    // still makes the whole group independent of the header.
    const protocolList = tag.key === 'protocols' && tag.operator === 'icontains_any'
    if (
      seen.has(tag.groupId) ||
      (!protocolList && !tag.literal && String(tag.value).includes(',') && !scalarWithComma(tag))
    ) {
      compound.add(tag.groupId)
    }
    seen.add(tag.groupId)
  }
  return compound
}

function sameSubmission(batch, incoming) {
  return (
    batch.length === incoming.length &&
    batch.every((tag, index) => {
      const next = incoming[index]
      return (
        tag.key === next.key &&
        tag.operator === next.operator &&
        tag.value === next.value &&
        tag.displayName === next.displayName &&
        tag.scopeValue === next.scopeValue &&
        tag.orGroup === next.orGroup &&
        isEqual(tag.logic, next.logic) &&
        (tag.literal === next.literal || !/[\s,，|"]/.test(tag.value))
      )
    })
  )
}

function standaloneKeyword(tag, compound) {
  return tag.key === 'search' && !compound.has(tag.groupId)
}

export default {
  name: 'TagSearch',
  components: { SearchExpression },
  inject: {
    columnOrTermCount: { default: null },
    filterConflictRules: { default: null }
  },
  emits: ['blur', 'conditions-change', 'interaction-change', 'tag-search', 'commit', 'edit'],
  props: {
    nodeField: { type: Object, default: null },
    resourceTitle: { type: String, default: '' },
    config: {
      type: Object,
      default: () => ({})
    },
    options: {
      type: Array,
      default: () => []
    },
    getUrlQuery: {
      type: Boolean,
      default: () => false
    },
    default: {
      type: Object,
      default: null
    },
    searchConfig: {
      type: Object,
      default: () => ({})
    },
    fieldMenuClass: {
      type: String,
      default: ''
    },
    alignFieldMenuRight: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      filterTags: this.default || {},
      groupSequence: 0,
      routeReady: false
    }
  },
  computed: {
    defaultFilterKey() {
      return 'search'
    },
    editorSchema() {
      const options =
        this.nodeField && !this.options.some((field) => field.value === this.nodeField.value)
          ? [...this.options, this.nodeField]
          : this.options
      return searchFields(options, this.searchConfig)
    },
    conditionItems() {
      const compound = compoundGroups(Object.values(this.filterTags))
      return Object.entries(this.filterTags).map(([conditionKey, condition]) => ({
        ...condition,
        compound: compound.has(condition.groupId),
        conditionKey,
        key: condition.key || conditionKey
      }))
    },
    filterMaps() {
      const tags = Object.entries(this.filterTags).map(([key, tag]) =>
        tag.key ? tag : { ...tag, key }
      )
      return this.buildQuery(tags)
    }
  },
  watch: {
    options() {
      if (!this.routeReady) {
        this.routeReady = true
        if (this.getUrlQuery) this.readRoute(this.$route.query)
      } else if (Object.keys(this.filterTags).length) {
        this.applyConditions(Object.values(this.filterTags))
      }
    },
    filterTags: {
      handler() {
        const tags = this.conditionItems
        const standalone = tags.filter((tag) => !tag.compound)
        const controls =
          standalone.length === tags.length ? this.filterMaps : this.buildQuery(standalone)
        this.$emit('conditions-change', tags)
        this.$emit('tag-search', this.filterMaps, controls)
      },
      immediate: true,
      flush: 'sync'
    },
    $route(to, from) {
      if (!this.getUrlQuery || !this.routeReady || to.path !== from.path) return
      this.readRoute(to.query, from.query)
    }
  },
  methods: {
    buildQuery(tags) {
      const data = {}
      // Repeated scalar parameters preserve literal commas that ALL would split.
      const scalarKeys = new Set(
        tags
          .filter((tag) => tag.operator === 'icontains' && /[,，]/u.test(tag.value))
          .map((tag) => tag.key)
      )
      const { groups = [], members } = tags.some((tag) => tag.logic || tag.orGroup)
        ? compileAlternatives(tags)
        : {}
      const keyword = 'search'
      // Keywords have the same phrase and alternative syntax inside and outside filter_or.
      const searchBatch = ({ value, literal }) =>
        literal
          ? /[\s,，|"]/.test(value)
            ? JSON.stringify(value)
            : value
          : this.normalizeConditionValues(value).join('|')
      const orGroups = groups.map((group) =>
        group.map((item) => {
          if (item.key === keyword) return { search: searchBatch(item) }
          const key = this.getQueryKeyForOperator(item.key, item.operator, item.displayName)
          return { [key]: item.value }
        })
      )
      const appendValue = (queryKey, value) => {
        const currentValue = data[queryKey]
        if (currentValue === undefined) {
          data[queryKey] = value
        } else {
          data[queryKey] = Array.isArray(currentValue)
            ? [...currentValue, value]
            : [currentValue, value]
        }
      }
      const appendMergedValues = (queryKey, value) => {
        data[queryKey] =
          data[queryKey] === undefined
            ? this.mergeConditionValues(value)
            : this.mergeConditionValues(data[queryKey], value)
      }
      const appendContainsValue = (queryKey, value, forceAll = false) => {
        const baseKey = queryKey.replace(/__(?:icontains|icontains_all)$/, '')
        const containsKey = `${baseKey}__icontains`
        const containsAllKey = `${baseKey}__icontains_all`
        const hasPreviousValue =
          data[containsKey] !== undefined || data[containsAllKey] !== undefined

        if (!forceAll && !hasPreviousValue) {
          data[containsKey] = value
          return
        }
        if (data[containsKey] !== undefined) {
          appendMergedValues(containsAllKey, data[containsKey])
          delete data[containsKey]
        }
        appendMergedValues(containsAllKey, value)
      }
      for (const condition of tags) {
        if (condition.node || members?.has(condition)) continue
        let key = condition.key
        const field = this.getOptionByKey(key)
        if (field?.scope && condition.scopeValue != null) {
          data[field.scope.key] = condition.scopeValue
        }
        const value = this.isBooleanOption(field)
          ? String(condition.value).toLowerCase()
          : condition.value
        if (key === '') {
          key = keyword
        }
        if (this.isSearchKey(key)) {
          const operator = condition.operator || this.getDefaultOperator(key, value)
          if (operator === 'icontains_all') {
            appendValue('search__icontains_all', value)
          } else {
            const batch = searchBatch(condition)
            if (batch) data[keyword] = data[keyword] ? `${data[keyword]},${batch}` : batch
          }
        } else {
          const operator = condition.operator || this.getDefaultOperator(key, value)
          const queryKey = this.getQueryKeyForOperator(key, operator, condition.displayName)
          if (field?.conjoined) {
            appendMergedValues(queryKey, value)
          } else if (
            !field?.custom &&
            !scalarKeys.has(key) &&
            ['icontains', 'icontains_all'].includes(operator) &&
            this.getSupportedOperators(key).includes('icontains_all')
          ) {
            appendContainsValue(queryKey, value, operator === 'icontains_all')
          } else {
            appendValue(queryKey, value)
          }
        }
      }
      if (orGroups.length) data.filter_or = JSON.stringify(orGroups)
      return data
    },
    focusSearch() {
      this.$refs.editor.focus()
    },
    editGroup(conditions, group) {
      this.$refs.editor.edit(conditions, group)
    },
    readRoute(query = {}, previous = {}) {
      // Tree navigation and tab changes must not erase the other drafts or chips.
      const changed = new Set(
        [...Object.keys(query), ...Object.keys(previous)]
          .filter((key) => !isEqual(query[key], previous[key]))
          .map((key) => this.getTagKeyFromQueryKey(key))
          .filter((key) => key === 'search' || this.getOptionByKey(key) || this.getScopeByKey(key))
      )
      if (!changed.size) return
      // A modifier can apply to several fields. Reset all of them together
      // if a link loses the modifier, without mutating live tags mid-update.
      const reset = new Set()
      for (const name of changed) {
        const scope = this.getScopeByKey(name)
        if (scope && !Object.hasOwn(query, name)) reset.add(scope.key)
      }
      const tags = Object.values(this.filterTags)
      const compound = compoundGroups(tags)
      const kept = tags
        .filter((tag) => compound.has(tag.groupId) || !changed.has(tag.key))
        .map((tag) =>
          reset.has(this.conditionScope(tag)?.key) ? { ...tag, scopeValue: undefined } : tag
        )
      const restored = []
      for (const [name, raw] of Object.entries(query)) {
        const key = this.getTagKeyFromQueryKey(name)
        if (!changed.has(key) && !this.getScopeByKey(key)) continue
        for (const value of Array.isArray(raw) ? raw : [raw]) {
          if (value == null || value === '') continue
          if (name === 'search') {
            for (const batch of keywordBatches(value)) {
              const literal = quotedKeyword(batch)
              restored.push({
                key,
                operator: 'icontains_any',
                value: literal ?? batch.replace(/\|/g, ','),
                ...(literal != null && { literal: true })
              })
            }
          } else if (this.getOptionByKey(key)?.conjoined) {
            const groupId = this.newGroupId()
            for (const item of this.normalizeConditionValues(value)) {
              restored.push({ key, operator: 'exact', value: item, groupId })
            }
          } else {
            restored.push({ key, operator: this.getOperatorFromQueryKey(name), value })
          }
        }
      }
      this.applyConditions([...kept, ...restored])
    },
    removeRouteKeys(keys) {
      if (!this.getUrlQuery || !keys.length) return
      // Calling router.replace here re-keys CachedRouterView, dropping the
      // replacement condition. Like tree clicks, update just the browser URL.
      const current = this.$router.resolve(window.location.hash.slice(1))
      if (current.path !== this.$route.path) return
      const query = { ...current.query }
      for (const name of Object.keys(query)) {
        if (keys.includes(this.getTagKeyFromQueryKey(name))) delete query[name]
      }
      if (!isEqual(query, current.query)) {
        const { href } = this.$router.resolve({ path: current.path, query, hash: current.hash })
        window.history.replaceState(window.history.state, '', href)
      }
    },
    normalizeConditionValues(value) {
      const values = Array.isArray(value) ? value : [value]
      return values
        .flatMap((item) => {
          if (typeof item !== 'string') {
            return item == null ? [] : [String(item)]
          }
          return item.split(/[,，\r\n]+/)
        })
        .map((item) => item.trim())
        .filter(Boolean)
    },
    mergeConditionValues(...values) {
      const seen = new Set()
      return values
        .flatMap((value) => this.normalizeConditionValues(value))
        .filter((value) => {
          if (seen.has(value)) {
            return false
          }
          seen.add(value)
          return true
        })
        .join(',')
    },
    hasMultipleConditionValues(value) {
      return this.normalizeConditionValues(value).length > 1
    },
    getOptionByKey(key) {
      return (
        this.editorSchema?.byKey.get(key) ||
        this.options.find((field) => field.value === key) ||
        (this.nodeField?.value === key ? this.nodeField : undefined)
      )
    },
    conditionScope(tag) {
      const scope = this.getOptionByKey(tag.key)?.scope
      if (scope && (scope.when == null || String(tag.value).toLowerCase() === scope.when)) {
        return scope
      }
    },
    getScopeByKey(key) {
      return this.options.find(
        ({ scope }) => scope && (scope.key === key || scope.aliases.includes(key))
      )?.scope
    },
    setFilterScope(key, value) {
      const scope = this.getScopeByKey(key)
      if (!scope?.choices.some((option) => option.value === value)) return
      this.removeRouteKeys([scope.key, ...scope.aliases])
      // Related filters share one wire parameter, even across submissions.
      this.applyConditions([...Object.values(this.filterTags), { key, value }])
    },
    getConditionStorageKey(key, operator) {
      return `${key}::${operator}`
    },
    getUniqueConditionStorageKey(key, operator, conditions = this.filterTags) {
      const baseKey = this.getConditionStorageKey(key, operator)
      if (!conditions[baseKey]) {
        return baseKey
      }
      let index = 2
      while (conditions[`${baseKey}::${index}`]) {
        index += 1
      }
      return `${baseKey}::${index}`
    },
    isSearchKey(key = this.filterKey) {
      return (
        !key ||
        key === this.defaultFilterKey ||
        (key.startsWith('search_') && !this.getOptionByKey(key))
      )
    },
    isFixedChoiceOption(option) {
      return (
        option?.type === 'boolean' ||
        option?.type === 'choice' ||
        option?.type === 'labeled_choice' ||
        (option?.children && option.children.length > 0)
      )
    },
    isBooleanOption(option) {
      return option?.type === 'boolean' || option?.isBooleanChoice === true
    },
    hasExplicitLookup(key) {
      return key.includes('__') && !!lookupOperator(key)
    },
    getQueryKeyForOperator(key, operator, displayName) {
      const field = this.getOptionByKey(key)
      if (field?.exactParam && displayName !== 'id' && ['exact', 'in'].includes(operator)) {
        return field.exactParam
      }
      if (field?.custom || (field && this.hasExplicitLookup(key))) return key
      const baseKey = this.getTagKeyFromQueryKey(key)
      return operator === 'exact' ? baseKey : baseKey + '__' + operator
    },
    getTagKeyFromQueryKey(key) {
      // Some APIs expose a lookup as a field in its own right.
      if (!key.includes('__') || this.getOptionByKey(key)) return key
      return fieldKey(key)
    },
    getOperatorFromQueryKey(key) {
      return lookupOperator(key) || 'exact'
    },
    getDefaultOperator(key, value) {
      if (this.isSearchKey(key)) {
        return 'icontains_any'
      }
      if (this.hasExplicitLookup(key)) {
        return this.getOperatorFromQueryKey(key)
      }
      if (this.isFixedChoiceOption(this.getOptionByKey(key))) {
        const supported = this.getSupportedOperators(key)
        return this.hasMultipleConditionValues(value) || !supported.includes('exact')
          ? 'in'
          : 'exact'
      }
      const preferredOperator = this.hasMultipleConditionValues(value)
        ? 'icontains_any'
        : 'icontains'
      const supportedOperators = this.getSupportedOperators(key)
      return supportedOperators.includes(preferredOperator)
        ? preferredOperator
        : supportedOperators[0] || preferredOperator
    },
    getSupportedOperators(key) {
      if (this.isSearchKey(key)) {
        return Array.isArray(this.searchConfig?.operators)
          ? this.searchConfig?.operators
          : ['icontains_any']
      }
      const field = this.editorSchema?.byKey.get(key)
      if (field) return operators(field)
      return this.getOptionByKey(key)?.operators || ['exact']
    },
    normalizeTag(condition, groupId) {
      if (typeof condition?.key !== 'string') return
      const keyword = this.isSearchKey(condition.key)
      const key = keyword ? 'search' : condition.key
      const field = this.getOptionByKey(key)
      if (!keyword && !field) return
      if (condition.orGroup && !field?.allowOr) return
      const literal = keyword && condition.literal === true
      if (literal && (typeof condition.value !== 'string' || !condition.value.trim())) return
      const editorField = this.editorSchema?.names.get(key.toLowerCase())
      const hasComma = editorField && scalarWithComma(condition)
      const values =
        literal || hasComma
          ? [condition.value]
          : this.normalizeConditionValues(
              field?.tree && condition.node ? condition.node.id : condition.value
            )
      if (!values.length) return
      const display = editorField?.displayOptions && displayOption(editorField, condition)
      const value = values.join(',')
      const supported = display?.operators || this.getSupportedOperators(key)
      const fallback = display?.operators?.[0] || this.getDefaultOperator(key, value)
      const operator = supported.includes(condition.operator) ? condition.operator : fallback
      if (!supported.includes(operator)) return
      if (hasComma && !acceptsComma(display || editorField, operator)) return
      if (
        editorField &&
        !values.every((item) => validSearchValue(display || editorField, item, operator))
      ) {
        return
      }
      if (values.length > 1) {
        if (values.length > valueLimit(field)) return
        if (!['in', 'icontains_all', 'icontains_any'].includes(operator)) return
      }
      const choice = this.isFixedChoiceOption(field)
      const node = field?.tree && field.children.find((child) => child.value === value)
      if (condition.node && condition.node.id !== node?.id) return
      const choiceField = display
        ? this.editorSchema.fields.find(
            (item) => item.value === key && item.displayName === display.name
          )
        : editorField
      const choices =
        choiceField && matchChoiceNames(choiceField, operator, condition.multiMatch)?.labels
      const labels = values.map((item) =>
        choices?.get(this.isBooleanOption(field) ? item.toLowerCase() : item)
      )
      if (field?.children?.length && labels.some((item) => item == null)) return
      return {
        groupId,
        key,
        operator,
        value,
        choice,
        ...(field?.scope && condition.scopeValue != null && { scopeValue: condition.scopeValue }),
        ...(literal && { literal: true }),
        ...(condition.expressionText &&
          isSearchExpression(condition.expressionText) && {
            expressionText: condition.expressionText
          }),
        ...(condition.multiMatch && { multiMatch: true }),
        ...(condition.repeatField && { repeatField: true }),
        ...(condition.orGroup && { orGroup: condition.orGroup }),
        ...(condition.logic && { logic: condition.logic }),
        ...(field?.exclude && this.editorSchema?.pairs.has(key) && { excluded: true }),
        ...(node && { node: { id: node.id, key: node.key, name: node.label } }),
        ...(display && { displayName: display.name }),
        label: display?.label || this.editorSchema?.labels.get(key) || field?.label || '',
        valueLabel: choice || (choiceField?.catalogue && labels.every(Boolean)) ? labels : []
      }
    },
    canApplyConditions(conditions) {
      const fields = new Map(this.options.map((field) => [field.value, field]))
      fields.set('search', this.editorSchema.keyword)
      const terms = []
      for (const condition of conditions) {
        // Older presets kept a scope (e.g. all) as a separate field.
        const scope = this.getScopeByKey(condition.key)
        if (scope) {
          if (!scope.choices.some((item) => item.value === String(condition.value).toLowerCase())) {
            return false
          }
          continue
        }
        // Tree selection is verified by the tree, which may still need to
        // load the node's path before it is available in the editor.
        if (!condition.node && !this.normalizeTag(condition, condition.groupId)) return false
        terms.push(condition)
      }
      return validSearchConditions(terms, fields)
    },
    applyConditions(conditions) {
      const result = {}
      const reserved = new Set(conditions?.map((tag) => tag?.groupId))
      // Migrate saved searches and old URLs that had standalone scope keys.
      const modifiers = new Map()
      const active = new Map()
      for (const condition of conditions || []) {
        if (this.getScopeByKey(condition?.key)) {
          modifiers.set(condition.key, condition.value)
          continue
        }
        let group = condition?.groupId
        if (!group) {
          do {
            group = this.newGroupId()
          } while (reserved.has(group))
        }
        const tag = this.normalizeTag(condition, group)
        if (!tag) continue
        const scope = this.conditionScope(tag)
        if (scope && tag.scopeValue != null) active.set(scope.key, tag.scopeValue)
        result[this.getUniqueConditionStorageKey(tag.key, tag.operator, result)] = tag
      }
      // Old presets, URLs and edits may contain the same independent keyword.
      // A keyword inside a compound expression belongs to that expression.
      const normalized = Object.values(result)
      const compound = compoundGroups(normalized)
      const keywords = new Set()
      for (const [key, tag] of Object.entries(result)) {
        if (standaloneKeyword(tag, compound)) {
          if (keywords.has(tag.value)) delete result[key]
          keywords.add(tag.value)
          continue
        }
        const scope = this.conditionScope(tag)
        if (!scope) {
          delete tag.scopeValue
          continue
        }
        const source = [...scope.aliases, scope.key].find((key) => modifiers.has(key))
        const value = source ? modifiers.get(source) : active.get(scope.key)
        const selected = scope.choices.find(
          (option) => option.value === String(value).toLowerCase()
        )
        if (selected) tag.scopeValue = selected.value
        else if (scope.when != null) tag.scopeValue = scope.initial
        else delete tag.scopeValue
      }
      this.filterTags = result
      return normalized.length + modifiers.size
    },
    newGroupId() {
      this.groupSequence = (this.groupSequence || 0) + 1
      return 'search-' + this.groupSequence
    },
    // Only a standalone filter can be superseded by a later submission.
    // Editing a chip replaces the whole target group, never part of a sibling.
    handleConfirm({ conditions, group } = {}) {
      const submitted = conditions || [
        {
          key: this.filterKey,
          operator: this.filterOperator,
          value: this.filterValue
        }
      ]
      const previous = Object.values(this.filterTags)
      if (!group) {
        do {
          group = this.newGroupId()
        } while (previous.some((tag) => tag.groupId === group))
      }
      const incoming = submitted.map((tag) => this.normalizeTag(tag, group)).filter(Boolean)
      if (!incoming.length || incoming.length !== submitted.length) {
        return 'SearchInvalidChoice'
      }
      for (const tag of incoming) {
        const scope = this.conditionScope(tag)
        if (!scope || tag.scopeValue != null) continue
        const current = previous.find((item) => this.conditionScope(item)?.key === scope.key)
        if (current?.scopeValue != null) tag.scopeValue = current.scopeValue
      }
      const first = incoming[0]
      const duplicate = previous.find(
        (tag) =>
          tag.groupId !== group &&
          tag.key === first.key &&
          tag.value === first.value &&
          sameSubmission(
            previous.filter((item) => item.groupId === tag.groupId),
            incoming
          )
      )
      const editing = previous.some((tag) => tag.groupId === group)
      if (duplicate && !editing) {
        // A pasted expression can produce the same query as a menu choice.
        // Keep one chip and preserve the last spelling when it is reopened.
        if (duplicate.expressionText === first.expressionText) return
        group = duplicate.groupId
        for (const tag of incoming) tag.groupId = group
      }
      const conflicts =
        this.editorSchema &&
        conflictsWith(incoming, this.editorSchema.byKey, this.filterConflictRules?.())
      const compound = compoundGroups(previous)
      const removed = []
      const updated = []
      let inserted = !!duplicate && editing
      for (const tag of previous) {
        if (tag.groupId === group) {
          if (!inserted) updated.push(...incoming)
          inserted = true
        } else if (compound.has(tag.groupId) || !conflicts?.(tag)) {
          updated.push(tag)
          continue
        }
        removed.push(tag.key)
      }
      if (!inserted) updated.push(...incoming)
      if (updated.some((tag) => tag.logic || tag.orGroup)) {
        const { error } = compileAlternatives(updated, this.columnOrTermCount?.(conflicts))
        if (error) return error
      }
      this.removeRouteKeys(removed)
      this.$emit?.('commit', incoming)
      this.applyConditions(updated)
    },
    setValues(values) {
      const tags = Object.values(this.filterTags)
      const compound = compoundGroups(tags)
      const kept = tags.filter(
        (tag) => compound.has(tag.groupId) || !Object.hasOwn(values, tag.key)
      )
      const incoming = Object.entries(values).map(([key, value]) => ({
        key,
        value,
        operator: 'exact'
      }))
      this.applyConditions([...kept, ...incoming])
    },
    // Changing the tree can remove just the node from a submitted expression.
    // Rebuild its editable/copyable text without bringing the old node back.
    refreshPartialExpressions(next) {
      for (const group of groupSubmissions(this.conditionItems).values()) {
        if (!group[0].expressionText) continue
        const kept = group.filter((tag) => next[tag.conditionKey])
        if (!kept.length || kept.length === group.length) continue
        const id = kept[0].conditionKey
        next[id] = {
          ...next[id],
          expressionText: formatExplicitExpression(kept, this.editorSchema)
        }
      }
    },
    removeConditions(conditionKeys) {
      const next = { ...this.filterTags }
      const removed = []
      for (const id of conditionKeys) {
        if (!next[id]) continue
        removed.push(next[id].key)
        delete next[id]
      }
      if (!removed.length) return false
      if (conditionKeys.some((id) => this.filterTags[id]?.node)) {
        this.refreshPartialExpressions(next)
      }
      this.filterTags = next
      for (const key of [...removed]) {
        const scope = this.getOptionByKey(key)?.scope
        if (
          scope &&
          !Object.values(next).some((tag) => this.getOptionByKey(tag.key)?.scope?.key === scope.key)
        ) {
          removed.push(scope.key, ...scope.aliases)
        }
      }
      this.removeRouteKeys(removed)
      return true
    },
    handleTagClose(key) {
      return this.removeConditions([key])
    },
    clearDraft(show = true) {
      this.$refs.editor.reset(show)
    },
    clearConditions() {
      this.$refs.editor.reset()
      this.removeConditions(Object.keys(this.filterTags))
    }
  }
}
</script>
