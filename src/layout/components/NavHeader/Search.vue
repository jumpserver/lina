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
      <span class="search-trigger-label">{{ triggerLabel }}</span>
      <span class="search-shortcut" aria-hidden="true">
        <kbd>{{ isMac ? '⌘' : 'Ctrl' }}</kbd>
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
      :title="settingsScope ? $t('SettingsSearch.Title') : $t('Search')"
      class="search-modal"
      :style="viewportStyle"
      header-class="search-modal-header"
      :modal-class="
        canSearchSettings ? 'search-modal-overlay settings-search-overlay' : 'search-modal-overlay'
      "
      body-class="search-modal-body"
      width="640px"
      @focus.self="focusPanelInput"
      @keydown.tab.exact.capture="onScopeTab"
      @close="closePanel"
      @closed="afterClose"
    >
      <div v-if="showScope" class="search-scope">
        <SegmentedControl
          :model-value="scope"
          :aria-label="$t('Search')"
          :options="[
            { value: 'all', label: $t('GlobalSearchScope') },
            { value: 'settings', label: $t('Settings') }
          ]"
          @update:model-value="switchScope"
        />
      </div>
      <el-tooltip
        :content="`${$t('Close')} (Esc)`"
        placement="top"
        :fallback-placements="showScope ? ['left'] : ['bottom']"
        :disabled="$hideButtonTooltips || !isOpen"
        :show-after="500"
        :hide-after="0"
        :trigger-keys="[]"
      >
        <button
          class="search-dismiss"
          type="button"
          :aria-label="$t('Close')"
          aria-keyshortcuts="Escape"
          @click="closePanel"
        >
          <el-icon aria-hidden="true"><Close /></el-icon>
        </button>
      </el-tooltip>
      <SettingsSearch
        v-if="settingsScope && !settingsPagesOnly"
        ref="settingsPanel"
        v-model:query="search"
        :visible="isOpen"
        :loading="settings.loading"
        :failed="settings.failed"
        :matches="settings.matches"
        :restore-id="settings.restoreId"
        @choose="settings.choose"
        @retry="settings.load"
      />
      <div v-else class="search-modal-content">
        <!-- 搜索框 -->
        <div class="search-input-wrapper">
          <el-input
            ref="panelSearchInput"
            v-model="search"
            :placeholder="$t('Search')"
            :aria-label="searchLabel"
            container-role="combobox"
            aria-autocomplete="list"
            :aria-expanded="resultOptions.length > 0"
            :aria-controls="resultOptions.length ? resultListId : undefined"
            :aria-activedescendant="selectedResult?.id"
            class="search-panel-input jms-input-spacing"
            @input="queueSearch"
            @keydown.down.exact="moveSelection($event, 1)"
            @keydown.up.exact="moveSelection($event, -1)"
            @keydown.enter="onEnter"
          >
            <template #prefix>
              <svg-icon icon-class="search" />
            </template>
            <template #suffix>
              <button
                v-if="search"
                type="button"
                class="search-clear"
                :aria-label="$t('Clear')"
                @mousedown.prevent
                @click="clearSearch"
              >
                <el-icon aria-hidden="true"><CircleCloseFilled /></el-icon>
              </button>
            </template>
          </el-input>
        </div>

        <div v-if="settingsPagesOnly" role="status" class="settings-pages-hint">
          <span>{{ $t('SettingsSearch.PagesOnly') }}</span>
          <el-link :disabled="settings.loading" @click="settings.load">{{ $t('Retry') }}</el-link>
        </div>
        <div v-if="!search.trim() && !settingsPagesOnly" class="search-start">
          <component
            :is="RecentSearches"
            v-if="history.length"
            :list-id="resultListId"
            :items="history.map((item) => item.q)"
            :selected="selectedResult?.index ?? -1"
            @update:selected="selectedId = resultOptions[$event]?.id"
            @choose="applyHistory"
            @clear="clearHistory"
          />
          <div class="supported-types">
            <div class="types-title">{{ $t('GlobalSearch.SearchableResources') }}</div>
            <dl class="types-list">
              <div v-for="({ label, hint }, type) in supportedTypes" :key="type" class="type-item">
                <dt>
                  <svg-icon :icon-class="iconMap[type]" class="type-icon" aria-hidden="true" />
                  {{ label }}
                </dt>
                <dd>{{ hint }}</dd>
              </div>
            </dl>
          </div>
        </div>
        <div
          v-else
          :id="resultListId"
          ref="resultList"
          class="search-results global-results"
          role="listbox"
          :aria-label="searchLabel"
          @mousemove="selectedId = undefined"
        >
          <div v-if="(loading || settings.loading) && !resultGroups.length" class="section loading">
            {{ $t('Loading') }}...
          </div>

          <div v-for="group in resultGroups" :key="group.key" class="section">
            <div class="section-title">
              <span>{{ group.label }}</span>
              <el-link
                v-if="group.kind === 'route' && routeSuggestions.length > group.items.length"
                class="search-more"
                underline="never"
                @click="expandRoutes"
              >
                <span class="search-more-label"
                  >{{ $t('More') }} ({{ routeSuggestions.length }})</span
                >
                <el-icon><ArrowDown /></el-icon>
              </el-link>
              <el-link
                v-if="group.kind === 'settings' && settings.matches.length > group.items.length"
                class="search-more"
                underline="never"
                @click="switchScope('settings')"
              >
                <span class="search-more-label"
                  >{{ $t('More') }} ({{ settings.matches.length }})</span
                >
                <el-icon><ArrowRight /></el-icon>
              </el-link>
            </div>
            <ul class="list" role="group" :aria-label="group.label">
              <li v-for="item in group.items" :key="item.id" role="presentation">
                <button
                  :id="resultId(group.kind, item)"
                  type="button"
                  class="item"
                  role="option"
                  tabindex="-1"
                  :aria-selected="selectedResult?.item === item"
                  @click="selectResult(group.kind, item, $event.detail === 0)"
                >
                  <Icon :icon="item.icon" class="icon" aria-hidden="true" />
                  <span class="label">{{ item.title }}</span>
                  <span
                    v-if="item.path && !settingsPagesOnly"
                    :class="group.kind === 'settings' ? 'setting-path' : 'sub'"
                    :title="group.kind === 'route' ? item.source.path : item.path"
                  >
                    {{ item.path }}
                  </span>
                  <el-icon class="go" aria-hidden="true"><ArrowRight /></el-icon>
                </button>
              </li>
            </ul>
          </div>
          <div v-if="canSearchSettings && settings.failed" class="section empty">
            {{ $t('SettingsSearch.Failed') }}
            <el-link @click="settings.load">{{ $t('Retry') }}</el-link>
          </div>
          <div
            v-else-if="!loading && !settings.loading && !resultGroups.length"
            class="section empty"
          >
            {{ $t('NoData') }}
          </div>
        </div>
      </div>
      <i18n-t
        v-if="showScope && !search"
        keypath="GlobalSearch.SwitchScopeHint"
        tag="footer"
        class="search-scope-hint"
        scope="global"
      >
        <template #key><kbd>Tab</kbd></template>
      </i18n-t>
    </el-dialog>
  </span>
</template>

<script>
import { useId } from 'vue'
import SettingsSearch from '@/views/settings/search/SettingsSearch.vue'
import { RECENT_SEARCH_LIMIT } from '@/views/settings/search/history'
import { useSettingsSearch } from '@/views/settings/search/useSettingsSearch'
import RecentSearches from './RecentSearches.vue'
import { searchGroups } from './searchGroups'
import SegmentedControl from '@/components/Common/SegmentedControl'
import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'
import Icon from '@/components/Widgets/Icon/index.vue'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import * as _ from 'lodash-es'
import { mapGetters } from 'vuex'
import { collectSearchRoutes, filterSearchRoutes, MAX_ROUTE_SUGGESTIONS } from './searchRoutes'

export default {
  name: 'Search',
  components: {
    Icon,
    SettingsSearch,
    SegmentedControl
  },
  props: {
    canSearchSettings: Boolean,
    canSearchAll: Boolean
  },
  setup(props) {
    return { ...useSettingsSearch(props), RecentSearches, resultListId: useId() }
  },
  data() {
    return {
      debouncedQuery: _.debounce(() => {
        if (!this.settingsScope && this.canSearchAll) void this.searchQuery(this.search.trim())
      }, 300),
      searchRequest: 0,
      showAllRoutes: false,
      selectedId: undefined,
      focusRestored: false,
      viewportStyle: null,
      loading: false,
      options: [],
      history: [],
      iconMap: {
        Account: 'nav-key',
        Asset: 'nav-monitors',
        User: 'nav-user',
        UserGroup: 'nav-user-group',
        AssetPermission: 'nav-shield',
        Settings: 'nav-setting'
      },
      historyStore: new ObjectLocalStorage('globalSearchHistory')
    }
  },
  computed: {
    ...mapGetters(['viewRoutes', 'currentViewRoute', 'currentOrg', 'preOrg']),
    showScope() {
      return this.canSearchSettings && this.canSearchAll
    },
    supportedTypes() {
      const types = {
        User: { label: this.$t('UserFilterLabel'), hint: this.$t('GlobalSearch.UserHint') },
        UserGroup: { label: this.$t('UserGroup'), hint: this.$t('GlobalSearch.UserGroupHint') },
        Asset: { label: this.$t('AssetFilterLabel'), hint: this.$t('GlobalSearch.AssetHint') },
        Account: {
          label: this.$t('AccountFilterLabel'),
          hint: this.$t('GlobalSearch.AccountHint')
        },
        AssetPermission: {
          label: this.$t('AssetPermission'),
          hint: this.$t('GlobalSearch.AssetPermissionHint')
        }
      }
      if (this.canSearchSettings) {
        types.Settings = { label: this.$t('Settings'), hint: this.$t('GlobalSearch.SettingsHint') }
      }
      return types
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
      const modifier = this.isMac ? 'Meta' : 'Control'
      return this.canSearchSettings ? `${modifier}+K ${modifier}+/` : `${modifier}+K`
    },
    settingsPagesOnly() {
      return this.settingsScope && this.settings.pagesOnly
    },
    searchLabel() {
      return this.settingsScope ? this.$t('SettingsSearch.Title') : this.$t('GlobalSearchScope')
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
      return collectSearchRoutes(views)
    },
    routeSuggestions() {
      if (this.settingsPagesOnly && !this.search.trim()) return this.routes
      return filterSearchRoutes(this.routes, this.search, Infinity)
    },
    resultGroups() {
      return searchGroups(
        this.settingsPagesOnly ? [] : this.options,
        this.showAllRoutes || this.settingsPagesOnly
          ? this.routeSuggestions
          : this.routeSuggestions.slice(0, MAX_ROUTE_SUGGESTIONS),
        this.settingsPagesOnly ? [] : this.settings.matches,
        this.iconMap,
        this.$t
      )
    },
    resultOptions() {
      if (!this.search.trim() && !this.settingsPagesOnly) {
        return this.history.map((item, index) => ({
          kind: 'history',
          item,
          index,
          id: `${this.resultListId}-${index}`
        }))
      }
      return this.resultGroups.flatMap(({ kind, items }) =>
        items.map((item) => ({ kind, item, id: this.resultId(kind, item) }))
      )
    },
    selectedResult() {
      return this.selectedId && this.resultOptions.find((option) => option.id === this.selectedId)
    },
    isMac() {
      return navigator.platform.toUpperCase().indexOf('MAC') >= 0
    }
  },
  watch: {
    settingsPagesOnly() {
      this.selectedId = undefined
      if (this.isOpen) this.$nextTick(this.focusPanelInput)
    },
    isOpen(open, _, onCleanup) {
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
    selectedResult: {
      flush: 'post',
      handler(result) {
        if (result) document.getElementById(result.id)?.scrollIntoView({ block: 'nearest' })
      }
    },
    canSearchSettings() {
      this.clearSearch()
    },
    canSearchAll(allowed) {
      this.resetRemoteResults()
      this.history = allowed ? this.loadHistory() : []
    }
  },
  mounted() {
    if (this.canSearchAll) this.history = this.loadHistory()
    this.bindKeyboardShortcut()
  },
  beforeUnmount() {
    this.debouncedQuery.cancel()
    this.unbindKeyboardShortcut()
  },
  methods: {
    openPanel(scope = this.defaultScope) {
      if (this.isOpen) {
        this.focusPanelInput()
        return
      }
      this.scope = scope
      this.isOpen = true
    },
    onScopeTab(event) {
      if (!this.isOpen || !this.showScope || event.isComposing || event.keyCode === 229) return
      // Handle Tab before the dialog's focus trap cycles to another control.
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) this.switchScope(this.settingsScope ? 'all' : 'settings')
    },
    switchScope(scope) {
      if (scope === this.scope || !this.canSearchAll || !this.canSearchSettings) return
      this.scope = scope
      this.resetRemoteResults()
      if (!this.settingsScope) void this.searchQuery(this.search.trim())
      this.$nextTick(this.focusPanelInput)
    },
    focusPanelInput() {
      if (this.settingsScope && !this.settingsPagesOnly) this.$refs.settingsPanel?.focus()
      else this.$refs.panelSearchInput?.focus()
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
    },
    resetRemoteResults() {
      this.debouncedQuery.cancel()
      this.showAllRoutes = false
      this.selectedId = undefined
      if (this.$refs?.resultList) this.$refs.resultList.scrollTop = 0
      this.searchRequest++
      this.options = []
      this.loading = false
    },
    clearSearch() {
      this.resetRemoteResults()
      this.search = ''
      if (this.isOpen) this.focusPanelInput()
    },
    queueSearch() {
      this.resetRemoteResults()
      if (!this.settingsScope && this.canSearchAll && this.search.trim()) {
        this.loading = true
        this.debouncedQuery()
      }
    },
    expandRoutes() {
      this.showAllRoutes = true
      this.focusPanelInput()
    },
    resultId(kind, item) {
      // Resource responses can insert rows above an already selected menu or setting.
      return `${this.resultListId}-${kind}-${encodeURIComponent(item.id)}`
    },
    moveSelection(event, step) {
      if (event.isComposing || event.keyCode === 229 || this.$refs.panelSearchInput?.isComposing) {
        return
      }
      if (!this.resultOptions.length) return
      event.preventDefault()
      const next = this.resultOptions.indexOf(this.selectedResult) + step
      // Tab switches scope. Let Down continue past the preview without requiring a mouse.
      if (
        step > 0 &&
        this.selectedResult?.kind === 'route' &&
        this.resultOptions[next]?.kind !== 'route' &&
        !this.settingsPagesOnly &&
        this.routeSuggestions.length > MAX_ROUTE_SUGGESTIONS
      ) {
        this.showAllRoutes = true
      }
      const options = this.resultOptions
      this.selectedId = options[Math.max(0, Math.min(next, options.length - 1))].id
    },
    onEnter(event) {
      if (event.isComposing || event.keyCode === 229 || event.repeat) return
      event.preventDefault()
      if (this.selectedResult) {
        const { kind, item } = this.selectedResult
        return this.selectResult(kind, item, true)
      }
      const first = this.resultGroups[0]
      if (first) this.selectResult(first.kind, first.items[0], true)
    },
    selectResult(kind, item, keyboard) {
      if (kind === 'history') this.applyHistory(item.q)
      else if (kind === 'settings') this.settings.choose(item.source, keyboard)
      else if (kind === 'route') this.navigateRoute(item.source)
      else this.handleSearch(item.source)
    },
    async searchQuery(q) {
      const request = ++this.searchRequest
      if (!q) {
        this.options = []
        this.loading = false
        return
      }
      this.loading = true
      const url = '/api/v1/search/?q=' + encodeURIComponent(q)
      try {
        // Settings temporarily activates the system organization. Search resources
        // in the organization the user will return to when leaving settings.
        const orgId = this.currentOrg?.is_system && this.preOrg?.id
        const res = await this.$axios.get(
          url,
          orgId ? { headers: { 'X-JMS-ORG': orgId } } : undefined
        )
        if (request !== this.searchRequest) return
        const options = _.groupBy(res, 'model_label')
        this.options = Object.keys(options).map((key) => ({
          label: key,
          options: options[key]
        }))
      } catch (error) {
        if (request !== this.searchRequest) return
        console.error('Search error:', error)
        this.options = []
      } finally {
        if (request === this.searchRequest) this.loading = false
      }
    },
    handleSearch(item) {
      const route = {
        name: item.model + 'Detail',
        params: { id: item.id }
      }
      this.addToHistory(this.search)
      this.$router.push(route)
      this.closePanel()
    },
    navigateRoute(route) {
      this.$router.push(route.path)
      this.closePanel()
    },
    loadHistory() {
      const list = this.historyStore.get('list', this.history)
      if (!Array.isArray(list)) return []
      return list
        .filter((item) => typeof item?.q === 'string' && item.q)
        .slice(0, RECENT_SEARCH_LIMIT)
    },
    addToHistory(q) {
      const entry = { q: q }
      const next = [entry, ...this.loadHistory().filter((i) => i.q !== entry.q)].slice(
        0,
        RECENT_SEARCH_LIMIT
      )
      this.historyStore.set('list', next)
      this.history = next
    },
    applyHistory(query) {
      this.search = query
      this.focusPanelInput()
      this.queueSearch()
    },
    clearHistory() {
      this.historyStore.set('list', [])
      this.selectedId = undefined
      this.history = []
      this.focusPanelInput()
    },
    bindKeyboardShortcut() {
      document.addEventListener('keydown', this.handleKeyboardShortcut)
    },
    unbindKeyboardShortcut() {
      document.removeEventListener('keydown', this.handleKeyboardShortcut)
    },
    handleKeyboardShortcut(event) {
      const modifier = this.isMac
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey
      const settingsKey = this.canSearchSettings && ['/', '／'].includes(event.key)
      if (
        !modifier ||
        event.altKey ||
        event.shiftKey ||
        (!settingsKey && event.key.toLowerCase() !== 'k') ||
        !canUseSearchShortcut(event) ||
        !isVisible(this.$refs.trigger)
      ) {
        return
      }
      event.preventDefault()
      this.openPanel(settingsKey ? 'settings' : this.defaultScope)
    }
  }
}
</script>

<style lang="scss" scoped>
.global-search {
  position: relative;
  display: flex;
  align-items: center;
  width: 220px;
  height: 40px;
  padding: 5px 0;
  min-width: 220px;
  margin-right: 5px;

  .search-trigger {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--nav-control-radius);
    background-color: rgba(255, 255, 255, 0.08);
    color: #fff;
    font: inherit;
    font-size: 12px;
    line-height: 1;
    text-align: start;
    cursor: pointer;
    transition: background-color 0.2s ease;

    &.focus-restored:focus {
      outline: 0;
    }

    &:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }

    &:hover {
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
      opacity: 0.7;
    }

    .search-shortcut {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      color: rgba(255, 255, 255, 0.6);
      font-size: 10px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-weight: 500;
      user-select: none;
      pointer-events: none;
      line-height: 1;

      kbd {
        display: grid;
        place-items: center;
        min-width: 16px;
        height: 16px;
        padding: 0 3px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.1);
        color: inherit;
        font: inherit;
      }
    }
  }
}

@media screen and (max-width: 992px) {
  .global-search {
    width: 36px;
    min-width: 36px;
    margin-right: 0;

    .search-trigger {
      justify-content: center;
      padding: 0 10px;

      .search-trigger-label,
      .search-shortcut {
        display: none;
      }
    }
  }
}
</style>

<style lang="scss">
.el-overlay-dialog .search-modal.el-dialog {
  --el-dialog-padding-primary: 0;
  --search-viewport-height: 100vh;
  // Leave room for the controls and a result when the keyboard opens in landscape.
  --search-gap-limit: max(4px, (var(--search-viewport-height) - 140px) / 4);
  --search-gap-top: min(
    var(--search-gap-limit),
    clamp(24px, var(--search-viewport-height) * 0.12, 96px)
  );
  --search-gap-bottom: min(var(--search-gap-limit), 24px);
  --search-control-gap: min(var(--search-gap-limit), 12px);

  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: calc(
    var(--search-viewport-height) - var(--search-gap-top) - var(--search-gap-bottom)
  );
  margin: calc(var(--search-viewport-top, 0px) + var(--search-gap-top)) auto 0;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: 8px;
  box-shadow:
    0 18px 48px rgba(31, 41, 51, 0.18),
    0 4px 12px rgba(31, 41, 51, 0.08);
  overflow: hidden;
  background: var(--search-bg);
}

.search-modal-overlay {
  background: rgba(31, 41, 51, 0.32);
  overflow-y: auto;

  .el-overlay-dialog {
    display: flex;
    align-items: flex-start;
    padding-inline: 16px;
    box-sizing: border-box;
    overflow-y: auto;
  }
}

.search-modal-header {
  display: none;
}

.search-modal {
  --search-bg: var(--el-color-white, #fff);
  --search-field-inset: clamp(12px, 3vw, 16px);
  --search-inset: calc(var(--search-field-inset) + 8px);
  --search-hover-bg: var(--el-color-primary-light-9);

  html.dark & {
    --search-bg: var(--el-bg-color);
    --search-hover-bg: var(--el-color-primary-light-7);
  }

  .search-modal-body {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .search-scope {
    display: flex;
    flex: none;
    padding: var(--search-control-gap) var(--search-field-inset) 2px;
    padding-inline-end: 60px;

    .segmented-control {
      --el-segmented-item-hover-color: var(--el-segmented-color);

      .el-segmented__item {
        font-weight: 400;
      }
    }
  }

  .settings-pages-hint {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px var(--search-inset);
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.5;

    .el-link {
      flex: none;
      font-size: inherit;
    }
  }

  .search-scope-hint {
    flex: none;
    padding: min(10px, var(--search-control-gap)) var(--search-inset);
    border-top: 1px solid var(--panel-border-color, var(--el-border-color));
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 20px;

    kbd {
      display: inline-block;
      padding: 0 4px;
      border: 1px solid var(--el-border-color);
      border-radius: 3px;
      background: var(--el-fill-color-light);
      color: var(--el-text-color-regular);
      font: inherit;
      font-size: 11px;
      line-height: 14px;
    }
  }

  .search-modal-content {
    display: flex;
    flex-direction: column;
    min-height: 0;
    max-height: 560px;
    overflow: hidden;
  }

  .search-input-wrapper {
    display: flex;
    flex: none;
    padding: var(--search-control-gap) var(--search-field-inset) 4px;
  }

  .search-panel-input {
    --el-input-height: 32px;
    --el-input-border-radius: var(--list-corner-radius, 4px);
    --el-input-bg-color: var(--search-bg);
    --jms-input-padding-inline: 8px;

    &:has(.search-clear) {
      --jms-input-padding-inline-end: 0;
    }

    .el-input__inner {
      text-overflow: ellipsis;
      font-size: 14px;
      color: var(--color-text-primary);

      &::placeholder {
        font-size: inherit;
        color: var(--el-text-color-placeholder);
      }
    }

    .el-input__prefix-inner > :last-child {
      margin-right: 10px;
    }

    .el-input__icon,
    .svg-icon {
      width: 17px;
      font-size: 16px;
      color: var(--el-text-color-placeholder);
    }
  }

  .search-clear,
  .search-dismiss {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    background: transparent;
    color: var(--el-text-color-secondary);
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
  }

  .search-clear {
    flex: none;
    height: var(--el-input-inner-height);
    font-size: 16px;

    &:hover,
    &:focus-visible {
      color: var(--el-color-danger);
    }
  }

  // Without the scope selector the close button shares the input row.
  .search-dismiss:first-child ~ .search-modal-content .search-input-wrapper {
    padding-inline-end: 60px;
  }

  .search-dismiss {
    position: absolute;
    inset-block-start: var(--search-control-gap);
    inset-inline-end: var(--search-field-inset);
    font-size: 18px;

    &:hover {
      background: var(--el-fill-color-light);
      color: var(--el-text-color-regular);
    }
  }

  .search-start,
  .search-results {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-color: var(--el-border-color-darker) transparent;
    scrollbar-width: thin;
  }

  .search-results {
    padding: 8px 0 var(--search-control-gap);

    // Settings tracks pointer selection itself. Keep keyboard selection on a single row.
    &.global-results:not(:has([aria-selected='true'])) .item:hover,
    .item[aria-selected='true'] {
      background: var(--search-hover-bg);

      .go {
        visibility: visible;
      }
    }
  }

  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 30px;
    padding: 6px 20px 4px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    font-weight: 600;

    .search-more {
      padding: 2px 0;
      color: var(--el-text-color-secondary);
      font-size: 12px;

      &:hover {
        color: var(--color-primary);

        .search-more-label {
          text-decoration: underline;
          text-underline-offset: 2px;
        }
      }
    }
  }

  .list {
    margin: 0;
    padding: 0 0 4px;
    list-style: none;

    .item {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 42px;
      margin: 2px 10px;
      padding: 6px 10px;
      padding-inline-end: calc(var(--search-inset) - 10px);
      border-radius: 5px;
      cursor: pointer;
      transition: background-color 0.15s ease;

      &:where(button) {
        box-sizing: border-box;
        width: calc(100% - 20px);
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: start;
      }

      &:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: -2px;
      }

      .icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 17px;
        color: var(--color-primary);
        font-size: 14px;
      }

      .label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        color: var(--color-text-primary);
        font-size: 13px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      &:has(.setting-path) {
        display: grid;
        grid-template-columns: 17px minmax(0, 1fr) auto;
        row-gap: 3px;

        .go {
          grid-column: 3;
          grid-row: 1 / span 2;
        }
      }

      .setting-path {
        grid-column: 2;
        color: var(--el-text-color-secondary);
        font-size: 12px;
        overflow-wrap: anywhere;
      }

      .sub {
        flex: 0 1 38%;
        min-width: 0;
        overflow: hidden;
        color: var(--el-text-color-secondary);
        font-size: 12px;
        text-align: right;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .go {
        flex: 0 0 auto;
        visibility: hidden;
        color: var(--el-text-color-placeholder);
        font-size: 13px;
      }
    }
  }

  .loading,
  .empty {
    padding: 28px 20px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    text-align: center;
  }

  .supported-types {
    display: grid;
    gap: 14px;
    padding: 18px var(--search-inset) 20px;

    .types-title {
      color: var(--el-text-color-secondary);
      font-size: 12px;
      font-weight: 600;
    }

    .types-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px clamp(8px, 3vw, 24px);
      margin: 0;
    }

    .type-item {
      overflow-wrap: anywhere;

      dt {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--el-text-color-regular);
        font-size: 13px;
        line-height: 20px;
      }

      dd {
        margin: 2px 0 0 23px;
        color: var(--el-text-color-secondary);
        font-size: 12px;
        line-height: 18px;
      }

      .type-icon {
        flex: none;
        color: var(--el-color-primary);
        font-size: 17px;
      }
    }
  }
}

@media (max-width: 600px), (max-height: 480px) {
  .el-overlay-dialog .search-modal.el-dialog {
    --search-gap-top: min(var(--search-gap-limit), 16px);
    --search-gap-bottom: var(--search-gap-top);
  }
}

@media screen and (max-width: 600px) {
  .search-modal-overlay .el-overlay-dialog {
    padding-inline: 12px;
  }

  .search-modal .search-modal-content {
    max-height: none;
  }

  .search-modal .list .item:has(.sub) {
    display: grid;
    grid-template-columns: 17px minmax(0, 1fr) auto;
    row-gap: 2px;

    .sub {
      grid-column: 2;
      text-align: start;
    }

    .go {
      grid-column: 3;
      grid-row: 1 / span 2;
    }
  }
}
</style>
