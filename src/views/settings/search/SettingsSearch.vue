<template>
  <div class="search-modal-content">
    <div class="search-input-wrapper">
      <el-input
        ref="input"
        v-model="query"
        :aria-label="t('SettingsSearch.Title')"
        :placeholder="placeholder"
        autocomplete="off"
        class="search-panel-input jms-input-spacing"
        container-role="combobox"
        aria-autocomplete="list"
        :aria-expanded="optionCount > 0"
        :aria-controls="optionCount ? listId : undefined"
        :aria-activedescendant="selectedId"
        @keydown="onKeydown"
      >
        <template #prefix><svg-icon icon-class="search" /></template>
      </el-input>
      <button
        v-if="query"
        type="button"
        class="search-clear"
        :aria-label="t('Clear')"
        :aria-description="t('SettingsSearch.Clear')"
        @mousedown.prevent
        @click="setQuery('')"
      >
        <el-icon aria-hidden="true"><CircleClose /></el-icon>
      </button>
    </div>
    <div v-if="!results.length" class="search-start">
      <RecentSearches
        v-if="showHistory"
        v-model:selected="selected"
        :items="recentQueries"
        :list-id="listId"
        @choose="setQuery"
        @clear="clearRecentQueries"
      />
      <div class="search-status" role="status" aria-live="polite" aria-atomic="true">
        <div v-if="loading" class="loading">{{ t('SettingsSearch.Loading') }}</div>
        <div v-else-if="failed" class="empty">
          {{ t('SettingsSearch.Failed') }}
          <button type="button" class="text-action" @click="emit('retry')">{{ t('Retry') }}</button>
        </div>
        <ul v-else-if="!query.trim()" class="search-help">
          <li>
            <svg-icon icon-class="nav-grid" aria-hidden="true" />
            <span>{{ t('SettingsSearch.ScopeHint') }}</span>
          </li>
          <li>
            <svg-icon icon-class="list-filter" aria-hidden="true" />
            <span>{{ t('SettingsSearch.KeywordsHint') }}</span>
          </li>
          <li>
            <svg-icon icon-class="nav-map-pin" aria-hidden="true" />
            <span>{{ t('SettingsSearch.LocateHint') }}</span>
          </li>
        </ul>
        <div v-else class="empty">
          {{ t('SettingsSearch.NoMatches') }}
        </div>
      </div>
    </div>
    <div
      v-else
      :id="listId"
      ref="list"
      role="listbox"
      :aria-label="t('SettingsSearch.Title')"
      :aria-description="t('SettingsSearch.Count', { total: results.length }, results.length)"
      class="search-results settings-results"
    >
      <div v-for="group in groups" :key="group.route" role="group" :aria-label="group.menu.title">
        <div class="section-title" aria-hidden="true">{{ group.menu.title }}</div>
        <ul class="list" role="presentation">
          <li
            v-for="{ entry, title, path, reason, index } in group.items"
            :id="listId + '-' + index"
            :key="entry.id"
            class="item"
            role="option"
            :aria-selected="selected === index"
            @mousemove="selected = index"
            @click="emit('choose', entry, false)"
          >
            <div class="result-content">
              <span v-if="entry.service" class="result-icon" aria-hidden="true">
                <img :src="entry.service.logo" width="16" height="16" alt="" />
              </span>
              <Icon v-else :icon="group.menu.icon" class="result-icon" aria-hidden="true" />
              <div class="result-title">
                <span><Highlight :text="title" /></span>
                <span v-if="entry.service?.enabled === false" class="result-type is-inactive">
                  {{ t('AuthIntegrations.Disabled') }}
                </span>
                <span v-else class="result-type">{{ types[entry.type] }}</span>
              </div>
              <div v-if="path" class="result-path"><Highlight :text="path" /></div>
              <div v-if="reason"><Highlight :text="reason" /></div>
              <div v-if="entry.condition" class="result-condition">
                <Highlight :text="entry.condition" />
              </div>
            </div>
            <el-icon class="go" aria-hidden="true"><ArrowRight /></el-icon>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, h, nextTick, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import { escapeRegExp, groupBy } from 'lodash-es'
import Icon from '@/components/Widgets/Icon/index.vue'
import RecentSearches from '@/layout/components/NavHeader/RecentSearches.vue'
import { clearHistory, getHistory } from './history.js'
import { searchTerms } from './match.js'

const props = defineProps({
  matches: { type: Array, required: true },
  loading: Boolean,
  failed: Boolean,
  visible: Boolean,
  restoreId: String
})
const emit = defineEmits(['choose', 'retry'])
const query = defineModel('query', { type: String, required: true })
defineExpose({ focus: () => input.value?.focus() })

const store = useStore()
const { t, locale } = useI18n()
const input = ref()
const placeholder = ref(t('SettingsSearch.Placeholder'))
const list = ref()
const listId = useId()
const userId = computed(() => store.getters.currentUser?.id)
const recentQueries = shallowRef([])
const selected = ref(-1)

// Keep the best match first and use the displayed order for keyboard navigation.
const groups = computed(() => {
  const byMenu = groupBy(props.matches, ({ entry }) => entry.route)
  let index = 0
  return Object.entries(byMenu).map(([route, items]) => ({
    route,
    menu: items[0].entry.menu,
    items: items.map((item) => ({ ...item, index: index++ }))
  }))
})
const results = computed(() => groups.value.flatMap((group) => group.items))
const showHistory = computed(
  () => !props.loading && !props.failed && !query.value.trim() && recentQueries.value.length > 0
)
const optionCount = computed(() =>
  showHistory.value ? recentQueries.value.length : results.value.length
)
const selectedId = computed(() =>
  selected.value >= 0 && selected.value < optionCount.value
    ? listId + '-' + selected.value
    : undefined
)
const types = computed(() => ({
  page: t('SettingsSearch.Page'),
  tab: t('SettingsSearch.Tab'),
  section: t('SettingsSearch.Section'),
  card: t('SettingsSearch.Card'),
  field: t('SettingsSearch.Field')
}))

// Render literal text nodes, including for searches containing HTML or regular expression syntax.
const highlightPattern = computed(() => {
  const words = searchTerms(query.value).sort((a, b) => b.length - a.length)
  return new RegExp('(' + words.map(escapeRegExp).join('|') + ')', 'gi')
})

function Highlight({ text }) {
  return text.split(highlightPattern.value).map((part, i) => (i % 2 ? h('mark', part) : part))
}

// Focused inputs clip long placeholders mid-word. Prefer the full hint whenever it fits.
watch([input, locale], ([field], _, onCleanup) => {
  const element = field?.input
  if (!element) return
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return
  const observer = new ResizeObserver(([{ contentRect }]) => {
    const style = getComputedStyle(element, '::placeholder')
    context.font = `${style.fontSize} ${style.fontFamily}`
    const fits = (text) => context.measureText(text).width <= contentRect.width
    placeholder.value =
      [t('SettingsSearch.Placeholder'), t('SettingsSearch.Title')].find(fits) || t('Search')
  })
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      selected.value = -1
      recentQueries.value = getHistory(userId.value)
    }
  },
  { immediate: true }
)
watch(
  results,
  (items) => {
    selected.value = props.restoreId
      ? items.findIndex(({ entry }) => entry.id === props.restoreId)
      : -1
    nextTick(scrollToSelection)
  },
  { immediate: true }
)

function setQuery(text) {
  query.value = text
  input.value?.focus()
}

function clearRecentQueries() {
  clearHistory(userId.value)
  recentQueries.value = []
  input.value?.focus()
}

watch(query, () => {
  selected.value = -1
  if (list.value) list.value.scrollTop = 0
})

function scrollToSelection() {
  if (!selectedId.value) return
  document.getElementById(selectedId.value)?.scrollIntoView({ block: 'nearest' })
}

function onKeydown(event) {
  if (event.isComposing || event.keyCode === 229 || input.value?.isComposing) return
  if (!['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return
  event.preventDefault()
  if (!optionCount.value) return
  if (event.key === 'Enter') {
    if (event.repeat) return
    if (showHistory.value) {
      if (selected.value >= 0) setQuery(recentQueries.value[selected.value])
    } else {
      emit('choose', results.value[Math.max(0, selected.value)].entry, true)
    }
    return
  }
  const next = selected.value + (event.key === 'ArrowDown' ? 1 : -1)
  selected.value = Math.max(0, Math.min(next, optionCount.value - 1))
  nextTick(scrollToSelection)
}
</script>

<style lang="scss" scoped>
// Widen the focus ring without moving the text or surrounding controls.
:global(.app-main .settings-search-focus:focus) {
  padding-inline: 8px;
  margin-inline: -8px;
  border-radius: var(--list-corner-radius, 4px);
}

.search-modal .search-modal-content {
  // Leave room for the shared overlay padding and both dialog borders.
  max-height: min(600px, calc(100dvh - clamp(24px, 12vh, 96px) - 26px - var(--scope-height, 0px)));

  @media (max-width: 600px) {
    max-height: calc(100dvh - 34px - var(--scope-height, 0px));
  }

  .text-action {
    border: none;
    background: transparent;
    color: var(--el-color-primary);
    font-size: 12px;
  }

  button {
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
    }
  }

  .text-action:hover {
    text-decoration: underline;
  }

  .search-help {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 21px var(--search-inset) 23px;
    list-style: none;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 22px;
    text-align: left;
    overflow-wrap: anywhere;

    li {
      display: grid;
      grid-template-columns: 17px minmax(0, 1fr);
      gap: 10px;
    }

    .svg-icon {
      justify-self: center;
      margin-top: 3px;
      color: var(--color-primary);
      font-size: 16px;
    }
  }

  .loading,
  .empty {
    padding: 32px var(--search-inset);
    line-height: 20px;
  }

  .settings-results {
    .section-title {
      padding-inline: var(--search-inset);
    }

    .item {
      padding-inline: calc(var(--search-inset) - 10px);

      &:first-child {
        scroll-margin-top: 32px;
      }

      .go {
        visibility: hidden;
      }

      &[aria-selected='true'] .go {
        visibility: visible;
      }
    }

    // A stationary pointer should not highlight a second row during keyboard navigation.
    .item[aria-selected='false']:hover {
      background: transparent;
    }

    .result-content {
      flex: 1;
      min-width: 0;
      display: grid;
      grid-template-columns: 17px minmax(0, 1fr);
      gap: 2px 10px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-text-color-regular);
      overflow-wrap: anywhere;

      > div {
        grid-column: 2;
      }
    }

    .result-icon {
      display: grid;
      place-items: center;
      height: 1lh;
      font-size: 14px;
      color: var(--color-primary);
    }

    .result-title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px 8px;
      font-size: 14px;
      font-weight: 400;
      color: var(--el-text-color-primary);

      :deep(mark) {
        font-weight: inherit;
      }
    }

    .result-path,
    .result-condition {
      color: var(--el-text-color-secondary);
    }

    .result-type {
      padding: 0 5px;
      font-size: 11px;
      font-weight: 400;
      border-radius: 4px;
      background: var(--el-fill-color);
      color: var(--el-text-color-regular);

      &.is-inactive {
        background: var(--el-fill-color-light);
      }
    }

    :deep(mark) {
      background: transparent;
      color: color-mix(in srgb, var(--el-color-primary) 75%, var(--el-text-color-primary));
      font-weight: 500;
    }
  }
}

@media (max-height: 480px) {
  .search-modal .search-modal-content {
    .search-help,
    .loading,
    .empty {
      padding-block: 12px;
    }

    .search-help {
      gap: 6px;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  :global(.settings-search-overlay),
  :global(.settings-search-overlay .el-dialog) {
    animation: none !important;
    transition: none !important;
  }
}
</style>
