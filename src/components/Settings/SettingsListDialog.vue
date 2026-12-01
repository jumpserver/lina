<template>
  <SettingsDialog
    v-bind="$attrs"
    class="settings-list-dialog"
    :class="{ 'settings-list-dialog--empty': isEmpty }"
    :visible="dialogVisible"
    :width="width"
    :body-scroll="false"
    :show-cancel="false"
    :show-confirm="false"
    :title="title"
    @update:visible="$emit('update:visible', $event)"
  >
    <template #header="{ titleId, titleClass }">
      <div :id="titleId" :class="[titleClass, 'settings-list-dialog__title']">
        <span>{{ title }}</span>
        <span
          v-if="resolvedTotal > 0 || showZeroTotal"
          class="settings-list-dialog__total"
          :title="`${$t('Total')} ${resolvedTotal}`"
          >{{ resolvedTotal }}</span
        >
      </div>
    </template>
    <div ref="body" class="settings-list-dialog__body">
      <slot name="notice">
        <p v-if="description" class="settings-list-dialog__description">{{ description }}</p>
      </slot>
      <slot name="body">
        <SettingsList
          ref="list"
          v-bind="listProps"
          @action="$emit('action', $event)"
          @refresh="$emit('refresh')"
          @add="$emit('add')"
          @selection-change="$emit('selection-change', $event)"
          @search-change="$emit('search-change', $event)"
          @load-more="$emit('load-more')"
          @page-change="$emit('page-change', $event)"
          @page-size-change="$emit('page-size-change', $event)"
        >
          <template v-for="name in listSlotNames()" :key="name" #[name]="scope">
            <slot :name="name" v-bind="scope || {}" />
          </template>
        </SettingsList>
      </slot>
    </div>
  </SettingsDialog>
</template>

<script>
import SettingsDialog from './SettingsDialog.vue'
import SettingsList from './SettingsList.vue'

export default {
  name: 'SettingsListDialog',
  inheritAttrs: false,
  components: { SettingsDialog, SettingsList },
  emits: [
    'update:visible',
    'action',
    'refresh',
    'add',
    'selection-change',
    'search-change',
    'load-more',
    'page-change',
    'page-size-change'
  ],
  props: {
    ...SettingsList.props,
    items: { type: Array, default: () => [] },
    columns: { type: Array, default: () => [] },
    visible: Boolean,
    title: { type: String, required: true },
    total: { type: Number, default: undefined },
    width: { type: String, default: '560px' },
    description: { type: String, default: '' },
    showZeroTotal: Boolean,
    empty: { type: Boolean, default: undefined }
  },
  data() {
    return { hasOpened: false, active: true }
  },
  computed: {
    resolvedTotal() {
      return this.total ?? this.items.length
    },
    dialogVisible() {
      return this.active && this.visible && (this.hasOpened || !this.loading)
    },
    isEmpty() {
      return this.empty ?? (!this.loading && !this.error && !this.items.length)
    },
    listProps() {
      return Object.fromEntries(Object.keys(SettingsList.props).map((name) => [name, this[name]]))
    }
  },
  watch: {
    visible(value) {
      if (!value) this.hasOpened = false
    },
    dialogVisible: {
      immediate: true,
      handler(value) {
        if (value) this.hasOpened = true
      }
    }
  },
  activated() {
    this.active = true
  },
  deactivated() {
    // A pending first load must not open a teleported dialog on another page.
    this.active = false
    this.hasOpened = false
    this.$emit('update:visible', false)
  },
  methods: {
    listSlotNames() {
      return Object.keys(this.$slots).filter(
        (name) =>
          name.startsWith('cell-') ||
          [
            'row-actions',
            'toolbar-actions',
            'toolbar-extra',
            'search-actions',
            'quick-add',
            'empty'
          ].includes(name)
      )
    },
    clearSearch() {
      this.$refs.list?.clearSearch()
    },
    clearSelection() {
      this.$refs.list?.clearSelection()
    },
    removeSelection(ids) {
      this.$refs.list?.removeSelection(ids)
    },
    highlightItem(id) {
      this.$refs.list?.highlightItem(id)
    },
    getDialogElement() {
      return this.$refs.body?.closest('.el-dialog') || null
    }
  }
}
</script>

<style lang="scss">
.el-dialog.dialog.settings-dialog.settings-list-dialog {
  --settings-list-dialog-min-height: 0px;
  --settings-list-dialog-bottom-space: 44px;
  min-height: min(
    var(--settings-list-dialog-min-height),
    var(--settings-dialog-max-height, 640px),
    calc(100vh - 32px)
  );
  min-height: min(
    var(--settings-list-dialog-min-height),
    var(--settings-dialog-max-height, 640px),
    calc(100dvh - 32px)
  );
  &.settings-list-dialog--empty {
    --settings-list-dialog-min-height: 260px;
  }

  > .el-dialog__body {
    flex: 1 1 auto;
    padding: 16px 24px var(--settings-list-dialog-bottom-space);
  }

  .settings-list-dialog__body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .settings-list-dialog__title {
    display: flex;
    align-items: baseline;
    gap: 9px;
    min-width: 0;
    font-size: 17px;
    font-weight: 500;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .settings-list-dialog__total {
    flex: 0 0 auto;
    color: var(--color-text-secondary);
    font-size: 13px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .settings-list-dialog__description {
    flex: 0 0 auto;
    margin: 0 0 16px;
    color: var(--color-text-secondary);
    font-size: 13px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }
}

@media (max-width: 480px), (max-height: 480px) {
  .el-dialog.dialog.settings-dialog.settings-list-dialog {
    > .el-dialog__body {
      padding: 14px 18px var(--settings-list-dialog-bottom-space);
    }
  }
}
</style>
