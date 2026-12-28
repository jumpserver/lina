<template>
  <el-popover
    ref="popover"
    v-model:visible="visible"
    :title="title"
    :popper-options="popperOptions"
    placement="bottom-start"
    :fallback-placements="['bottom-end']"
    :show-arrow="false"
    :hide-after="0"
    :trigger-keys="[]"
    role="dialog"
    trigger="click"
    :persistent="false"
    popper-class="account-info-popover dropdown-panel"
    width="max-content"
    @before-enter="getAsyncItems"
    @before-leave="onClose"
  >
    <div v-if="loading" class="account-status" role="status" :aria-label="$t('Loading')">
      <span class="account-loading" aria-hidden="true" />
    </div>
    <div v-else-if="!accountData.length" class="account-status" role="status">
      {{ $t(failed ? 'LoadFailed' : 'NoAccountFound') }}
    </div>
    <ul v-else class="detail-content" :aria-label="title" tabindex="0">
      <li v-for="account of accountData" :key="account.id" class="detail-item">
        <span>{{ account.name || account.username }}</span>
        <span v-if="showUsername(account)" class="account-username">{{
          ` (${account.username})`
        }}</span>
      </li>
    </ul>
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="account-link cell-action"
        aria-haspopup="dialog"
        :aria-expanded="visible"
        :aria-label="[$t('View'), title, row.name].join(' ')"
        @click.stop
        @keydown.down.stop.prevent="visible = true"
      >
        <span>{{ $t('View') }}</span>
        <span class="account-chevron" aria-hidden="true" />
      </button>
    </template>
  </el-popover>
</template>

<script>
import BaseFormatter from './base.vue'
import { filterPopperOptions } from '../actionMenu'

const popperOptions = filterPopperOptions({ alignEdges: true, belowOnly: true, maxWidth: 320 })

export default {
  name: 'AccountInfoFormatter',
  extends: BaseFormatter,
  setup: () => ({ popperOptions }),
  data() {
    return {
      visible: false,
      failed: false,
      accountData: [],
      loading: false
    }
  },
  computed: {
    title() {
      return this.col.formatterArgs?.title || this.col.label
    }
  },
  watch: {
    'row.id'() {
      this.visible = false
      this.onClose()
    }
  },
  beforeUnmount() {
    this.onClose()
  },
  methods: {
    showUsername({ name, username }) {
      return name && username && name !== username && !username.startsWith('@')
    },
    onClose() {
      this.accountRequest?.abort()
      this.accountRequest = null
    },
    // At the end of a table there may only be room for the heading. Scroll
    // just enough to show a few accounts, releasing the extra space on close.
    makeRoom(trigger, signal) {
      const view = trigger.closest('.el-scrollbar__view')
      const viewport = view?.parentElement
      if (!viewport) return
      const { bottom, top } = trigger.getBoundingClientRect()
      const distance = Math.min(
        150 - (window.innerHeight - bottom),
        top - viewport.getBoundingClientRect().top - 40
      )
      if (distance <= 0) return
      const extra = Math.ceil(
        distance + viewport.scrollTop + viewport.clientHeight - viewport.scrollHeight
      )
      if (extra > 0) {
        const previous = view.style.paddingBottom
        view.style.paddingBottom = extra + 'px'
        signal.addEventListener('abort', () => {
          view.style.paddingBottom = previous
        })
      }
      viewport.scrollTop += distance
    },
    bindDismissal(signal) {
      const trigger = this.$refs.trigger
      this.makeRoom(trigger, signal)
      const viewport = trigger.closest('.el-scrollbar__wrap')
      const left = viewport?.scrollLeft
      const top = viewport?.scrollTop
      document.addEventListener(
        'scroll',
        ({ target }) => {
          if (target === viewport && target.scrollTop === top && target.scrollLeft === left) return
          if (target.contains(trigger)) this.visible = false
        },
        { capture: true, signal }
      )
      // Tapping static text on iOS need not generate a mouse click.
      document.addEventListener(
        'pointerdown',
        ({ target }) => {
          if (!trigger.contains(target) && !target.closest('.account-info-popover')) {
            this.visible = false
          }
        },
        { capture: true, signal }
      )
      document.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'Escape') return
          this.visible = false
          trigger.focus({ preventScroll: true })
        },
        { signal }
      )
    },
    async getAsyncItems() {
      this.onClose()
      const controller = new AbortController()
      this.accountRequest = controller
      this.bindDismissal(controller.signal)
      this.loading = true
      this.failed = false
      this.accountData = []
      const userId = this.$route.params.id || 'self'
      const url = `/api/v1/perms/users/${userId}/assets/${this.row.id}/`
      try {
        const res = await this.$axios.get(url, { signal: controller.signal })
        if (!controller.signal.aborted) this.accountData = res?.permed_accounts || []
      } catch {
        if (!controller.signal.aborted) this.failed = true
      } finally {
        if (!controller.signal.aborted) {
          this.loading = false
          await this.$nextTick()
          this.$refs.popover?.popperRef?.popperInstanceRef?.update()
        }
      }
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/dropdown-menu' as menu;
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.detail-content {
  max-height: 8 * menu.$row-height;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  text-align: start;
  user-select: text;
}

.detail-item {
  padding: menu.$padding-y 10px;
  line-height: 20px;
}

.account-username,
.account-status {
  color: var(--dropdown-muted-color);
}

.account-status {
  display: flex;
  align-items: center;
  padding-inline: 10px;
  height: menu.$row-height;
  min-height: 16px;

  .account-loading {
    @include treeToolbar.loading-ring;
  }
}

.account-link {
  width: auto;
  max-width: 100%;
  height: 24px;
  padding-inline: 6px;
  gap: 6px;
  color: var(--color-link);
  font: inherit;
  white-space: nowrap;

  .account-chevron {
    flex: none;
    border-inline: 3px solid transparent;
    border-top: 4px solid currentColor;
    color: var(--el-text-color-secondary);
  }

  &[aria-expanded='true'] .account-chevron {
    transform: rotate(180deg);
  }
}
</style>

<style lang="scss">
@use '@/styles/dropdown-menu' as menu;

.el-popover.el-popper.account-info-popover {
  @include menu.panel;
  @include menu.colors;
  display: flex;
  flex-direction: column;
  min-width: min(180px, calc(100vw - 16px));
  padding: menu.$padding-y menu.$padding-x;
  text-align: start;
  color: var(--dropdown-text-color);
  font-size: menu.$font-size;

  .el-popover__title {
    @include menu.heading(10px);
    margin: 0;
    color: var(--dropdown-muted-color);
    font-weight: 400;
  }
}
</style>
