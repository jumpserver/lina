<template>
  <Dialog
    :visible="true"
    :title="$t('BindLabel')"
    class="label-bind-dialog"
    width="460px"
    top="min(12vh, 104px)"
    :disabled-status="saving"
    :close-on-click-modal="false"
    :close-on-press-escape="!busy && !creating"
    :show-close="!busy"
    @update:visible="close"
    @opened="$refs.picker?.focusSearch()"
    @cancel="close"
  >
    <template #header="{ titleId, titleClass }">
      <div class="label-bind__heading">
        <span :id="titleId" :class="titleClass" role="heading" aria-level="2">{{
          $t('BindLabel')
        }}</span>
        <span
          class="label-bind__count"
          role="status"
          :aria-label="$t('Selected')"
          aria-atomic="true"
        >
          {{ draft.length }}
        </span>
        <template v-if="resourceName">
          <span class="label-bind__separator" aria-hidden="true">{{ ' - ' }}</span>
          <span v-button-tooltip.overflow.verbatim="resourceName" class="label-bind__resource">{{
            resourceName
          }}</span>
        </template>
      </div>
    </template>
    <div class="label-bind" @keydown.esc="cancelCreation">
      <LabelPicker
        ref="picker"
        binding
        visible
        :selected="draft"
        @toggle="toggle"
        @list-focus="onListFocus"
      >
        <template v-if="$hasPerm('labels.add_label')" #search-action>
          <button
            type="button"
            class="label-filter__create"
            :aria-expanded="creating"
            :disabled="busy"
            @click="toggleCreation"
          >
            {{ $t('QuickCreate') }}
          </button>
          <Transition name="label-create">
            <div
              v-if="initialKey !== null"
              class="label-bind__creation"
              :class="{ 'is-folded': !creating }"
              :inert="!creating"
            >
              <QuickCreate
                ref="creator"
                :initial-key="initialKey"
                @created="created"
                @cancel="cancelCreation"
                @busy="posting = $event"
              />
            </div>
          </Transition>
        </template>
      </LabelPicker>
    </div>
    <template #footer>
      <LabelListLink @visit="$refs.picker.visitList()" />
      <el-button class="dialog-cancel-action" :disabled="busy" @click="close">
        {{ $t('Cancel') }}
      </el-button>
      <el-button type="primary" :loading="saving" :disabled="creating || busy" @click="confirm">
        {{ $t('Confirm') }}
      </el-button>
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import { labelIdentity } from '../labelSelector'
import { searchScope } from '../searchScope'
import LabelPicker from './index.vue'
import LabelListLink from './LabelListLink.vue'
import QuickCreate from './QuickCreate.vue'

export default {
  name: 'LabelBindingDialog',
  components: { Dialog, LabelListLink, LabelPicker, QuickCreate },
  props: {
    labels: { type: Array, required: true },
    resourceName: { type: String, required: true },
    url: { type: String, required: true }
  },
  emits: ['close', 'saved'],
  data() {
    return {
      draft: [...this.labels],
      creating: false,
      initialKey: null,
      posting: false,
      saving: false
    }
  },
  computed: {
    busy() {
      return this.saving || this.posting
    },
    scope() {
      return searchScope(this.$route, this.$store.getters)
    }
  },
  watch: {
    scope() {
      this.$emit('close')
    }
  },
  methods: {
    close() {
      if (!this.busy) this.$emit('close')
    },
    toggle(label) {
      if (this.busy) return
      const key = labelIdentity(label)
      const index = this.draft.findIndex((item) => labelIdentity(item) === key)
      if (index < 0) this.draft.push(label)
      else this.draft.splice(index, 1)
    },
    onListFocus(event) {
      // Tab and arrow keys can reach a checkbox underneath the floating editor.
      if (!this.busy && event.target.matches(':focus-visible')) this.creating = false
    },
    toggleCreation() {
      if (this.busy) return
      // Toggling the panel keeps the form mounted. Only cancel or success
      // discards its local name, value and color.
      this.creating = !this.creating
      if (!this.creating) return
      if (this.initialKey === null) {
        this.initialKey = this.$refs.picker.query.trim().slice(0, 64)
      } else {
        this.$nextTick(() => this.$refs.creator?.resume())
      }
    },
    cancelCreation() {
      if (!this.creating || this.posting) return
      this.creating = false
      this.initialKey = null
      this.$refs.picker.focusSearch()
    },
    created(label) {
      if (!this.draft.some((item) => labelIdentity(item) === labelIdentity(label))) {
        this.draft.unshift(label)
      }
      this.creating = false
      this.initialKey = null
      this.$refs.picker.includeCreated(label)
    },
    async confirm() {
      if (this.busy || this.creating) return
      const original = new Set(this.labels.map(labelIdentity))
      if (
        original.size === this.draft.length &&
        this.draft.every((label) => original.has(labelIdentity(label)))
      ) {
        this.close()
        return
      }
      this.saving = true
      try {
        const result = await this.$axios.patch(this.url, { labels: this.draft })
        this.$emit('saved', Array.isArray(result?.labels) ? result.labels : this.draft)
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch {
        // The request interceptor reports the error. Keep the choices for retry.
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style lang="scss">
.el-dialog.label-bind-dialog {
  .el-dialog__body {
    padding: 14px 18px 8px;
  }
  .label-bind {
    display: flex;
    flex-direction: column;
    height: clamp(220px, var(--dialog-visible-height, 100dvh) * 0.68 - 84px, 436px);
  }
  .label-filter {
    flex: 1;
  }
  // Keep the list's viewport and scroll position fixed while the editor slides over it.
  .label-bind__creation {
    position: absolute;
    z-index: 2;
    inset-inline: 0;
    top: calc(100% + var(--label-picker-gap));
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    align-items: end;
    overflow: clip;
    border-radius: 6px;
    background: var(--el-bg-color-overlay);
    box-shadow: var(--el-box-shadow-light);

    @media (prefers-reduced-motion: no-preference) {
      transition: grid-template-rows var(--panel-slide);

      // Hide only after folding, so the first input can receive focus immediately on open.
      &.is-folded {
        transition:
          grid-template-rows var(--panel-slide),
          visibility var(--panel-slide);
      }
    }
    &.is-folded,
    &.label-create-enter-from,
    &.label-create-leave-to {
      grid-template-rows: minmax(0, 0fr);
    }
    &.is-folded {
      visibility: hidden;
    }
    &.label-create-leave-active {
      pointer-events: none;
    }
  }
  .label-bind__heading {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding-inline-end: 34px;
    white-space: nowrap;
    .el-dialog__title {
      flex: none;
      max-width: 55%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  .label-bind__count {
    margin-inline-start: 7px;
    flex: none;
    padding: 0 6px;
    min-width: 20px;
    text-align: center;
    line-height: 19px;
    border-radius: 10px;
    background: var(--el-fill-color);
    box-shadow: 0 1px 2px rgb(0 0 0 / 10%);
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-regular);
    font-size: 12px;
    font-weight: 500;
  }
  .label-bind__separator {
    flex: none;
    white-space: pre;
    color: var(--el-text-color-secondary);
    font-size: 14px;
  }
  .label-bind__resource {
    min-width: 0;
    color: var(--el-text-color-regular);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dialog-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
    min-width: 0;
    .el-button {
      flex: none;
    }
    .label-filter__link {
      margin-inline-end: auto;
      & + .el-button {
        margin-inline-start: 6px;
      }
    }
  }
  @media (max-width: 380px) {
    .el-dialog__header,
    .el-dialog__footer {
      padding-inline: 16px !important;
    }
    .label-bind__heading {
      padding-inline-end: 40px;
    }
    .label-bind__heading .el-dialog__title {
      font-size: 15px;
      max-width: 58%;
    }
    .label-filter__create {
      font-size: 12px;
      padding-inline: 6px;
    }
    .dialog-footer .el-button {
      padding-inline: 7px;
      & + .el-button {
        margin-inline-start: 6px;
      }
    }
  }
}
</style>
