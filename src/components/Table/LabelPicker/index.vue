<template>
  <div
    class="label-filter"
    :class="{ 'label-filter--binding': binding }"
    @keydown.up.stop="moveFocus($event, -1)"
    @keydown.down.stop="moveFocus($event, 1)"
    @keydown.left="keepCaret"
    @keydown.right="keepCaret"
  >
    <div class="label-filter__toolbar">
      <el-input
        ref="searchInput"
        v-model="query"
        class="label-filter__search"
        :placeholder="searchFocused ? $t('LabelFilterSearch') : $t('Search')"
        :aria-label="$t('LabelFilterSearch')"
        clearable
        @focus="onSearchFocus"
        @blur="searchFocused = false"
        @keydown.enter.stop="selectMatch"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <slot name="search-action" />
    </div>
    <div
      ref="list"
      v-loading="loading && !groups.length"
      class="label-filter__list"
      :aria-busy="loading"
      :class="{ 'using-keyboard': usingKeyboard }"
      @focusin="$emit('list-focus')"
      @pointermove="usingKeyboard = false"
      @keydown="usingKeyboard = true"
      @scroll.passive="loadMore"
    >
      <div
        v-for="group in groups"
        :key="group.id"
        class="label-filter__group"
        :class="{ 'is-inline': group.inline }"
      >
        <template v-for="option in group.options" :key="option.id">
          <el-checkbox
            v-if="binding"
            class="label-filter__option"
            :aria-label="option.title"
            :model-value="option.checked"
            @click.capture="preserveTextSelection"
            @change="toggle(option)"
            @keydown.enter.stop.prevent="toggle(option)"
          >
            <ILabel class="label-filter__pill" :label="option.label" tooltip-placement="top" />
          </el-checkbox>
          <button
            v-else
            v-button-tooltip="optionHint(option)"
            type="button"
            class="label-filter__option"
            :class="{ 'is-key': option.group, 'is-checked': option.checked }"
            :aria-label="option.title"
            :aria-pressed="option.checked"
            :disabled="pendingGroups.has(option.label.name)"
            @click="toggleSearch($event, group, option)"
          >
            <ILabel
              v-if="option.group"
              class="label-filter__pill label-filter__key"
              :show-tooltip="false"
              :label="{ name: option.label.name }"
              :value-placeholder="option.allValuesText"
            />
            <ILabel v-else :show-tooltip="false" class="label-filter__pill" :label="option.label" />
            <svg-icon
              v-if="option.checked"
              class="label-filter__check filter-option-icon"
              icon-class="tree-check"
              aria-hidden="true"
            />
          </button>
        </template>
      </div>
      <div v-if="!groups.length" class="label-filter__empty">
        <template v-if="!loading">
          <span role="status">{{ $t('NoData') }}</span>
          <LabelListLink v-if="!binding && complete && !labels.length" @visit="visitList" />
        </template>
      </div>
    </div>
  </div>
</template>

<script>
import {
  focusDropdownSearch,
  keepDropdownFocus,
  moveDropdownFocus
} from '@/utils/vue/dropdownSearch'
import ILabel from '@/components/Widgets/ILabel'
import { labelHint } from '@/components/Widgets/ILabel/labelHint'
import {
  clearLabelPage,
  getLabelPage,
  labelOptions,
  resolveLabelGroups,
  LABEL_FOCUSABLE
} from '../labelSelector'
import { searchScope } from '../searchScope'
import LabelListLink from './LabelListLink.vue'

export default {
  name: 'LabelPicker',
  components: { ILabel, LabelListLink },
  emits: ['toggle', 'list-focus'],
  props: {
    selected: { type: Array, required: true },
    visible: Boolean,
    binding: Boolean,
    pendingGroups: { type: Set, default: () => new Set() }
  },
  data() {
    return {
      query: '',
      searchFocused: false,
      usingKeyboard: false,
      labels: [],
      multipleByName: new Map(),
      pinned: this.binding ? [...this.selected] : [],
      loading: false,
      complete: false,
      nextOffset: null
    }
  },
  computed: {
    cacheKey() {
      return searchScope(this.$route, this.$store.getters)
    },
    groups() {
      return labelOptions({
        labels: this.binding ? [...this.pinned, ...this.labels] : this.labels,
        selected: this.selected,
        multipleByName: this.multipleByName,
        query: this.query,
        binding: this.binding,
        t: this.$t
      })
    }
  },
  watch: {
    visible(value) {
      if (value) return this.showLabels()
      this.cancelSearch()
      this.query = ''
    },
    selected() {
      if (this.visible && !this.binding && this.usingKeyboard) keepDropdownFocus(this.$refs.list)
    },
    query() {
      if (!this.visible) return
      if (this.$refs.list) this.$refs.list.scrollTop = 0
      if (this.complete) return
      this.cancelSearch()
      this.nextOffset = null
      this.loading = true
      this.searchTimer = setTimeout(() => this.fetchLabels(), 250)
    },
    cacheKey() {
      this.cancelSearch()
      this.labels = []
      this.multipleByName.clear()
      this.pinned = []
      this.complete = false
      if (this.visible) return this.fetchLabels()
    }
  },
  mounted() {
    if (this.visible) return this.showLabels()
  },
  beforeUnmount() {
    this.cancelSearch()
    window.removeEventListener('focus', this.refresh)
  },
  methods: {
    onSearchFocus() {
      this.searchFocused = true
      this.$emit('list-focus')
    },
    optionHint(option) {
      return labelHint(this.$t, option.label.name, option.group ? null : option.label.value)
    },
    keepCaret(event) {
      if (event.target.matches('input[type="text"]') && (this.query || event.isComposing)) {
        event.stopPropagation()
      }
    },
    preserveTextSelection(event) {
      // A drag ending on a <label> can also activate its checkbox.
      if (!event.detail || event.target.closest('.el-checkbox__input')) return
      const row = event.currentTarget
      const selection = row.ownerDocument.getSelection()
      if (selection && !selection.isCollapsed && row.contains(selection.anchorNode)) {
        event.preventDefault()
      }
    },
    toggleSearch(event, group, option) {
      // A single pill supports both a name selection and an exact value.
      // Clicking an already selected row always removes the active filter.
      if (
        group.inline &&
        (group.key.checked || (!option.checked && event.target.closest('.label-key')))
      ) {
        this.toggle(group.key)
      } else {
        this.toggle(option)
      }
    },
    toggle(option) {
      if (this.pendingGroups.has(option.label.name)) return
      this.$emit('toggle', option.label)
    },
    visitList() {
      clearLabelPage(this.cacheKey)
      window.addEventListener('focus', this.refresh, { once: true })
    },
    refresh() {
      clearLabelPage(this.cacheKey)
      this.complete = false
      this.multipleByName.clear()
      if (this.visible) return this.fetchLabels()
    },
    focusSearch() {
      this.$nextTick(() => focusDropdownSearch(this.$refs.searchInput))
    },
    includeCreated(label) {
      this.pinned.unshift(label)
      this.query = ''
      if (this.$refs.list) this.$refs.list.scrollTop = 0
      this.focusSearch()
      return this.refresh()
    },
    async showLabels() {
      this.usingKeyboard = false
      await this.$nextTick()
      if (!this.visible) return
      focusDropdownSearch(this.$refs.searchInput)
      await this.fetchLabels()
      if (!this.visible || this.binding || this.query) return
      this.$refs.list
        ?.querySelector('.label-filter__option.is-checked')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    },
    cancelSearch() {
      clearTimeout(this.searchTimer)
      this.request?.abort()
      this.loading = false
    },
    async fetchLabels(offset = 0) {
      this.cancelSearch()
      const controller = new AbortController()
      this.request = controller
      this.loading = true
      const search = this.query.trim()
      try {
        const page = await getLabelPage(this.$axios, this.cacheKey, {
          search,
          offset,
          signal: controller.signal
        })
        if (controller.signal.aborted || !this.visible) return
        this.labels = offset ? this.labels.concat(page.labels) : page.labels
        this.nextOffset = page.next
        this.complete = !search && page.next == null
        if (this.complete) this.multipleByName.clear()
        await this.$nextTick()
        if (!offset && this.$refs.list) this.$refs.list.scrollTop = 0
        if (!this.binding && !this.complete) {
          await resolveLabelGroups(this.$axios, this.cacheKey, page, {
            search,
            selected: offset ? [] : this.selected,
            multipleByName: this.multipleByName,
            signal: controller.signal
          }).catch(() => {
            // A failed group lookup should not block the loaded values.
          })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          this.nextOffset = null
          this.$message.warning(this.$t('LoadFailed'))
        }
      } finally {
        if (this.request === controller) {
          this.loading = false
          const list = this.$refs.list
          if (!controller.signal.aborted && list && list.scrollHeight <= list.clientHeight) {
            this.loadMore()
          }
        }
      }
    },
    loadMore() {
      const list = this.$refs.list
      if (this.loading || this.nextOffset == null || !list) return
      if (list.scrollHeight - list.scrollTop - list.clientHeight < 80) {
        return this.fetchLabels(this.nextOffset)
      }
    },
    moveFocus(event, direction) {
      if (event.isComposing || event.keyCode === 229) return
      event.preventDefault()
      this.usingKeyboard = true
      moveDropdownFocus(this.$refs.list, LABEL_FOCUSABLE, event.target, direction)
    },
    selectMatch(event) {
      if (event.isComposing || event.keyCode === 229 || this.loading || !this.groups.length) return
      event.preventDefault()
      const [group] = this.groups
      if (!this.query.trim()) return this.moveFocus(event, 1)
      this.toggle(group.first || group.options[0])
    }
  }
}
</script>

<style lang="scss">
@use '../labelSelector';
</style>
