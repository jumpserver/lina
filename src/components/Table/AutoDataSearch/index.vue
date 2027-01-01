<template>
  <span :class="{ 'is-folded': shouldFold }" class="auto-data-search">
    <el-button
      v-if="shouldFold"
      :aria-label="$t('Search')"
      :aria-expanded="false"
      class="search-btn table-tool-button"
      size="small"
      @click="handleManualSearch"
    >
      <svg-icon icon-class="search" />
    </el-button>
    <TagSearch
      v-bind="tagSearchAttrs()"
      v-show="!shouldFold"
      ref="tagSearch"
      :options="searchOptions"
      :node-field="nodeField"
      :search-config="searchMeta"
      :resource-title="resourceTitle"
      class="auto-data-search__field"
      @blur="handleBlur"
      @commit="handleCommit"
      @edit="$emit('edit', $event)"
      @conditions-change="$emit('conditionsChange', $event)"
      @interaction-change="searchInteracting = $event"
      @tag-search="handleTagSearch"
    />
  </span>
</template>

<script>
import { getActionMeta, getFilterMeta, getSearchMeta } from '@/api/common'
import TagSearch from '@/components/Table/TagSearch/index.vue'
import { keywordField, operators } from '@/components/Table/TagSearch/expression'
import { maxOrTerms } from '@/components/Table/TagSearch/logic'
import i18n from '@/i18n/i18n'
import { searchFieldNames } from '@/utils/vue/searchFieldHint.js'
import * as _ from 'lodash-es'
import { listResourceKey } from '../globalSearch.js'
import { withNameOptions } from './nameOptions'

// Older Core versions enforce the same limit on these CSV filters without
// advertising it. Other fields, including zone__exact, have no such limit.
function filterValueLimit(field) {
  if (field.max_values != null) return field.max_values
  if (['extra_addresses__exact', 'protocols__exact'].includes(field.exact_param)) {
    return maxOrTerms
  }
}

// A custom lookup can still be a simple field. Only explain filters that
// combine several predicates behind one option, using their API names.
const compoundFilters = new Set([
  'is_valid',
  'is_expired',
  'is_login_blocked',
  'is_long_time_no_login',
  'not_accessed_in_three_months',
  'no_valid_permission',
  'accounts',
  'is_effective',
  'is_no_resource',
  'integrationapplications',
  'latest_discovery',
  'latest_secret_change_failed',
  'long_time_no_change_secret',
  'long_time_no_login',
  'long_time_no_verified',
  'assignees__id',
  'processed_by'
])

function filterHelpText(meta, name, field) {
  if (!field.custom || !field.help_text || !compoundFilters.has(name)) return
  // OPTIONS falls back to the form's help text when a filter has no explanation.
  if (field.help_text !== getActionMeta(meta)[name]?.help_text) return field.help_text
}

export default {
  name: 'AutoDataSearch',
  components: {
    TagSearch
  },
  emits: ['fields-change', 'commit', 'edit', 'conditionsChange', 'ready', 'tagSearch'],
  props: {
    nodeField: { type: Object, default: null },
    localData: Boolean,
    url: {
      type: String,
      default: ''
    },
    getTableMetadata: {
      type: Function,
      default: null
    },
    singleChoiceFields: {
      type: Array,
      default: () => []
    },
    excludeFields: {
      type: Array,
      default: () => []
    },
    fieldLabels: {
      type: Object,
      default: () => ({})
    },
    // 建议折叠
    fold: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      internalOptions: [],
      tags: {},
      manualSearch: false,
      controlTags: {},
      submitting: null,
      searchInteracting: false,
      searchMeta: {},
      viewName: '',
      optionsRequestId: 0
    }
  },
  computed: {
    resourceTitle() {
      const key = listResourceKey(this.url, this.viewName)
      if (key && this.$te(key)) return this.$t(key).trim()
      const title = this.$route?.meta?.title
      return title && this.$te(title) ? this.$t(title) : title || ''
    },
    searchOptions() {
      return withNameOptions(this.internalOptions, this.url)
    },
    keywordOption() {
      const keyword = keywordField(this.searchMeta)
      if (keyword.operators.length) keyword.label = searchFieldNames(this.searchMeta.fields)
      return keyword
    },
    hasTags() {
      if (Array.isArray(this.tags)) {
        return this.tags.length > 0
      }
      if (this.tags && typeof this.tags === 'object') {
        return Object.keys(this.tags).length > 0
      }
      return !!this.tags
    },
    shouldFold() {
      return this.fold && !this.hasTags && !this.manualSearch && !this.searchInteracting
    }
  },
  watch: {
    url(url, previous) {
      if (url?.split('?')[0] !== previous?.split('?')[0]) this.genericOptions()
    }
  },
  async mounted() {
    try {
      if (this.url || this.getTableMetadata) {
        await this.genericOptions()
      }
    } finally {
      // TagSearch derives route filters from the async field metadata. Wait
      // until those watchers have emitted the initial query before allowing
      // ListTable to mount its data table and issue the first GET.
      await this.$nextTick()
      this.$emit('ready')
    }
  },
  methods: {
    async focusSearch() {
      this.manualSearch = true
      await this.$nextTick()
      return this.$refs.tagSearch?.focusSearch()
    },
    removeConditions(keys) {
      return this.$refs.tagSearch?.removeConditions(keys)
    },
    async editGroup(conditions, group) {
      await this.focusSearch()
      this.$refs.tagSearch?.editGroup(conditions, group)
    },
    setFilterScope(key, value) {
      this.$refs.tagSearch?.setFilterScope(key, value)
    },
    submitGroup(conditions) {
      const issue = this.$refs.tagSearch?.handleConfirm({ conditions })
      if (issue) this.$message.warning(this.$t(issue))
    },
    clearDraft(show = true) {
      this.$refs.tagSearch?.clearDraft(show)
    },
    clearConditions() {
      return this.$refs.tagSearch?.clearConditions()
    },
    setValues(values) {
      this.$refs.tagSearch?.setValues(values)
    },
    canApplyConditions(conditions) {
      return this.$refs.tagSearch?.canApplyConditions(conditions)
    },
    applyConditions(conditions) {
      return this.$refs.tagSearch?.applyConditions(conditions)
    },
    tagSearchAttrs() {
      const attrs = { ...this.$attrs }
      delete attrs.class
      delete attrs.style
      return attrs
    },
    handleCommit(conditions) {
      this.submitting = conditions
      this.$emit('commit', conditions)
    },
    handleTagSearch(tags, controls = tags) {
      const submitted = this.submitting
      if (!submitted && _.isEqual(tags, this.tags) && _.isEqual(controls, this.controlTags)) {
        return
      }
      this.submitting = null
      this.controlTags = controls
      this.tags = tags || {}
      if (!tags || Object.keys(tags).length === 0) {
        this.manualSearch = false
      }
      this.$emit('tagSearch', tags, controls, submitted)
    },
    handleBlur() {
      this.manualSearch = false
    },
    async handleManualSearch() {
      this.manualSearch = true
      await this.$nextTick()
      this.$refs.tagSearch?.focusSearch()
    },
    async genericOptions() {
      const requestId = ++this.optionsRequestId
      const data = await this.optionUrlMeta()
      const filters = getFilterMeta(data)
      const context = this.url?.includes('/xpack/cloud/')
        ? 'cloud'
        : filters.user_comment && filters.user_name
          ? 'permittedAssets'
          : filters.backend && filters.user_agent
            ? 'login'
            : undefined
      const options = []
      for (const [name, field] of Object.entries(filters)) {
        if (this.excludeFields.includes(name)) {
          continue
        }
        const option = {
          context,
          listUrl: this.url?.split('?')[0],
          custom: field.custom === true,
          exactParam: field.exact_param,
          ipProtocol: field.ip_protocol,
          positivePortProtocols: field.positive_port_protocols,
          conjoined: field.conjoined === true,
          exclude: field.exclude,
          allowOr: this.localData || field.allow_or === true,
          displayOptions: field.display_options,
          suggestions: field.suggestions,
          scope: field.scope,
          helpText: filterHelpText(data, name, field),
          label: this.fieldLabels[name] || field.label,
          multiple: field.multiple !== false && !this.singleChoiceFields.includes(name),
          maxValues: this.localData ? undefined : filterValueLimit(field),
          operators: field.operators,
          caseSensitive: this.localData ? undefined : field.case_sensitive,
          type: field.type,
          value: name
        }
        if (['choice', 'labeled_choice'].indexOf(field.type) > -1 && field.choices) {
          option.isBooleanChoice =
            field.choices.length > 0 &&
            field.choices.every((item) => typeof item.value === 'boolean')
          option.children = field.choices.map((item) => {
            if (typeof item.value === 'boolean') {
              if (item.value) {
                return { label: item.label, value: 'true' }
              } else {
                return { label: item.label, value: 'false' }
              }
            }
            return { label: item.label, value: item.value }
          })
        }
        if (field.type === 'boolean') {
          option.children = [
            { label: i18n.t('Yes'), value: 'true' },
            { label: i18n.t('No'), value: 'false' }
          ]
        }
        if (option.value === 'id') {
          option.label = 'ID'
          option.operators = operators(option)
        }
        options.push(option)
      }
      if (requestId !== this.optionsRequestId) {
        return
      }
      const search = getSearchMeta(data)
      this.viewName = data?.name || ''
      this.searchMeta = this.localData ? { ...search, allow_or: true } : search
      this.internalOptions = options
      this.$emit?.('fields-change', options, this.keywordOption)
    },
    optionUrlMeta() {
      if (this.getTableMetadata) {
        return this.getTableMetadata()
      }
      const url = this.url.indexOf('?') === -1 ? `${this.url}?display=1` : `${this.url}&display=1`
      return this.$store.dispatch('common/getUrlMeta', { url })
    }
  }
}
</script>

<style lang="scss" scoped>
.auto-data-search {
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;

  &.is-folded {
    width: auto;
  }
}

.auto-data-search__field {
  width: 100%;
  min-width: 0;
  min-height: 28px;
}
</style>
