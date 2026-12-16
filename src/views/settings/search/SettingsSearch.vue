<template>
  <el-tooltip
    :content="t('SettingsSearch.Title')"
    :disabled="!collapsed || visible"
    :trigger="['hover', 'focus']"
    :trigger-keys="[]"
    placement="right"
  >
    <button
      ref="trigger"
      class="settings-search-trigger"
      :class="{ collapsed, 'is-pointer': pointerInteraction }"
      type="button"
      aria-haspopup="dialog"
      :aria-label="t('SettingsSearch.Title')"
      :aria-expanded="visible"
      @click="open"
    >
      <svg-icon icon-class="search" aria-hidden="true" />
      <span v-if="!collapsed">{{ t('SettingsSearch.Title') }}</span>
    </button>
  </el-tooltip>
  <el-dialog
    v-model="visible"
    :title="t('SettingsSearch.Title')"
    append-to-body
    destroy-on-close
    :show-close="false"
    class="search-modal"
    header-class="search-modal-header"
    modal-class="search-modal-overlay settings-search-overlay"
    width="min(640px, calc(100vw - 32px))"
    @focus.self="input?.focus()"
    @close="visible = false"
    @closed="afterClose"
  >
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
          :aria-expanded="results.length > 0"
          :aria-controls="results.length ? listId : undefined"
          :aria-activedescendant="results.length ? listId + '-' + selected : undefined"
          @keydown="onKeydown"
        >
          <template #prefix><svg-icon icon-class="search" /></template>
        </el-input>
        <button
          v-if="query"
          type="button"
          class="text-action"
          :aria-label="t('SettingsSearch.Clear')"
          @click="clearQuery"
        >
          {{ t('Clear') }}
        </button>
        <button
          type="button"
          class="search-dismiss"
          :aria-label="t('Close')"
          @click="visible = false"
        >
          Esc
        </button>
      </div>
      <div class="search-status" role="status" aria-live="polite" aria-atomic="true">
        <div v-if="loading" class="loading">{{ t('SettingsSearch.Loading') }}</div>
        <div v-else-if="failed" class="empty">
          {{ t('SettingsSearch.Failed') }}
          <button type="button" class="text-action" @click="load()">{{ t('Retry') }}</button>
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
        <div v-else-if="!results.length" class="empty">
          {{ t('SettingsSearch.NoMatches') }}
          <button type="button" class="text-action" @click="clearQuery">
            {{ t('SettingsSearch.Clear') }}
          </button>
        </div>
        <div v-else class="section-title">
          {{ t('SettingsSearch.Count', { total: results.length }, results.length) }}
        </div>
      </div>
      <ul
        v-if="results.length"
        :id="listId"
        ref="list"
        role="listbox"
        :aria-label="t('SettingsSearch.Title')"
        class="search-results settings-results"
      >
        <li
          v-for="({ entry, path, reason }, index) in results"
          :id="listId + '-' + index"
          :key="entry.id"
          role="option"
          :aria-selected="selected === index"
          @click="choose(entry, false)"
        >
          <div>
            <div class="result-title">
              <span><Highlight :text="entry.title" /></span>
              <span class="result-type">{{ types[entry.type] }}</span>
            </div>
            <div><Highlight :text="path" /></div>
            <div v-if="reason"><Highlight :text="reason" /></div>
          </div>
          <el-icon aria-hidden="true"><ArrowRight /></el-icon>
        </li>
      </ul>
    </div>
  </el-dialog>
</template>

<script setup>
import { computed, h, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import { escapeRegExp } from 'lodash-es'
import inputModality from '@/components/Settings/inputModality'
import { message } from '@/utils/vue/message'
import { loadSettingsIndex } from './index.js'
import { matchSettings } from './match.js'
import { cancelSettingsNavigation, navigateToSetting } from './navigate.js'

defineOptions({ mixins: [inputModality] })
defineProps({ collapsed: Boolean })

const store = useStore()
const { t, locale } = useI18n()
const trigger = ref()
const input = ref()
const placeholder = ref(t('SettingsSearch.Placeholder'))
const list = ref()
const listId = useId()
const visible = ref(false)
const query = ref('')
const loading = ref(false)
const failed = ref(false)
const entries = shallowRef([])
const selected = ref(0)
let request = 0
let pending = null
let resume = null

const results = computed(() => matchSettings(entries.value, query.value))
const types = computed(() => ({
  page: t('SettingsSearch.Page'),
  tab: t('SettingsSearch.Tab'),
  section: t('SettingsSearch.Section'),
  card: t('SettingsSearch.Card'),
  field: t('SettingsSearch.Field')
}))

// Render literal text nodes, including for searches containing HTML or regular expression syntax.
const highlightPattern = computed(() => {
  const words = query.value
    .trim()
    .split(/\s+/)
    .sort((a, b) => b.length - a.length)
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

function open() {
  cancelSettingsNavigation()
  visible.value = true
  query.value = resume?.query || ''
  load()
}

async function load() {
  const current = ++request
  loading.value = true
  failed.value = false
  entries.value = []
  input.value?.focus()
  try {
    const index = await loadSettingsIndex()
    if (!visible.value || request !== current) return
    entries.value = index
    selected.value =
      resume && resume.query === query.value
        ? Math.max(
            0,
            results.value.findIndex(({ entry }) => entry.id === resume.id)
          )
        : 0
    resume = null
    nextTick(scrollToSelection)
  } catch (error) {
    if (!visible.value || request !== current) return
    if (error?.response?.status === 403) {
      visible.value = false
      message.warning(t('SettingsSearch.Unavailable'))
      return
    }
    failed.value = true
  } finally {
    if (request === current) loading.value = false
  }
}

watch(
  [
    locale,
    () => store.getters.currentOrgPerms,
    () => store.getters.hasValidLicense,
    () => store.getters.publicSettings,
    () => store.getters.currentViewRoute
  ],
  () => {
    if (visible.value) load()
  }
)
watch(
  () => store.getters.currentUser?.id,
  () => {
    cancelSettingsNavigation()
    request++
    query.value = ''
    pending = resume = null
    visible.value = false
  }
)
onBeforeUnmount(() => request++)

function clearQuery() {
  query.value = ''
  input.value?.focus()
}

watch(query, () => {
  selected.value = 0
  if (list.value) list.value.scrollTop = 0
})

function scrollToSelection() {
  list.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' })
}

function onKeydown(event) {
  if (event.isComposing || event.keyCode === 229 || input.value?.isComposing) return
  if (!['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return
  event.preventDefault()
  if (!results.value.length) return
  if (event.key === 'Enter') {
    if (!event.repeat) choose(results.value[selected.value].entry, true)
    return
  }
  const next = selected.value + (event.key === 'ArrowDown' ? 1 : -1)
  selected.value = Math.max(0, Math.min(next, results.value.length - 1))
  scrollToSelection()
}

function choose(entry, keyboard) {
  if (!visible.value) return
  pending = { entry, keyboard, query: query.value }
  visible.value = false
}

// Wait for Element Plus to release the dialog's focus trap before focusing the target.
async function afterClose() {
  const current = ++request
  const selection = pending
  pending = resume = null
  entries.value = []
  query.value = ''
  if (!selection) {
    trigger.value?.focus({ preventScroll: true })
    return
  }
  if (store.getters.isMobile) store.dispatch('app/closeSideBar', { withoutAnimation: false })
  const previous = { id: selection.entry.id, query: selection.query }
  try {
    const result = await navigateToSetting(selection.entry, selection.keyboard)
    if (current === request && result === 'blocked') resume = previous
  } catch {
    // The metadata refresh on selection can fail too. Never navigate on stale permissions.
    if (current !== request) return
    resume = previous
    query.value = previous.query
    failed.value = true
    visible.value = true
  }
}
</script>

<style lang="scss" scoped>
.settings-search-trigger {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--menu-icon-gap, 8px);
  min-height: 34px;
  margin: 8px 10px 4px;
  padding: 6px 10px;
  border-radius: 5px;
  border: 1px solid var(--menu-border, var(--el-border-color));
  color: color-mix(in srgb, var(--menu-text) 70%, var(--menu-bg));
  background: transparent;
  text-align: start;
  font-size: 12px;
  cursor: pointer;

  .svg-icon {
    flex: none;
    width: var(--menu-icon-size, 14px);
    height: var(--menu-icon-size, 14px);
  }

  &.collapsed {
    justify-content: center;
    padding-inline: 0;
    border: 0;
  }

  &:hover {
    color: var(--menu-text-active);
    border-color: currentColor;
  }

  &:focus-visible {
    outline: 2px solid var(--menu-text-active);
  }

  &.is-pointer:focus {
    outline: none;
  }
}

.search-modal .search-modal-content {
  --search-inset: clamp(16px, 4vw, 24px);

  // Leave room for the shared overlay padding and both dialog borders.
  max-height: min(600px, calc(100dvh - clamp(24px, 12vh, 96px) - 26px));

  @media (max-width: 600px) {
    max-height: calc(100dvh - 34px);
  }

  .search-input-wrapper {
    min-height: 66px;
    padding-inline: var(--search-inset);

    :deep(.el-input__inner) {
      font-size: 13px;
      text-overflow: ellipsis;
    }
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

  .search-status:has(.search-help) {
    overflow-y: auto;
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

  .section-title {
    padding: 10px var(--search-inset) 8px;
    line-height: 20px;
  }

  .settings-results {
    margin: 0;
    padding: 0 10px 10px;
    list-style: none;
    overscroll-behavior: contain;

    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px calc(var(--search-inset) - 10px);
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-text-color-regular);
      overflow-wrap: anywhere;
      cursor: pointer;

      + li {
        margin-top: 4px;
      }

      > .el-icon {
        flex: none;
        visibility: hidden;
        font-size: 14px;
      }

      &[aria-selected='true'] > .el-icon,
      &:hover > .el-icon {
        visibility: visible;
      }
    }

    .result-title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px 8px;
      margin-bottom: 4px;
      font-size: 14px;
      color: var(--el-text-color-primary);
    }

    .result-type {
      padding: 0 5px;
      font-size: 11px;
      border-radius: 4px;
      background: var(--el-fill-color);
      color: var(--el-text-color-regular);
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
    .search-input-wrapper {
      min-height: 56px;
    }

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
