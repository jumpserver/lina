<template>
  <span ref="root" class="global-search">
    <!-- 搜索触发按钮 -->
    <button
      ref="trigger"
      type="button"
      class="search-trigger"
      :class="{ 'focus-restored': focusRestored }"
      aria-haspopup="dialog"
      :aria-label="triggerLabel"
      :aria-keyshortcuts="shortcuts"
      :aria-expanded="isOpen"
      @blur="focusRestored = false"
      @click="openPanel()"
    >
      <svg-icon icon-class="search" aria-hidden="true" />
      <span class="search-trigger-label">{{ $t('Search') }}</span>
      <span class="search-shortcut" aria-hidden="true">
        <kbd>{{ isApplePlatform ? '⌘' : 'Ctrl' }}</kbd>
        <kbd>K</kbd>
      </span>
    </button>

    <!-- 搜索模态框 -->
    <el-dialog
      v-model="isOpen"
      :close-on-click-modal="true"
      :close-on-press-escape="true"
      :append-to-body="true"
      :show-close="false"
      :title="searchLabel"
      class="search-modal"
      :class="{ 'is-ipad': isIPad }"
      :style="viewportStyle"
      header-class="search-modal-header"
      modal-class="search-modal-overlay"
      body-class="search-modal-body"
      :width="isIPad ? '652px' : '672px'"
      @open="focusPanelInput"
      @focus.self="focusPanelInput"
      @keydown.esc.capture.stop="onEscape"
      @keydown.backspace.capture="onClearShortcut"
      @keydown.tab.exact.capture="acceptCompletion"
      @close="closePanel"
      @closed="afterClose"
    >
      <div class="search-control">
        <label class="search-leading-icon" :for="resultListId + '-input'">
          <svg-icon icon-class="search" aria-hidden="true" />
        </label>
        <div class="search-entry">
          <div
            v-if="inputParts.length && !composing"
            class="search-paint"
            aria-hidden="true"
            :style="{ transform: 'translateX(-' + inputScroll + 'px)' }"
          >
            <span v-for="(part, index) in inputParts" :key="index" :class="part.type">{{
              part.text
            }}</span>
          </div>
          <input
            ref="panelSearchInput"
            :id="resultListId + '-input'"
            type="search"
            v-model="search"
            class="search-panel-input"
            :class="{ painted: inputParts.length && !composing }"
            :aria-invalid="!!fieldSearch?.error"
            @scroll="inputScroll = $event.target.scrollLeft"
            role="combobox"
            autocomplete="off"
            spellcheck="false"
            enterkeyhint="search"
            :placeholder="searchHint"
            :aria-label="searchLabel"
            :aria-description="keywordHint || undefined"
            :aria-describedby="
              resultListId + '-shortcuts' + (search.trim() ? '' : ' ' + resultListId + '-hint')
            "
            :aria-autocomplete="completion ? 'both' : 'list'"
            :aria-keyshortcuts="
              'ArrowDown ArrowUp Enter Escape ' +
              (completion ? 'ArrowRight Tab ' : canCompleteType ? 'Tab ' : '') +
              clearShortcut.aria
            "
            :aria-expanded="resultOptions.length > 0"
            :aria-controls="resultListId"
            :aria-activedescendant="selectedResult?.id"
            @input="onInput"
            @focus="updateCaret"
            @blur="caretAtEnd = false"
            @select="updateCaret"
            @selectionchange="updateCaret"
            @click="updateCaret"
            @keyup="updateCaret"
            @compositionstart="onCompositionStart"
            @compositionend="composing = false"
            @keydown.right.exact="acceptCompletion"
            @keydown.down.exact="moveSelection($event, 1)"
            @keydown.up.exact="moveSelection($event, -1)"
            @keydown.enter="onEnter"
          />
          <span
            v-if="completion || (caretAtEnd && keywordHint)"
            class="search-completion"
            aria-hidden="true"
            :data-input="search"
            :style="{ transform: 'translateX(-' + inputScroll + 'px)' }"
            >{{ completion || keywordHint }}</span
          >
        </div>
        <div class="search-actions">
          <button
            v-if="search"
            v-button-tooltip="isOpen && { content: $t('Clear'), shortcut: clearShortcut.label }"
            type="button"
            class="clear-shortcut"
            :aria-label="$t('Clear')"
            :aria-keyshortcuts="clearShortcut.aria"
            @mousedown.prevent
            @click="clearSearch"
          >
            <el-icon aria-hidden="true"><CircleCloseFilled /></el-icon>
          </button>
          <button
            v-button-tooltip="isOpen && $t('Close')"
            type="button"
            class="search-escape"
            :aria-label="$t('Close')"
            aria-keyshortcuts="Escape"
            @mousedown.prevent
            @click="closePanel"
          >
            <kbd>Esc</kbd>
          </button>
        </div>
      </div>
      <div
        v-if="!search.trim()"
        :id="resultListId + '-hint'"
        class="search-tips"
        role="group"
        :aria-label="$t('GlobalSearch.SearchTips')"
      >
        <span class="tip-label">{{ $t('GlobalSearch.TipLabel') }}</span>
        <button
          v-if="canSearchAll"
          type="button"
          class="search-resource-hint"
          @mousedown.prevent
          @click="applySuggestion(searchPrefixes.resource)"
        >
          <i18n-t keypath="GlobalSearch.ResourceHint" tag="span" scope="global">
            <template #key
              ><kbd>{{ searchPrefixes.resource }}</kbd></template
            >
          </i18n-t>
        </button>
        <button
          type="button"
          class="search-help-hint"
          @mousedown.prevent
          @click="applySuggestion('?')"
        >
          <i18n-t keypath="GlobalSearch.HelpHint" tag="span" scope="global">
            <template #key><kbd>?</kbd></template>
          </i18n-t>
        </button>
      </div>
      <div
        v-else-if="
          searchMode === 'resource' &&
          canSearchAll &&
          (!keyword || fieldSearch?.fields) &&
          !keywordHint
        "
        class="resource-hint"
      >
        <span v-if="resourceType && !resourceInput.editing">{{
          $t('GlobalSearch.FieldHint')
        }}</span>
        <span v-else-if="resourceType">{{
          $t('GlobalSearch.TypedResourceHint', { type: resourceType.title })
        }}</span>
        <span v-else>{{ $t('GlobalSearch.AllResourcesHint') }}</span>
        <button
          v-if="resourceType"
          type="button"
          class="change-resource-type"
          @mousedown.prevent
          @click="applySuggestion(searchPrefixes.resource)"
        >
          {{ $t('GlobalSearch.ChangeType') }}
        </button>
      </div>
      <div v-if="settingsPagesOnly" role="status" class="search-note">
        {{ $t('SettingsSearch.PagesOnly') }}
        <button type="button" @click="settings.load">{{ $t('Retry') }}</button>
      </div>
      <div
        :id="resultListId"
        ref="resultList"
        class="search-results"
        role="listbox"
        :aria-label="showingHelp ? $t('Help') : searchLabel"
        :aria-description="
          $t('SettingsSearch.Count', { total: resultOptions.length }, resultOptions.length)
        "
        :aria-busy="waiting"
        @mousemove="onResultHover"
        @mouseleave="onResultsLeave"
        @wheel.passive="onResultsWheel"
        @touchmove.passive="showAllRoutes = true"
      >
        <section
          v-for="group in resultGroups"
          :key="group.key"
          role="group"
          :aria-label="group.label"
        >
          <div class="section-title">
            <span>{{ group.label }}</span>
            <a
              v-if="group.more"
              class="resource-more"
              :href="group.more.href"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="group.label + ' ' + $t('More') + ' (' + group.more.count + ')'"
              @mousedown.prevent
              @keydown.enter.stop
            >
              <span>{{ $t('More') }} ({{ group.more.count }})</span>
              <svg-icon icon-class="action-connect-new-tab" aria-hidden="true" />
            </a>
            <button
              v-else-if="group.key === 'resource-fields' && keywordHint"
              type="button"
              class="change-resource-type"
              @mousedown.prevent
              @click="applySuggestion(searchPrefixes.resource)"
            >
              {{ $t('GlobalSearch.ChangeType') }}
            </button>
            <button
              v-else-if="group.key === 'recent'"
              v-button-tooltip="isOpen && $t('GlobalSearch.ClearRecent')"
              class="clear-recent"
              type="button"
              :aria-label="$t('GlobalSearch.ClearRecent')"
              @mousedown.prevent
              @click="clearHistory"
            >
              <svg-icon icon-class="action-delete" aria-hidden="true" />
            </button>
          </div>
          <div v-for="item in group.items" :key="item.id" class="result-row">
            <button
              :id="resultId(item.kind, item)"
              type="button"
              class="item"
              :class="{
                'help-item': item.query && item.kind !== 'command-picker',
                'resource-type': item.kind === 'resource-type' || item.kind === 'resource-field'
              }"
              role="option"
              tabindex="-1"
              :aria-selected="selectedResult?.item === item"
              @mousedown.prevent
              @click="selectResult(item.kind, item, $event.detail === 0)"
            >
              <template v-if="item.query && item.kind !== 'command-picker'">
                <Icon v-if="item.icon" :icon="item.icon" class="icon" aria-hidden="true" />
                <span><ResultText :text="item.title" :pattern="resultPattern" /></span>
                <small v-if="item.symbol">{{
                  item.symbol === '=' ? $t('SearchOperatorEquals') : $t('SearchOperatorContains')
                }}</small>
                <kbd>{{ item.symbol || item.query }}</kbd>
              </template>
              <template v-else>
                <img
                  v-if="item.source?.service?.logo"
                  class="icon"
                  :src="item.source.service.logo"
                  width="16"
                  height="16"
                  alt=""
                />
                <Icon v-else :icon="item.icon" class="icon" aria-hidden="true" />
                <span class="item-text">
                  <span v-button-tooltip.overflow.verbatim="item.title" class="label">
                    <ResultText :text="item.title" :pattern="resultPattern" />
                  </span>
                  <span v-if="item.path" v-button-tooltip.overflow.verbatim="item.path" class="sub">
                    <ResultText :text="item.path" :pattern="resultPattern" />
                  </span>
                </span>
                <svg-icon class="go" icon-class="nav-back" aria-hidden="true" />
              </template>
            </button>
            <button
              v-if="item.canConnect"
              v-button-tooltip="isOpen && $t('Connect')"
              class="asset-connect"
              type="button"
              :aria-label="$t('Connect') + ' ' + item.title"
              @mousedown.prevent
              @click="connectResult(item)"
            >
              <svg-icon icon-class="action-connect" aria-hidden="true" />
            </button>
          </div>
        </section>
        <div v-if="searchFailed" class="search-note" role="status">
          {{ $t('GlobalSearch.ResourceError') }}
          <button type="button" @click="queueSearch">{{ $t('Retry') }}</button>
        </div>
        <div v-if="searchSettings && settings.failed" class="search-note" role="status">
          {{ $t('SettingsSearch.Failed') }}
          <button type="button" @click="settings.load">{{ $t('Retry') }}</button>
        </div>
        <div v-else-if="!searchFailed && !resultGroups.length" class="search-note" role="status">
          <template v-if="fieldSearch?.error || fieldSearch?.hint">{{
            fieldSearch.error || fieldSearch.hint
          }}</template>
          <template v-else-if="waiting">{{ $t('Loading') }}…</template>
          <template v-else-if="resourceType && !keyword">{{
            $t('GlobalSearch.RecentEmpty')
          }}</template>
          <template v-else-if="!search.trim()">{{ $t('GlobalSearch.RecentEmpty') }}</template>
          <template v-else-if="settingsScope">{{ $t('SettingsSearch.NoMatches') }}</template>
          <template v-else>{{ $t('GlobalSearch.NoResults') }}</template>
        </div>
      </div>
      <footer :id="resultListId + '-shortcuts'" class="search-shortcuts">
        <span><kbd>↑</kbd><kbd>↓</kbd>{{ $t('Select') }}</span>
        <span><kbd>Enter</kbd>{{ enterExecutesCommand ? $t('Execute') : $t('Open') }}</span>
        <span v-if="completion"><kbd>→</kbd><kbd>Tab</kbd>{{ $t('GlobalSearch.Complete') }}</span>
        <span v-else-if="canCompleteType"><kbd>Tab</kbd>{{ $t('GlobalSearch.Complete') }}</span>
      </footer>
    </el-dialog>
  </span>
</template>

<script>
import { h, useId } from 'vue'
import { useRouter } from 'vue-router'
import { useAssetConnection } from '@/components/Apps/GrantedAssets/useAssetConnection'
import { quotedKeyword, validSearchValue } from '@/components/Table/TagSearch/expression'
import { fieldIcon } from '@/components/Table/TagSearch/fieldIcon'
import { searchFieldHint } from '@/utils/vue/searchFieldHint.js'
import { matchingResourceTypes, resourceExpression, resourceSchema } from './resourceSearch'
import { resourceListTarget, workbenchAssets } from '@/components/Table/globalSearch'
import { searchTerms } from '@/views/settings/search/match'
import { useSettingsSearch } from '@/views/settings/search/useSettingsSearch'
import { commandPicker, searchCommands } from './searchCommands'
import { languageCommands, organizationCommands } from './searchCommands'
import { switchView } from './viewNavigation'
import orgUtil from '@/utils/jms/org'
import { useSearchHistory } from './searchHistory'
import { helpGroups, navigationGroups, resourceGroups, searchGroups } from './searchGroups'
import { limitResources, prefixedMode, preferSettingPages, searchPrefixes } from './searchGroups'
import { navigateSearchResult, searchPageTabs } from './searchNavigation'
import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'
import { clearSearchShortcut, isApplePlatform, isIPad } from '@/components/Settings/searchShortcut'
import Icon from '@/components/Widgets/Icon/index.vue'
import * as _ from 'lodash-es'
import { mapGetters } from 'vuex'
import { collectSearchRoutes, filterSearchRoutes, MAX_ROUTE_SUGGESTIONS } from './searchRoutes'

// Preserve the original spelling and render resource data as literal text.
function ResultText({ text, pattern }) {
  if (!pattern) return text
  return text
    .split(pattern)
    .map((part, i) => (i % 2 ? h('span', { class: 'search-match' }, part) : part))
}

export default {
  name: 'Search',
  components: { Icon, ResultText },
  props: {
    canSearchSettings: Boolean,
    organizationEnabled: Boolean,
    switchableViews: { type: Array, required: true },
    switchableOrgs: { type: Array, required: true },
    resourceTypes: { type: Array, required: true }
  },
  setup(props) {
    const history = useSearchHistory()
    const search = useSettingsSearch(props, history)
    const router = useRouter()
    const connectAsset = useAssetConnection(
      () =>
        search.isOpen.value &&
        router.hasRoute(workbenchAssets.name) &&
        props.resourceTypes.some(({ model }) => model === 'Asset')
    )
    return {
      ...search,
      connectAsset,
      history,
      searchPrefixes,
      isApplePlatform,
      isIPad,
      clearShortcut: clearSearchShortcut,
      resultListId: useId()
    }
  },
  data() {
    return {
      debouncedQuery: _.debounce(() => {
        if (this.searchResources) void this.searchQuery(this.keyword)
      }, 200),
      searchRequest: 0,
      routeLimit: MAX_ROUTE_SUGGESTIONS,
      showAllRoutes: false,
      selectedId: undefined,
      caretAtEnd: false,
      composing: false,
      inputScroll: 0,
      hoveredId: undefined,
      pointerX: null,
      pointerY: null,
      pendingSelectionIndex: null,
      focusRestored: false,
      viewportStyle: null,
      loading: false,
      searchFailed: false,
      recentRequest: 0,
      recentResources: [],
      loadingRecent: false,
      destination: null,
      options: []
    }
  },
  computed: {
    ...mapGetters(['viewRoutes', 'currentViewRoute', 'currentOrg', 'preOrg', 'currentOrgPerms']),
    resourceMap() {
      return Object.fromEntries(this.resourceTypes.map((type) => [type.model, type]))
    },
    resourcePickerGroups() {
      if (this.searchMode !== 'resource' || this.resourceInput?.editing) return []
      const types = matchingResourceTypes(this.search, this.resourceTypes)
      const recent = this.keyword
        ? []
        : limitResources(this.recentResources, this.resourceType?.model)
      return resourceGroups(types, recent, this.resourceMap, this.$t)
    },
    searchOrgId() {
      return (
        (this.currentOrg?.is_system && this.preOrg?.id) ||
        this.$route.query.oid ||
        this.currentOrg?.id
      )
    },
    fieldSchema() {
      if (this.resourceType) return resourceSchema(this.resourceType, this.$t)
    },
    keywordHint() {
      if (this.keyword || this.composing) return ''
      if (this.settingsScope && this.searchSettings && !this.settingsPagesOnly) {
        const hint = searchFieldHint([
          this.$t('Name'),
          this.$t('VariableName'),
          this.$t('Description')
        ])
        return /\s$/.test(this.search) ? hint : ' ' + hint
      }
      if (!this.resourceInput?.editing) return ''
      const fields = this.fieldSchema.fields
        .filter((field) => this.resourceType.fields[field.value] === 'icontains')
        .map((field) => field.label)
      return fields.length ? searchFieldHint(fields) : ''
    },
    fieldSearch() {
      if (this.resourceInput) {
        return resourceExpression(this.resourceInput, this.fieldSchema, this.$t)
      }
    },
    resultPattern() {
      const query = this.fieldSearch
        ? this.fieldSearch.values?.join(' ')
        : (this.picker?.query ?? quotedKeyword(this.keyword) ?? this.keyword)
      if (!query) return
      const words = searchTerms(query).sort((a, b) => b.length - a.length)
      const patterns = words.map((word) => {
        // The summary always displays the canonical UUID, even for compact input.
        if (word.length === 32 && validSearchValue({ type: 'uuid' }, word)) {
          return word.replace(/(.{8})(.{4})(.{4})(.{4})/, '$1-?$2-?$3-?$4-?')
        }
        return _.escapeRegExp(word)
      })
      return new RegExp('(' + patterns.join('|') + ')', 'iu')
    },
    inputParts() {
      if (this.fieldSearch) return this.fieldSearch.parts
      if (!this.keyword || this.searchMode === 'command') return []
      const start = this.search.trimEnd().length - this.keyword.length
      return [
        { type: 'key', text: this.search.slice(0, start) },
        { type: 'value', text: this.keyword },
        { text: this.search.slice(start + this.keyword.length) }
      ]
    },
    showingHelp() {
      return !this.keyword && ['help', 'menu'].includes(this.searchMode)
    },
    searchResources() {
      return (
        this.canSearchAll &&
        !this.settingsScope &&
        (!this.searchMode || this.searchMode === 'resource')
      )
    },
    waiting() {
      return this.loading || (this.searchSettings && this.settings.loading) || this.loadingRecent
    },
    currentPage() {
      const { path, query } = this.$route
      const tab = query.theme ? 'theme' : 'tab'
      const target = path + '?' + tab + '=' + encodeURIComponent(query[tab])
      const page =
        this.routes.find((item) => item.path === target) ||
        this.routes.find((item) => item.path === path)
      return page?.path
    },
    recentQuery() {
      if (
        !this.isOpen ||
        !this.searchResources ||
        this.preferSettings ||
        this.keyword ||
        this.resourceInput?.editing
      ) {
        return ''
      }
      const model = this.resourceType?.model
      const query = this.history.visits
        .filter((id) => /^[a-z]+:[\da-f-]{36}$/i.test(id) && (!model || id.startsWith(model + ':')))
        .map((id) => 'recent=' + encodeURIComponent(id))
        .join('&')
      return model && query ? query + '&model=' + model : query
    },
    defaultScope() {
      return this.canSearchSettings &&
        (!this.canSearchAll || this.currentViewRoute?.meta?.view === 'settings')
        ? 'settings'
        : 'all'
    },
    triggerLabel() {
      return this.defaultScope === 'settings' ? this.$t('SettingsSearch.Title') : this.$t('Search')
    },
    shortcuts() {
      const modifier = this.isApplePlatform ? 'Meta' : 'Control'
      return this.canSearchSettings ? `${modifier}+K ${modifier}+/` : `${modifier}+K`
    },
    settingsPagesOnly() {
      return this.searchSettings && this.settingsScope && this.settings.pagesOnly
    },
    searchLabel() {
      return this.settingsScope ? this.$t('SettingsSearch.Title') : this.$t('Search')
    },
    searchHint() {
      if (this.settingsPagesOnly) return this.$t('SettingsSearch.Title')
      if (this.settingsScope) return this.$t('GlobalSearch.SettingsHint')
      if (!this.canSearchAll) {
        return this.canSearchSettings
          ? this.$t('GlobalSearch.MenuSettingsCommandHint')
          : this.$t('GlobalSearch.MenuCommandHint')
      }
      return this.canSearchSettings
        ? this.$t('GlobalSearch.SearchHint')
        : this.$t('GlobalSearch.MenuResourceHint')
    },
    routes() {
      if (this.settingsPagesOnly) {
        if (!this.canSearchSettings) return []
        return collectSearchRoutes(
          this.viewRoutes.filter((route) => route.meta?.view === 'settings')
        )
      }
      const views = this.canSearchSettings
        ? this.viewRoutes
        : this.viewRoutes.filter((route) => route.meta?.view !== 'settings')
      return collectSearchRoutes(views, '', this.searchPageTabs)
    },
    routeSuggestions() {
      if (this.showingHelp || this.searchMode === 'resource' || this.searchMode === 'command') {
        return []
      }
      const query = this.searchMode ? this.keyword : this.search
      if (this.settingsPagesOnly && !query.trim()) return this.routes
      if (this.settingsScope && !this.settingsPagesOnly) return []
      const routes = filterSearchRoutes(this.routes, query, Infinity)
      return this.preferSettings ? preferSettingPages(routes, this.settings.matches) : routes
    },
    languages() {
      return languageCommands(this.$store.getters.publicSettings.LANGUAGES || [], this.$i18n.locale)
    },
    picker() {
      if (this.searchMode === 'command') return commandPicker(this.keyword, this.$t, this)
    },
    orgCommands() {
      return organizationCommands(this.switchableOrgs)
    },
    commandGroups() {
      if (this.searchMode !== 'command' && (this.searchMode || !this.keyword)) return []
      const items = searchCommands(this.$store, this.$t, this)
      return items.length ? [{ key: 'commands', label: this.$t('Command'), items }] : []
    },
    enterExecutesCommand() {
      const target = this.selectedResult || this.resultOptions[0]
      return (
        this.searchMode === 'command' ||
        ['command', 'view', 'command-picker'].includes(target?.kind)
      )
    },
    resultGroups() {
      if (this.settingsScope && !this.canSearchSettings) return []
      const fieldGroups = []
      if (this.fieldSearch?.fields) {
        const { fields, suggest } = this.fieldSearch
        const items = fields.map((field) => {
          const symbol = this.fieldSchema.defaultSymbols.get(field.value)
          return {
            kind: 'resource-field',
            id: field.value,
            title: field.label,
            icon: fieldIcon(field),
            symbol,
            query: suggest + field.label + symbol
          }
        })
        fieldGroups.push({
          key: 'resource-fields',
          label: this.$t('GlobalSearch.ResourceFields'),
          items
        })
        if (!this.fieldSearch.ready) return fieldGroups
      }
      if (this.picker) return this.picker.items.length ? [this.picker] : []
      if (this.searchMode === 'command') return this.commandGroups
      if (!this.keyword && !this.settingsPagesOnly) {
        const groups = this.showingHelp ? helpGroups(this, this.$t) : []
        if (this.searchMode === 'help') return groups
        if (this.searchMode === 'resource') return this.resourcePickerGroups
        const routes = this.preferSettings
          ? this.routes.filter(({ path }) => path.startsWith('/settings/'))
          : this.routes
        return groups.concat(
          navigationGroups(
            {
              visits: this.history.visits,
              routes,
              currentPage: this.currentPage,
              entries: this.preferSettings ? this.settings.entries : [],
              resources: this.recentQuery ? this.recentResources : [],
              resourceMap: this.resourceMap
            },
            this.$t
          )
        )
      }
      const groups = searchGroups(
        this.searchResources ? this.options : [],
        this.routeSuggestions,
        this.canSearchSettings ? this.settings.matches : [],
        this.resourceMap,
        this.$t,
        Infinity
      )
      // Deduplicate settings against the full set of pages before limiting the visible rows.
      const pages = groups.find((group) => group.kind === 'route')
      if (pages && !this.showAllRoutes && !this.settingsPagesOnly) {
        pages.items = pages.items.slice(0, this.routeLimit)
      }
      // Keep the menu rows ahead of asynchronous resource results.
      const settingsFirst = this.preferSettings || groups[0]?.kind === 'settings'
      const order = settingsFirst
        ? ['settings', 'route', 'resource']
        : ['route', 'resource', 'settings']
      groups.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
      return this.resourcePickerGroups.concat(fieldGroups, groups, this.commandGroups)
    },
    resultOptions() {
      return this.resultGroups.flatMap(({ items }) =>
        items.map((item) => ({ kind: item.kind, item, id: this.resultId(item.kind, item) }))
      )
    },
    completionTarget() {
      if (this.selectedResult) return this.selectedResult
      return this.hoveredId && this.resultOptions.find((option) => option.id === this.hoveredId)
    },
    canCompleteType() {
      return (
        this.caretAtEnd &&
        ['resource-type', 'resource-field', 'command-picker'].includes(this.completionTarget?.kind)
      )
    },
    completion() {
      if (
        !this.caretAtEnd ||
        !this.keyword ||
        this.settingsScope ||
        !this.search.endsWith(this.keyword)
      ) {
        return ''
      }
      if (this.searchMode && this.searchMode !== 'menu') return ''
      const option = this.completionTarget || this.resultOptions[0]
      if (option?.kind !== 'route') return ''
      const title = option.item.title
      return title.toLowerCase().startsWith(this.keyword.toLowerCase())
        ? title.slice(this.keyword.length)
        : ''
    },
    selectedResult() {
      return this.selectedId && this.resultOptions.find((option) => option.id === this.selectedId)
    }
  },
  watch: {
    search: {
      flush: 'post',
      handler() {
        const input = this.$refs.panelSearchInput
        if (!this.isOpen || !input || this.composing) return
        // WebKit can leave a pasted value scrolled to the start after picking a field.
        this.updateCaret()
        if (this.caretAtEnd && input.scrollWidth > input.clientWidth) {
          input.scrollLeft = input.scrollWidth
        }
        this.inputScroll = input.scrollLeft
      }
    },
    currentPage: {
      immediate: true,
      handler(path) {
        this.history.visit(path)
      }
    },
    'history.key'() {
      this.resetContext()
      this.history.visit(this.currentPage)
    },
    currentOrgPerms() {
      this.resetContext()
    },
    recentQuery: 'loadRecent',
    'settings.matches'(matches) {
      if (
        this.settings.restoreId &&
        matches.some(({ entry }) => entry.id === this.settings.restoreId)
      ) {
        this.selectedId = this.resultId('settings', { id: this.settings.restoreId })
        this.settings.restoreId = undefined
      }
    },
    settingsPagesOnly() {
      this.selectedId = undefined
      if (this.isOpen) this.$nextTick(this.focusPanelInput)
    },
    isOpen(open, _, onCleanup) {
      if (open) this.history.refresh()
      // The on-screen keyboard can shrink or pan the visual viewport without resizing the page.
      const viewport = window.visualViewport
      if (!open || !viewport) return
      const updateViewport = () => {
        this.viewportStyle = {
          '--search-viewport-height': `${viewport.height}px`,
          '--search-viewport-top': `${viewport.offsetTop}px`
        }
      }
      updateViewport()
      viewport.addEventListener('resize', updateViewport)
      viewport.addEventListener('scroll', updateViewport)
      onCleanup(() => {
        viewport.removeEventListener('resize', updateViewport)
        viewport.removeEventListener('scroll', updateViewport)
      })
    },
    waiting(loading) {
      if (loading || this.pendingSelectionIndex === null) return
      this.selectedId = this.resultOptions.at(this.pendingSelectionIndex)?.id
      this.pendingSelectionIndex = null
    },
    selectedResult: {
      flush: 'post',
      handler(result) {
        if (result) document.getElementById(result.id)?.scrollIntoView({ block: 'nearest' })
      }
    },
    canSearchSettings() {
      this.clearSearch()
    },
    canSearchAll() {
      this.resetContext()
    }
  },
  mounted() {
    this.bindKeyboardShortcut()
  },
  beforeUnmount() {
    this.searchRequest++
    this.recentRequest++
    this.debouncedQuery.cancel()
    this.unbindKeyboardShortcut()
  },
  methods: {
    searchPageTabs(name, meta) {
      return searchPageTabs(name, this, meta)
    },
    resetContext() {
      this.clearSearch()
      this.destination = null
      this.history.refresh()
      void this.loadRecent()
    },
    async loadRecent() {
      const request = ++this.recentRequest
      this.recentResources = []
      this.loadingRecent = !!this.recentQuery
      if (!this.recentQuery) return
      try {
        const results = await this.$axios.get('/api/v1/search/?' + this.recentQuery, {
          ...this.orgConfig(),
          disableFlashErrorMsg: true
        })
        if (request === this.recentRequest) {
          this.recentResources = results.filter(({ model }) => this.resourceMap[model])
        }
      } catch {
        // A failed optional lookup must not hide recent menus or prevent typing.
      } finally {
        if (request === this.recentRequest) this.loadingRecent = false
      }
    },
    clearHistory() {
      this.history.clear(
        this.preferSettings ? 'settings' : this.searchMode || 'all',
        this.resourceType?.model
      )
      this.selectedId = undefined
      this.focusPanelInput()
    },
    openPanel(scope = this.defaultScope) {
      if (this.isOpen) {
        this.focusPanelInput()
        return
      }
      this.switchScope(scope)
      this.isOpen = true
    },
    onEscape(event) {
      if (event.isComposing || event.keyCode === 229) return
      event.preventDefault()
      this.closePanel()
    },
    onClearShortcut(event) {
      if (event.isComposing || event.keyCode === 229) return
      const input = this.$refs.panelSearchInput
      if (
        ((this.resourceType && !this.resourceInput.editing) || this.picker?.query === '') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        event.target === input &&
        input.selectionStart === input.selectionEnd &&
        input.selectionEnd === input.value.length
      ) {
        event.preventDefault()
        event.stopPropagation()
        this.applySuggestion(searchPrefixes[this.searchMode])
        return
      }
      if (!this.clearShortcut.matches(event)) return
      event.preventDefault()
      event.stopPropagation()
      this.clearSearch()
    },
    updateCaret() {
      const input = this.$refs.panelSearchInput
      this.caretAtEnd =
        !!input &&
        input === document.activeElement &&
        !input.composing &&
        input.selectionStart === input.value.length
    },
    acceptCompletion(event) {
      if (
        event.isComposing ||
        event.keyCode === 229 ||
        event.target !== this.$refs.panelSearchInput
      ) {
        return
      }
      this.updateCaret()
      const selectType = event.key === 'Tab' && this.canCompleteType
      if (!this.completion && !selectType) return
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      if (selectType) {
        this.selectResult(this.completionTarget.kind, this.completionTarget.item, true)
        return
      }
      this.applySuggestion(this.search + this.completion)
    },
    switchScope(scope) {
      this.scope = this.canSearchAll || !this.canSearchSettings ? scope : 'settings'
      if (this.canSearchAll && !this.settingsScope && !this.searchMode && this.search?.trim()) {
        void this.searchQuery(this.search.trim())
      }
    },
    focusPanelInput() {
      if (this.isOpen) this.$refs.panelSearchInput?.focus({ preventScroll: true })
    },
    closePanel() {
      // Element Plus restores focus on Escape before the leave transition ends.
      this.focusRestored = true
      this.isOpen = false
      this.resetRemoteResults()
    },
    afterClose() {
      this.search = ''
      this.$refs.trigger?.focus({ preventScroll: true })
      void this.settings.afterClose()
      if (this.destination) {
        const { target, keyboard, onReady, viewId, orgId } = this.destination
        this.destination = null
        if (this.$store.getters.isMobile) {
          this.$store.dispatch('app/closeSideBar', { withoutAnimation: false })
        }
        // Resolve against the latest permissions after the dialog releases focus.
        if (viewId) {
          const view = this.switchableViews.find((item) => item.name === viewId)
          if (view) void switchView(this.$router, view)
        } else if (orgId) {
          const org = this.switchableOrgs.find((item) => item.id === orgId)
          if (org) void orgUtil.changeOrg(org, true, this)
        } else {
          void navigateSearchResult(this.$router, target, keyboard, onReady)
        }
      }
    },
    resetRemoteResults() {
      this.debouncedQuery.cancel()
      this.routeLimit = MAX_ROUTE_SUGGESTIONS
      this.showAllRoutes = false
      this.pendingSelectionIndex = null
      this.hoveredId = undefined
      this.selectedId = undefined
      if (this.$refs?.resultList) this.$refs.resultList.scrollTop = 0
      this.searchRequest++
      this.options = []
      this.searchFailed = false
      this.loading = false
    },
    clearSearch() {
      this.resetRemoteResults()
      this.search = ''
      if (this.isOpen) this.focusPanelInput()
    },
    applySuggestion(query) {
      this.search = query
      this.queueSearch()
      this.focusPanelInput()
    },
    onCompositionStart() {
      this.composing = true
      this.caretAtEnd = false
    },
    onInput(event) {
      if (event.isComposing || event.target.composing) return
      this.updateCaret()
      // Accept a mode key typed directly from the help screen.
      if (/^[?？]/.test(this.search)) {
        const next = this.search.slice(1).trimStart()
        if (prefixedMode(next)) this.search = next
      }
      this.queueSearch()
    },
    queueSearch() {
      this.resetRemoteResults()
      if (this.searchResources && this.keyword && (!this.fieldSearch || this.fieldSearch.ready)) {
        this.loading = true
        this.debouncedQuery()
      }
    },
    resultId(kind, item) {
      // Async results must not change the identity of a keyboard-selected row.
      return `${this.resultListId}-${kind}-${encodeURIComponent(item.id)}`
    },
    onResultsLeave(event) {
      this.hoveredId = undefined
      // A resizing list can leave and re-enter under a stationary pointer.
      this.pointerX = event.clientX
      this.pointerY = event.clientY
    },
    onResultHover(event) {
      // WebKit fires mousemove under a stationary pointer after scrollIntoView.
      if (event.clientX === this.pointerX && event.clientY === this.pointerY) return
      this.pointerX = event.clientX
      this.pointerY = event.clientY
      this.pendingSelectionIndex = null
      this.selectedId = undefined
      this.hoveredId = event.target.closest('[role="option"]')?.id
    },
    onResultsWheel(event) {
      // A short first batch may not yet have a scrollbar.
      if (event.deltaY > 0) this.showAllRoutes = true
    },
    moveSelection(event, step) {
      if (event.isComposing || event.keyCode === 229 || this.$refs.panelSearchInput?.isComposing) {
        return
      }
      if (!this.resultOptions.length && !this.waiting) return
      event.preventDefault()
      this.hoveredId = undefined
      this.pendingSelectionIndex = null
      const current = this.resultOptions.indexOf(this.selectedResult)
      if (current < 0 || (current === 0 && step < 0)) {
        // Up from the input or the first row reaches the last option across all batches.
        if (step < 0) this.showAllRoutes = true
        const index = step < 0 ? -1 : 0
        const target = this.resultOptions.at(index)
        this.selectedId = target?.id
        if (this.waiting && (!target || step < 0)) this.pendingSelectionIndex = index
        return
      }
      const next = current + step
      if (
        step > 0 &&
        !this.showAllRoutes &&
        this.selectedResult?.kind === 'route' &&
        this.resultOptions[next]?.kind !== 'route' &&
        this.routeSuggestions.length
      ) {
        // Extend the page group before selecting the next row, even if resources follow.
        const shown = this.resultOptions.filter((option) => option.kind === 'route').length
        this.routeLimit = shown + MAX_ROUTE_SUGGESTIONS
        this.showAllRoutes = this.routeLimit >= this.routeSuggestions.length
      }
      const options = this.resultOptions
      this.selectedId = options[next % options.length].id
    },
    onEnter(event) {
      if (
        event.isComposing ||
        event.keyCode === 229 ||
        event.repeat ||
        event.target?.tagName === 'BUTTON'
      ) {
        return
      }
      event.preventDefault()
      if (this.selectedResult) {
        const { kind, item } = this.selectedResult
        return this.selectResult(kind, item, true)
      }
      if (this.searchMode === 'command' && (!this.keyword || this.picker?.query === '')) return
      const first = this.resultGroups[0]
      if (first) this.selectResult(first.items[0].kind, first.items[0], true)
    },
    selectResult(kind, item, keyboard) {
      if (kind === 'command') {
        this.closePanel()
        item.run()
      } else if (kind === 'view' || kind === 'organization') {
        this.destination = kind === 'view' ? { viewId: item.id } : { orgId: item.id }
        this.closePanel()
      } else if (kind === 'command-picker' || kind === 'resource-type') {
        this.applySuggestion(item.query.trimEnd() + ' ')
      } else if (item.query) this.applySuggestion(item.query)
      else if (kind === 'settings') this.settings.choose(item.source, keyboard)
      else if (kind === 'route') this.navigateRoute(item.source, keyboard)
      else this.handleSearch(item.source, keyboard)
    },
    orgConfig() {
      // A global search from settings belongs to the organization we will return to.
      const orgId = this.currentOrg?.is_system && this.preOrg?.id
      return orgId ? { headers: { 'X-JMS-ORG': orgId } } : undefined
    },
    async searchQuery(q) {
      const parsed = this.fieldSearch
      if (!q || (parsed && !parsed.ready)) return
      const request = ++this.searchRequest
      this.loading = true
      try {
        const model = this.resourceType?.model
        const params = new URLSearchParams()
        const keyword = parsed ? parsed.keyword : q
        if (keyword) params.set('q', keyword)
        if (model) params.set('model', model)
        const filters = parsed?.filters || []
        for (const filter of filters) params.append('filter', filter)
        if (this.resourceTypes?.some((type) => type.list && (!model || type.model === model))) {
          params.set('with_counts', '1')
        }
        const url = '/api/v1/search/?' + params.toString()
        const res = await this.$axios.get(url, this.orgConfig())
        if (request !== this.searchRequest) return
        // A rolling upgrade can still return a plain array without totals.
        const rows = Array.isArray(res) ? res : res.results
        const matches = limitResources(
          rows.filter((item) => this.resourceMap[item.model]),
          model
        )
        const showId =
          validSearchValue({ type: 'uuid' }, keyword) ||
          filters.some((filter) => filter.startsWith('id='))
        this.options = Object.entries(_.groupBy(matches, 'model')).map(([key, options]) => {
          const { title, list: defaultList } = this.resourceMap[key]
          const list = key === 'Asset' && options[0].workbench_only ? workbenchAssets : defaultList
          const count = res.counts?.[key] ?? 0
          const group = { label: title, options, showId }
          if (!list || count <= options.length) return group
          const target = resourceListTarget(list, this.searchOrgId, {
            model: key,
            q: keyword,
            filters
          })
          const { href } = this.$router.resolve(target)
          return { ...group, more: { count, href } }
        })
      } catch {
        if (request === this.searchRequest) this.searchFailed = true
      } finally {
        if (request === this.searchRequest) this.loading = false
      }
    },
    connectResult(item) {
      this.connectAsset(item.source.id, this.searchOrgId)
      this.history.visit(item.id)
      this.closePanel()
    },
    handleSearch(item, keyboard) {
      const target =
        item.model === 'Asset' && (item.workbench_only || !this.$router.hasRoute('AssetDetail'))
          ? resourceListTarget(workbenchAssets, this.searchOrgId, {
              model: item.model,
              q: '',
              filters: ['id=' + item.id]
            })
          : { name: item.model + 'Detail', params: { id: item.id } }
      this.openDestination(target, keyboard, item.model + ':' + item.id)
    },
    navigateRoute(route, keyboard) {
      this.openDestination(route.path, keyboard, route.path)
    },
    openDestination(target, keyboard, id) {
      this.destination = { target, keyboard, onReady: this.history.onArrival(id) }
      this.closePanel()
    },
    bindKeyboardShortcut() {
      document.addEventListener('keydown', this.handleKeyboardShortcut)
    },
    unbindKeyboardShortcut() {
      document.removeEventListener('keydown', this.handleKeyboardShortcut)
    },
    handleKeyboardShortcut(event) {
      const modifier = this.isApplePlatform
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey
      const settingsKey = this.canSearchSettings && ['/', '／'].includes(event.key)
      const input = this.isOpen ? this.$refs.panelSearchInput : undefined
      const allowInput =
        !this.isOpen && !settingsKey && event.target?.hasAttribute?.('data-allow-global-search')
          ? event.target
          : input
      if (
        !modifier ||
        event.altKey ||
        event.shiftKey ||
        (!settingsKey && event.key.toLowerCase() !== 'k') ||
        (this.isOpen && settingsKey) ||
        !canUseSearchShortcut(event, { owner: input, allowInput }) ||
        (!this.isOpen && !isVisible(this.$refs.trigger))
      ) {
        return
      }
      event.preventDefault()
      if (this.isOpen) this.closePanel()
      else this.openPanel(settingsKey ? 'settings' : this.defaultScope)
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.global-search {
  position: relative;
  display: flex;
  align-items: center;
  width: var(--expanded-control-width);
  height: 40px;
  padding: 5px 0;
  margin-right: var(--search-margin);

  .search-trigger {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: var(--nav-control-height);
    padding: 0 12px;
    border: 0;
    border-radius: var(--nav-control-radius);
    background-color: rgba(255, 255, 255, 0.08);
    color: #fff;
    font: inherit;
    font-size: 12px;
    line-height: 20px;
    text-align: start;
    cursor: pointer;

    &.focus-restored:focus {
      outline: 0;
    }

    &:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }

    &:hover,
    &:active {
      background-color: rgba(255, 255, 255, 0.14);
    }

    .svg-icon {
      flex: none;
      color: #fff;
      font-size: 15px;
      line-height: 1;
    }

    .search-trigger-label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .search-shortcut {
      @include mixin.search-keycaps(rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.1));
      color: rgba(255, 255, 255, 0.6);
      pointer-events: none;
      @include mixin.search-shortcut-visibility;
    }
  }

  &.is-compact {
    width: var(--compact-control-width);
    margin-right: 0;

    .mobile &:not(.has-tablet-shortcut) .search-trigger {
      width: var(--nav-control-height);
      padding: 0;

      // The positioned search wrapper remains the full touch target.
      &::after {
        content: '';
        position: absolute;
        inset: 0;
      }
    }

    .search-trigger {
      justify-content: center;
      padding: 0 10px;

      .search-trigger-label,
      .search-shortcut {
        display: none;
      }
    }
  }

  &.has-tablet-shortcut {
    &.is-compact {
      width: var(--compact-search-shortcut-width);
    }

    .search-trigger .search-shortcut {
      display: inline-flex;
    }
  }
}
</style>

<style lang="scss">
@use '@/styles/dropdown-menu' as menu;
@use '@/components/Table/TagSearch/syntax';
@use '@/styles/mixin';

.el-overlay-dialog .search-modal.el-dialog {
  --el-dialog-padding-primary: 0;
  --el-dialog-border-radius: 12px;
  --search-viewport-height: 100dvh;
  --search-gap: clamp(4px, (var(--search-viewport-height) - 140px) / 4, 16px);
  --search-max-height: min(
    480px,
    var(--search-height-limit, 100dvh),
    calc(var(--search-viewport-height) - 2 * var(--search-gap))
  );

  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: var(--search-max-height);
  margin: 0;
  // Center the fully expanded panel so shorter results only move its bottom edge.
  top: calc(
    var(--search-viewport-top, 0px) + (var(--search-viewport-height) - var(--search-max-height)) / 2
  );
  border: 1px solid var(--search-border);
  box-shadow:
    0 8px 24px rgb(31 35 40 / 14%),
    0 1px 3px rgb(31 35 40 / 12%);
  overflow: hidden;
  background: var(--search-bg);

  &.is-ipad {
    --search-height-limit: max(350px, 62dvh + 30px);
  }
}

.el-overlay.search-modal-overlay {
  background: rgb(129 139 152 / 28%);
  overflow-y: auto;

  .el-overlay-dialog {
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-inline: 16px;
    box-sizing: border-box;
    overflow-y: auto;
  }
}

html.dark .el-overlay.search-modal-overlay {
  background: rgb(0 0 0 / 45%);
}

.search-modal-header {
  display: none;
}

.search-modal {
  --dropdown-text-color: var(--el-text-color-regular);
  --dropdown-muted-color: color-mix(
    in srgb,
    var(--el-text-color-regular) 60%,
    var(--color-text-secondary)
  );
  --search-bg: var(--el-bg-color-overlay);
  --search-accent: var(--el-color-primary);
  --search-border: #d1d9e0;
  --search-divider: #d1d9e0b3;
  font-family: menu.$font-family;

  html.dark & {
    --search-border: var(--el-border-color);
    --search-divider: var(--el-border-color-light);
  }

  .search-modal-body {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .search-control {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr) auto;
    flex: none;
    align-items: center;
    column-gap: 8px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--search-divider);
    min-width: 0;
    color: var(--dropdown-text-color);
    font-size: 13px;
    cursor: text;
  }

  .search-leading-icon {
    display: flex;
    font-size: 18px;
    color: var(--dropdown-muted-color);
    cursor: inherit;

    // The native label covers the space around the input and its buttons.
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
    }
  }

  .search-actions {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .search-escape {
    display: inline-flex;
    align-items: center;
    flex: none;
    padding: 5px 0 5px 4px;
    border: 0;
    background: transparent;
    color: var(--dropdown-muted-color);
    cursor: pointer;
    @include mixin.search-shortcut-visibility;

    &:hover kbd,
    &:focus-visible kbd {
      color: var(--dropdown-text-color);
      border-color: var(--el-border-color);
      background: var(--el-fill-color);
    }
  }

  .search-tips,
  .resource-hint {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0 8px;
    padding: 8px 16px 0;
    font-size: 12px;
    line-height: 20px;
    color: color-mix(in srgb, var(--dropdown-muted-color) 96%, var(--search-bg));
  }

  .search-tips {
    flex-wrap: wrap;

    .tip-label {
      font-weight: 500;
    }

    button {
      padding: 0;
      border: 0;
      background: transparent;
      cursor: pointer;
      font: inherit;
      color: inherit;
      text-align: start;
    }

    kbd {
      display: inline-flex;
      min-width: 16px;
      height: 16px;
      padding: 0 3px;
      margin-inline: 1px;
      vertical-align: 1px;
      background: var(--el-fill-color-lighter);
      border-color: var(--search-divider);
      font-size: 11px;
    }

    button:hover,
    button:focus-visible {
      color: var(--dropdown-text-color);

      kbd {
        border-color: var(--search-border);
        background: var(--el-fill-color);
      }
    }
  }

  .change-resource-type {
    flex: none;
    margin-inline-start: auto;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    font: inherit;
    color: var(--search-accent);

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .clear-shortcut {
    @include mixin.search-input-action(var(--dropdown-muted-color), transparent);
    width: 28px;
    height: 28px;
  }

  kbd {
    @include mixin.search-shortcut-key;
    color: inherit;
    font-family: inherit;
    background: var(--search-bg);
    border-color: var(--search-border);
    box-shadow: none;
  }

  .search-entry {
    @include syntax.input-palette;
    position: relative;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    line-height: 30px;
    font-kerning: none;
    letter-spacing: normal;
  }

  .search-paint {
    @include syntax.tokens;
    position: absolute;
    inset: 0 auto auto 0;
    width: max-content;
    white-space: pre;
    pointer-events: none;
    user-select: none;

    .value {
      background: var(--search-value-bg);
      border-radius: 3px;
    }
  }

  .search-completion {
    position: absolute;
    inset: 0;
    color: color-mix(in srgb, var(--dropdown-muted-color) 70%, transparent);
    pointer-events: none;
    user-select: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: pre;

    // The hidden prefix shares the input's typography, even for full-width characters.
    &::before {
      content: attr(data-input);
      visibility: hidden;
    }
  }

  .search-panel-input {
    @include syntax.search-input;
    display: block;
    width: 100%;
    padding: 0;
    outline: none;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    // Override the global input face so the native caret and colored text line up.
    font-family: inherit !important;
    line-height: 30px;
    caret-color: var(--el-text-color-primary);
    position: relative;
    font-kerning: none;
    letter-spacing: inherit;
    margin: 0;

    &.painted {
      color: transparent;
      box-sizing: border-box;
      padding-inline-end: min(3ch, 33%);
      &::selection {
        color: var(--el-text-color-primary);
        background: color-mix(in srgb, var(--search-value) 20%, var(--el-bg-color));
      }
    }

    &::placeholder {
      color: color-mix(in srgb, var(--dropdown-muted-color) 78%, transparent);
    }
  }

  @media (any-pointer: coarse) {
    // Keep input focus from enlarging the visual viewport on iOS.
    .search-entry {
      font-size: 16px;
    }

    .search-panel-input::placeholder {
      font-size: 13px;
    }
  }

  .search-shortcuts {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 18px;
    padding: 10px 16px;
    border-top: 1px solid var(--search-divider);
    color: var(--dropdown-muted-color);
    font-size: 12px;
    user-select: none;
    @include mixin.search-shortcut-visibility;

    span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }

    kbd + kbd {
      margin-inline-start: -3px;
    }
  }

  .search-results {
    min-height: 0;
    padding: 8px 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-color: var(--el-border-color-darker) transparent;
    scrollbar-width: thin;

    section {
      padding-inline: 8px;
    }

    section + section {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--search-divider);
    }

    &:not(:has([aria-selected='true'])) .result-row:hover .item,
    .item[aria-selected='true'] {
      background: var(--dropdown-hover-bg);

      .go {
        visibility: visible;
      }
    }
  }

  .section-title {
    @include menu.heading(8px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--dropdown-muted-color);
    font-weight: 500;
  }

  .resource-more {
    @include syntax.palette;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding-block: 5px;
    margin-block: -5px;
    color: var(--search-value);
    font-weight: 400;
    text-decoration: none;

    .svg-icon {
      width: 13px;
      height: 13px;
    }
    &:hover,
    &:focus-visible {
      color: var(--search-value);
      text-decoration: none;
      span {
        text-decoration: underline;
        text-underline-offset: 2px;
      }
    }
  }

  .section-title button,
  .search-note button {
    padding: 2px 5px;
    margin: -2px -5px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 400;
    cursor: pointer;
    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .section-title .clear-recent {
    display: inline-flex;
    padding: 5px;
    margin-block: -4px;
    font-size: 14px;
    color: var(--dropdown-muted-color);

    &:hover,
    &:focus-visible {
      color: var(--el-color-danger);
    }
  }

  .result-row {
    position: relative;

    &:has(.asset-connect) .item-text {
      margin-inline-end: 28px;
    }
  }

  .asset-connect {
    position: absolute;
    inset-inline-end: 30px;
    inset-block: 0;
    margin-block: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: var(--dropdown-muted-color);
    background: transparent;
    font-size: 16px;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: var(--dropdown-hover-bg);
    }

    @media (any-pointer: coarse) {
      &::after {
        content: '';
        position: absolute;
        inset: -3px -6px;
      }
    }
  }

  .item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 44px;
    padding: 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--dropdown-text-color);
    font: inherit;
    font-size: 13px;
    text-align: start;
    cursor: pointer;

    .search-match {
      color: var(--search-accent);
    }

    &.resource-type {
      span:not(.icon) {
        flex: 1;
      }
      small {
        color: var(--dropdown-muted-color);
        font-size: 12px;
      }
    }

    &.help-item {
      justify-content: space-between;
      line-height: 20px;

      kbd {
        // Mode symbols are part of the help text, including on touchscreens.
        display: inline-flex;
        flex: none;
        min-width: 20px;
        height: 20px;
        padding-inline: 5px;
        font-size: 12px;
        white-space: nowrap;
        color: var(--dropdown-muted-color);
      }
    }

    .icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 16px;
      height: 16px;
      color: var(--dropdown-muted-color);
      font-size: 16px;
    }

    // Center the 16px icon against the first 20px line, including brand logos.
    &:has(.sub) > .icon {
      align-self: flex-start;
      margin-block-start: 2px;
    }

    .item-text {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      gap: 1px;
    }

    .label,
    .sub {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .label {
      font-weight: 400;
      line-height: 20px;
    }

    .sub {
      color: var(--dropdown-muted-color);
      font-size: 12px;
      line-height: 17px;
    }

    .go {
      visibility: hidden;
      flex: none;
      transform: rotate(180deg);
      color: var(--dropdown-muted-color);
      font-size: 14px;
    }
  }

  .search-note {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 26px 14px;
    color: var(--dropdown-muted-color);
    font-size: 12px;

    button {
      color: var(--search-accent);
    }
  }
}
@media screen and (max-width: 600px) {
  .el-overlay.search-modal-overlay .el-overlay-dialog {
    padding-inline: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .search-modal-overlay,
  .search-modal-overlay .el-dialog {
    animation: none !important;
    transition: none !important;
  }
}
</style>
