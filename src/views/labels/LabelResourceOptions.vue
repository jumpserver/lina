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
      <span
        v-if="selected ? group.canRemove : group.canAssign"
        v-button-tooltip="!disabled && bulkHint"
        class="resource-group__action"
        :tabindex="overLimit && !disabled ? 0 : undefined"
        @pointerup="explainLimit"
      >
        <button
          type="button"
          class="resource-group__bulk"
          :disabled="disabled || (!canReset && (loading || failed || !results.total || overLimit))"
          :aria-label="action + ' · ' + group.name + ' · ' + bulkHint"
          :aria-busy="pending"
          @click="$emit('bulk', { select: !selected, total: results.total, count, rows })"
        >
          <el-icon v-if="pending" class="is-loading"><Loading /></el-icon>
          {{ action }}
        </button>
      </span>
    </div>
    <div
      ref="list"
      class="resource-group__options"
      :class="{ 'is-hover-paused': hoverOrigin }"
      role="group"
      :aria-label="title + ' · ' + group.name"
      :aria-busy="loading"
      @pointermove.passive="resumeHover"
      @pointerleave="hoverOrigin = null"
      @scroll.passive="fill"
      @wheel.passive="onWheel"
    >
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="resource-group__option"
        :disabled="disabled || !group.canRemove"
        :aria-label="
          group.canRemove ? $t(selected ? 'Unbind' : 'Bind') + ' ' + item.name : item.name
        "
        @click="toggle(item, $event)"
      >
        <span v-button-tooltip.overflow.verbatim="item.name" class="resource-group__name">{{
          item.name
        }}</span>
        <svg-icon
          v-if="group.canRemove"
          class="resource-group__binding-icon"
          :icon-class="selected ? 'nav-tag-off' : 'nav-tag'"
          aria-hidden="true"
        />
      </button>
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
  bulkLimit,
  pageSize,
  readResources,
  resourceOptions,
  resourceQuery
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
    return {
      hoverOrigin: null,
      rows: [],
      visible: pageSize,
      count: null,
      next: null,
      loading: false,
      failed: false
    }
  },
  computed: {
    search() {
      return resourceQuery(this.group, this.selected)
    },
    results() {
      return resourceOptions(this.group, this.selected, this.rows, this.count)
    },
    canReset() {
      return this.group.beforeBulk?.select === !this.selected
    },
    action() {
      if (this.pending || this.canReset) return this.$t('LabelResourceUndo')
      return this.selected ? this.$t('Clear') : this.$t('SelectAll')
    },
    overLimit() {
      return this.results.total > bulkLimit
    },
    bulkHint() {
      if (this.canReset || this.pending) {
        return this.selected
          ? this.$t('LabelResourceUndoClear')
          : this.$t('LabelResourceUndoSelectAll')
      }
      return this.overLimit
        ? this.$t('LabelResourceBulkLimit', { limit: bulkLimit })
        : this.$t('LabelResourceAllPages')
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
      if (this.canReset) this.group.beforeBulk = null
      return this.reset(true)
    },
    'group.revision'() {
      return this.reset()
    },
    items: {
      flush: 'post',
      handler(items, previous) {
        const first = items[0]
        if (first && !previous.some((item) => item.id === first.id)) {
          this.pendingScroll = 0
          this.$refs.list.scrollTop = 0
        }
        if (items.length !== previous.length) this.fill()
      }
    }
  },
  mounted() {
    this.observer = new ResizeObserver(this.fill)
    this.observer.observe(this.$refs.list)
    return this.reset()
  },
  activated() {
    this.$nextTick(this.fill)
  },
  deactivated() {
    this.hoverOrigin = null
  },
  beforeUnmount() {
    this.observer?.disconnect()
    this.stop()
  },
  methods: {
    explainLimit({ pointerType }) {
      // Touch has no hover tooltip. The disabled button passes taps to this wrapper.
      if (pointerType !== 'mouse' && this.overLimit && !this.disabled) {
        this.$message.info(this.bulkHint)
      }
    },
    resumeHover({ clientX, clientY }) {
      const origin = this.hoverOrigin
      if (origin && Math.hypot(clientX - origin.x, clientY - origin.y) >= 4) {
        this.hoverOrigin = null
      }
    },
    showArrival(id) {
      // A search on the receiving side can hide the moved item.
      if (this.items[0]?.id !== id) return
      const row = this.$refs.list.querySelector('.resource-group__option')
      const highlight = { backgroundColor: 'var(--dropdown-hover-bg)' }
      row?.animate([highlight, { ...highlight, offset: 0.2 }, {}], {
        duration: 900,
        easing: 'ease-out'
      })
    },
    toggle(item, { currentTarget, detail, clientX, clientY }) {
      const index = currentTarget.matches(':focus-visible') ? this.items.indexOf(item) : -1
      // The next row will slide under the pointer without a new hover intent.
      this.hoverOrigin = detail ? { x: clientX, y: clientY } : null
      this.$emit('toggle', { item, wasSelected: this.selected })
      if (index < 0) return
      // Restoring the last removal can unmount the entire available column.
      if (!this.items.length) return this.$emit('focus-search')
      this.$nextTick(() => {
        const options = this.$refs.list?.querySelectorAll('.resource-group__option')
        const target = options?.[index] || options?.[index - 1]
        target?.focus()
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
      if (!this.selected && !this.group.canAssign) {
        this.count = 0
        return
      }
      this.next = 0
      this.loading = true
      if (debounce) this.timer = setTimeout(() => this.load(), 250)
      else return this.load()
    },
    async load() {
      const request = new AbortController()
      this.request = request
      this.loading = true
      this.failed = false
      try {
        const { $axios, labelId, group, search, next } = this
        const page = await readResources(
          $axios,
          labelId,
          group,
          this.selected,
          search,
          next,
          request.signal
        )
        if (request.signal.aborted) return
        this.count = page.count
        if (!search && this.selected) group.total = page.count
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
      if (!el?.clientHeight || this.loading || this.failed || this.results.total === 0) return
      if (el.scrollHeight - el.clientHeight - el.scrollTop > 60) return
      // Page manually moved rows in the same increments as remote results.
      if (this.items.length < this.results.items.length) this.visible += pageSize
      else if (this.next != null) return this.load()
    }
  }
}
</script>

<style lang="scss" scoped>
.resource-group {
  &__row {
    --add-color: #10835c;
    --remove-color: #c63e4e;
    --action-color: var(--add-color);
    --row-inset: 10px;
    --icon-gap: 8px;
    &.is-selected {
      --action-color: var(--remove-color);
    }
    html.dark & {
      --add-color: #47d6a2;
      --remove-color: #ff818d;
    }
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
    font-size: 12px;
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
  &__action {
    margin-inline-start: auto;
    flex: none;
  }
  &__bulk {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    padding: 0;
    background: transparent;
    border: 0;
    color: var(--el-text-color-regular);
    cursor: pointer;
    font-size: 12px;
    font-weight: 400;
    line-height: 24px;
    &:enabled:is(:hover, :focus-visible) {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    &:disabled {
      color: var(--el-text-color-placeholder);
      cursor: default;
      pointer-events: none;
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
  }
  &__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--icon-gap);
    min-width: 0;
    height: 35px;
    margin: 0;
    padding: 0 var(--row-inset);
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--el-text-color-regular);
    font: inherit;
    font-size: 13px;
    font-weight: 400;
    line-height: 20px;
    text-align: start;
    cursor: pointer;
    .resource-group__name {
      min-width: 0;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
    &:enabled:focus-visible,
    .resource-group__options:not(.is-hover-paused) &:enabled:hover {
      background: var(--dropdown-hover-bg);
      .resource-group__binding-icon {
        opacity: 1;
      }
    }
    &:focus-visible {
      outline-offset: -2px;
    }
    &:disabled {
      cursor: default;
    }
  }
  &__binding-icon {
    flex: none;
    font-size: 12.6px;
    color: var(--action-color);
    pointer-events: none;
    opacity: 0;
    @media (prefers-reduced-motion: no-preference) {
      transition: opacity 100ms ease-out;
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
      .resource-group__action {
        grid-column: 1 / -1;
        margin-inline-start: 0;
      }
      .resource-group__bulk {
        display: block;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        text-align: start;
        white-space: nowrap;
        line-height: 20px;
      }
    }
  }

  @media (max-width: 460px) {
    &__caption {
      padding-inline: 8px;
      column-gap: 5px;
    }
    &__row {
      --row-inset: 6px;
      --icon-gap: 4px;
    }
  }
}
</style>
