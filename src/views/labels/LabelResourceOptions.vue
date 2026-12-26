<template>
  <div class="resource-group__row" :class="selected ? 'is-selected' : 'is-available'">
    <div class="resource-group__caption">
      <span v-button-tooltip.overflow.verbatim="title" class="resource-group__title">{{
        title
      }}</span>
      <span class="resource-group__count" aria-live="polite">
        <el-icon v-if="loading" class="is-loading" role="status" :aria-label="$t('Loading')">
          <Loading />
        </el-icon>
        <template v-else>{{ results.total ?? '–' }}</template>
      </span>
      <button
        v-if="selected ? group.canRemove : group.canAssign"
        v-button-tooltip="!disabled && $t('LabelResourceAllPages')"
        type="button"
        class="resource-group__bulk"
        :disabled="disabled || empty"
        :aria-label="action + ' · ' + group.name + ' · ' + $t('LabelResourceAllPages')"
        :aria-busy="pending"
        @click="$emit('bulk', !selected)"
      >
        <el-icon v-if="pending" class="is-loading"><Loading /></el-icon>
        <template v-else>{{ action }}</template>
      </button>
    </div>
    <div
      ref="list"
      class="resource-group__options"
      role="group"
      :aria-label="title + ' · ' + group.name"
      :aria-busy="loading"
      @scroll.passive="fill"
      @wheel.passive="onWheel"
    >
      <el-checkbox
        v-for="item in items"
        :key="item.id"
        :model-value="selected"
        :disabled="disabled || !group.canRemove"
        @change="toggle(item)"
      >
        <span v-button-tooltip.overflow.verbatim="item.name">{{ item.name }}</span>
      </el-checkbox>
      <span v-if="failed" class="resource-group__status">
        {{ $t('LoadFailed') }}
        <el-button link @click="load">{{ $t('Retry') }}</el-button>
      </span>
      <span v-else-if="!loading && !items.length" class="resource-group__status">
        {{ $t('NoData') }}
      </span>
    </div>
  </div>
</template>

<script>
import {
  pageSize,
  readCandidates,
  readSelection,
  rememberSelection,
  resourceOptions,
  selectedCount
} from './resourceBindings'

export default {
  name: 'LabelResourceOptions',
  props: {
    labelId: { type: String, required: true },
    group: { type: Object, required: true },
    selected: Boolean,
    pending: Boolean,
    disabled: Boolean
  },
  emits: ['toggle', 'focus-search', 'bulk'],
  data() {
    return { rows: [], visible: pageSize, count: null, next: null, loading: false, failed: false }
  },
  computed: {
    search() {
      return this.group.query.trim()
    },
    results() {
      return resourceOptions(this.group, this.selected, this.rows, this.count)
    },
    action() {
      return this.selected ? this.$t('Clear') : this.$t('SelectAll')
    },
    empty() {
      // A search with no matches says nothing about other pages.
      if (this.selected) return selectedCount(this.group) === 0
      const { candidates, original, selected } = this.group
      if (candidates) return selected.size === original.size + candidates.length
      return !this.search && this.results.total === 0
    },
    title() {
      const key = this.selected
        ? 'ResourceSelectSelectedResources'
        : 'ResourceSelectUnselectedResources'
      return this.$t(key, { resource: this.$t('Resource') })
    },
    items() {
      return this.results.items.slice(0, this.visible)
    }
  },
  watch: {
    search() {
      this.reset(true)
    },
    'group.original'() {
      this.reset()
    },
    'items.length'() {
      this.$nextTick(this.fill)
    }
  },
  mounted() {
    this.reset()
    this.observer = new ResizeObserver(this.fill)
    this.observer.observe(this.$refs.list)
  },
  activated() {
    this.$nextTick(this.fill)
  },
  beforeUnmount() {
    this.observer?.disconnect()
    this.stop()
  },
  methods: {
    toggle(item) {
      const list = this.$refs.list
      const index = [...list.querySelectorAll('input')].indexOf(document.activeElement)
      const focused = index >= 0 && document.activeElement.matches(':focus-visible')
      this.$emit('toggle', item)
      if (!focused) return
      this.$nextTick(() => {
        const next = list.querySelectorAll('input')
        const target = next[index] || next[index - 1]
        if (target) target.focus()
        else this.$emit('focus-search')
      })
    },
    stop() {
      clearTimeout(this.timer)
      this.request?.abort()
      this.pendingScroll = 0
    },
    reset(debounce = false) {
      this.stop()
      this.$refs.list.scrollTop = 0
      this.visible = pageSize
      this.rows = []
      this.count = null
      this.next = null
      this.failed = false
      this.loading = false
      const { original, total, candidates } = this.group
      const cached = this.selected ? original.size >= total && [...original.values()] : candidates
      if (cached) {
        const term = this.search.toLowerCase()
        this.rows = cached.filter((item) => item.name.toLowerCase().includes(term))
        this.count = this.rows.length
        return
      }
      if (!this.selected && !this.group.canAssign) {
        this.count = 0
        return
      }
      this.next = 0
      this.loading = true
      if (debounce) this.timer = setTimeout(() => this.load(), 250)
      else this.load()
    },
    async load() {
      const request = new AbortController()
      this.request = request
      this.loading = true
      this.failed = false
      try {
        const { $axios, labelId, group, search, next } = this
        const page = this.selected
          ? await readSelection($axios, labelId, group, search, next, request.signal)
          : await readCandidates($axios, labelId, group.id, search, next, request.signal)
        if (request.signal.aborted) return
        this.count = page.count
        if (this.selected) {
          if (!this.search) this.group.total = page.count
          rememberSelection(this.group, page.rows)
        }
        if (next > 0) this.visible += pageSize
        this.rows.push(...page.rows)
        this.next = page.next
      } catch {
        if (!request.signal.aborted) this.failed = true
      } finally {
        if (!request.signal.aborted) {
          this.loading = false
          this.$nextTick(() => {
            if (request.signal.aborted || !this.$refs.list) return
            this.$refs.list.scrollTop += this.pendingScroll
            this.pendingScroll = 0
            this.fill()
          })
        }
      }
    },
    onWheel(event) {
      const el = this.$refs.list
      if (event.deltaY <= 0) {
        this.pendingScroll = 0
        return
      }
      // A wheel at the end of a scroll range does not fire another
      // scroll event. Carry at most one viewport into the incoming page.
      if (el.scrollHeight - el.clientHeight - el.scrollTop <= 1 && this.next > 0) {
        this.pendingScroll = Math.min(el.clientHeight, this.pendingScroll + event.deltaY)
      }
      this.fill()
    },
    fill() {
      const el = this.$refs.list
      if (!el?.clientHeight || this.loading || this.failed) return
      if (el.scrollHeight - el.clientHeight - el.scrollTop > 60) return
      // A bulk edit may have moved thousands of rows. Render those in
      // the same increments as remotely paged rows.
      if (this.items.length < this.results.items.length) this.visible += pageSize
      else if (this.next != null) this.load()
    }
  }
}
</script>

<style lang="scss" scoped>
.resource-group {
  &__row {
    display: grid;
    min-width: 0;
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    gap: 4px;
    padding-bottom: 4px;
    align-items: center;
    border: 1px solid var(--el-border-color-light);
    border-radius: var(--list-corner-radius, 4px);
    overflow: hidden;
  }
  &__caption {
    display: flex;
    align-items: center;
    gap: 7px;
    padding-inline: 14px;
    height: 36px;
    line-height: 18px;
    font-size: 13px;
    font-weight: 500;
    color: var(--el-text-color-regular);
    border-bottom: 1px solid var(--el-border-color-lighter);
    box-sizing: border-box;
  }
  &__title {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  &__count {
    display: inline-flex;
    flex: none;
    align-items: center;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 18px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    &::before {
      content: '(';
    }
    &::after {
      content: ')';
    }
    .is-loading {
      color: inherit;
    }
  }
  &__bulk {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    margin-inline-start: auto;
    padding: 0;
    background: transparent;
    border: 0;
    color: var(--el-text-color-regular);
    cursor: pointer;
    font-size: 12px;
    font-weight: 400;
    line-height: 24px;
    &:not(:disabled):is(:hover, :focus-visible) {
      color: var(--el-color-primary);
      .is-selected & {
        color: var(--el-color-danger);
      }
    }
    &:disabled {
      color: var(--el-text-color-placeholder);
      cursor: default;
    }
    .is-loading {
      color: var(--el-text-color-secondary);
    }
  }
  &__options {
    align-self: stretch;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    margin-inline: 4px;
    align-content: start;
    overscroll-behavior: contain;
    overflow-y: auto;
    overflow-x: hidden;
    min-width: 0;
    min-height: 32px;
    .el-checkbox {
      min-width: 0;
      height: 35px;
      margin: 0;
      padding: 0 10px;
      border-radius: 4px;
      &:hover,
      &:has(:focus-visible) {
        background: var(--dropdown-hover-bg);
      }
      :deep(.el-checkbox__label) {
        min-width: 0;
        color: var(--el-text-color-regular);
        font-weight: 400;
        font-size: 13px;
        line-height: 20px;
        > span {
          display: block;
          white-space: nowrap;
          text-overflow: ellipsis;
          overflow: hidden;
        }
      }
    }
  }
  &__status {
    display: flex;
    gap: 6px;
    align-items: center;
    justify-content: center;
    padding: 32px 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  @media (max-width: 540px) {
    &__caption:not(:lang(zh)):has(.resource-group__bulk) {
      display: grid;
      grid-template-columns: minmax(0, max-content) auto;
      align-content: center;
      row-gap: 0;
      height: 50px;
      .resource-group__bulk {
        grid-column: 1 / -1;
        display: block;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        text-align: start;
        white-space: nowrap;
        margin-inline-start: 0;
        line-height: 20px;
      }
    }
  }

  @media (max-width: 460px) {
    &__caption {
      padding-inline: 8px;
      font-size: 12px;
      column-gap: 5px;
    }
    &__options .el-checkbox {
      padding-inline: 6px;
    }
  }
}
</style>
