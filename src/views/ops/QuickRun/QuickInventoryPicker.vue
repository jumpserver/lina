<template>
  <div class="quick-inventory" :class="{ 'has-inventory': inventoryId }">
    <span v-if="empty" class="picker-divider">{{ $t('Or') }}</span>
    <div
      class="inventory-select"
      :data-label="inventoryName || placeholder"
      :title="$hideButtonTooltips || !inventoryId ? undefined : inventoryName"
    >
      <el-icon aria-hidden="true"><Tickets /></el-icon>
      <Select2
        :model-value="inventoryId"
        size="small"
        remote-show-suffix
        popper-class="quick-inventory-options"
        :show-arrow="false"
        :offset="6"
        :placement="inventoryId ? 'bottom-start' : 'bottom'"
        :ajax="ajax"
        :disabled="disabled"
        :multiple="false"
        :fit-input-width="false"
        :placeholder="placeholder"
        :aria-label="placeholder"
        :aria-description="$t('OpsInventory.JobInventoryHelp')"
        @update:model-value="select"
        @change-options="inventoryName = $event[0]?.label || ''"
      />
    </div>
    <TargetsPreview
      v-if="inventoryId"
      class="inventory-preview"
      :title="previewTitle"
      :show-stats="false"
      :preview="preview"
      :loading="loading && !preview"
      :error="error"
      :refreshable="!disabled && !loading"
      @refresh="load"
    >
      <template #group-prefix>
        <el-checkbox
          class="check-all"
          :model-value="checkedCount === preview.runnable"
          :indeterminate="checkedCount > 0 && checkedCount < preview.runnable"
          :aria-label="$t('SelectAll')"
          :disabled="selectionDisabled || preview.hosts.every((host) => host.required)"
          @change="toggleAll"
        />
      </template>
      <template #host="{ host, source, excluded }">
        <div class="inventory-host">
          <strong v-if="excluded" :title="host.name">{{ host.name }}</strong>
          <el-checkbox
            v-else
            :model-value="isChecked(host)"
            :disabled="selectionDisabled || !!host.required"
            :aria-label="host.name"
            @change="toggleHost(host, $event)"
          >
            <strong :title="host.name">{{ host.name }}</strong>
          </el-checkbox>
          <span v-if="host.required" class="required">{{ $t('OpsInventory.RequiredAsset') }}</span>
          <span v-if="host.account" class="account" :title="host.account">{{ host.account }}</span>
          <small v-if="(host.address && host.address !== host.name) || source">
            {{ [host.address !== host.name && host.address, source].filter(Boolean).join(' · ') }}
          </small>
        </div>
      </template>
    </TargetsPreview>
  </div>
</template>

<script>
import Select2 from '@/components/Form/FormFields/Select2.vue'
import TargetsPreview from '../Inventory/components/TargetsPreview.vue'
import { INVENTORIES_URL } from '@/utils/jms/targets'
import { inventoryTargets, loadQuickTargets } from './targets'

function previewHost(host) {
  return {
    ...host,
    asset_id: host.id,
    address: host.ip,
    sources: host.sources?.filter((kind) => kind !== 'assets')
  }
}

export default {
  components: { Select2, TargetsPreview },
  props: {
    inventoryId: { type: String, default: '' },
    empty: Boolean,
    disabled: Boolean,
    module: String,
    upload: Boolean
  },
  emits: ['change'],
  data() {
    return {
      ajax: { url: INVENTORIES_URL, useIdFilter: true },
      inventoryName: '',
      preview: null,
      previewId: null,
      selectedIds: null,
      loading: false,
      error: '',
      requestId: 0
    }
  },
  computed: {
    placeholder() {
      if (this.empty) return this.$t('OpsInventory.AddFromInventory')
      return this.$t('ResourceSelectDialogTitle', { resource: this.$t('OpsInventory.Title') })
    },
    previewTitle() {
      const title = this.$t('OpsRevision.LatestPublished')
      return this.preview
        ? title + ' · ' + this.$t('OpsInventory.Total') + ' ' + this.preview.total
        : title
    },
    selection() {
      return [this.inventoryId, this.upload, this.upload ? 'shell' : this.module]
    },
    selectionDisabled() {
      return this.disabled || this.loading || !!this.preview?.required_error
    },
    checkedCount() {
      return this.preview.hosts.filter(this.isChecked).length
    }
  },
  watch: {
    selection: 'load'
  },
  beforeUnmount() {
    this.requestId++
  },
  methods: {
    select(id) {
      this.$emit('change', inventoryTargets(id || ''))
    },
    isChecked(host) {
      return (
        !this.preview.required_error &&
        (!!host.required || !this.selectedIds || this.selectedIds.has(host.id))
      )
    },
    toggleAll(checked) {
      if (this.selectionDisabled) return
      this.selectedIds = new Set(checked ? this.preview.hosts.map((host) => host.id) : [])
      this.emitSelection()
    },
    toggleHost(host, checked) {
      if (this.selectionDisabled || host.required) return
      if (!this.selectedIds) this.selectedIds = new Set(this.preview.hosts.map((item) => item.id))
      if (checked) this.selectedIds.add(host.id)
      else this.selectedIds.delete(host.id)
      this.emitSelection()
    },
    emitSelection() {
      const { hosts, required_error } = this.preview
      this.$emit(
        'change',
        inventoryTargets(this.inventoryId, { runnable: hosts, required_error }, this.selectedIds)
      )
    },
    async load() {
      const seq = ++this.requestId
      const id = this.inventoryId
      if (id !== this.previewId) {
        this.preview = null
        this.selectedIds = null
        this.previewId = id
      }
      this.error = ''
      this.loading = !!id
      if (!id) {
        this.inventoryName = ''
        return
      }
      // On refresh or action change, block execution until the new preview arrives.
      if (this.preview) this.select(id)
      try {
        const result = await loadQuickTargets(this.$axios, id, this.module, this.upload)
        if (seq !== this.requestId) return
        const { runnable, error, missing } = result
        this.preview = {
          preflight: true,
          required_error: result.required_error,
          runnable: runnable.length,
          ungrouped: runnable.length,
          excluded_count: error.length,
          total: runnable.length + error.length,
          hosts: runnable.map(previewHost),
          excluded: error.map(previewHost),
          missing
        }
        this.emitSelection()
      } catch {
        if (seq !== this.requestId) return
        this.preview = null
        this.error = this.$t('LoadFailed')
      } finally {
        if (seq === this.requestId) this.loading = false
      }
    }
  }
}
</script>

<style scoped lang="scss">
.quick-inventory {
  flex: none;
  padding: 8px 14px;
  border-top: 1px solid var(--el-border-color-lighter);

  &.has-inventory {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    border: 0;
    padding: 10px 0 0;
    .inventory-select {
      width: calc(100% - 28px);
      margin: 0 14px;
    }
  }
}
.is-empty .quick-inventory {
  padding: 0 14px 16px;
  border: 0;
  .picker-divider {
    display: flex;
    align-items: center;
    gap: 10px;
    width: min(128px, 100%);
    margin: 0 auto 12px;
    font-size: 12px;
    line-height: 16px;
    color: var(--el-text-color-secondary);
    &::before,
    &::after {
      content: '';
      flex: 1;
      border-top: 1px solid var(--el-border-color-light);
    }
  }
}
.inventory-select {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin: auto;
  width: max-content;
  max-width: 100%;
  font-size: 13px;
  color: var(--el-text-color-regular);
  > .el-icon {
    position: absolute;
    inset-inline-start: 7px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 1;
    pointer-events: none;
  }
  &::before {
    content: attr(data-label);
    grid-area: 1 / 1;
    visibility: hidden;
    white-space: nowrap;
    overflow: hidden;
    padding-inline: 27px;
  }
  .select2 {
    grid-area: 1 / 1;
    width: 0;
    min-width: 100%;
  }
  :deep(.el-select__wrapper) {
    min-height: 28px;
    box-shadow: none;
    background: transparent;
    font-size: inherit;
    padding: 4px 7px;
    padding-inline-start: 26px;
    &.is-hovering,
    &.is-focused {
      background: var(--el-fill-color-light);
    }
    &:not(.is-focused) .el-select__input {
      cursor: pointer;
    }
  }
  :deep(.el-select__placeholder.is-transparent),
  :deep(.el-select__caret) {
    color: var(--el-text-color-regular);
  }
}
.inventory-preview {
  flex: 1 1 0px;
  min-height: 0;
  overflow: auto;
  overflow-wrap: anywhere;
  border: 0;
  background: transparent;
  padding-top: 8px;
  :deep(.targets-preview__head) {
    margin-bottom: 6px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  :deep(.targets-preview__title) {
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-regular);
  }
  :deep(.targets-preview__group) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 8px;
    align-items: center;
  }
  .check-all {
    margin: 0;
  }
  :deep(.targets-preview__hosts) {
    grid-column: 1 / -1;
    small {
      padding-inline-start: 22px;
    }
  }
  :deep(.targets-preview__group-name) {
    font-family: inherit;
    font-weight: 500;
  }
  :deep(.targets-preview__hosts),
  :deep(.targets-preview__excluded) {
    list-style: none;
    padding: 0;
    margin: 0;
    li {
      padding: 10px 0;
      margin: 0;
      line-height: 16px;
      border-bottom: 1px solid var(--el-border-color-lighter);
    }
  }
  :deep(.targets-preview__reason) {
    margin-top: 4px;
  }
}
.inventory-host {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  .el-checkbox {
    flex: 1 1 0;
    height: auto;
    min-width: 0;
    margin: 0;
    :deep(.el-checkbox__label) {
      min-width: 0;
      color: var(--el-text-color-primary);
      font-size: 13px;
    }
  }
  strong,
  .account {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  strong {
    display: block;
    flex: 1 1 0;
    min-width: 0;
    font-weight: 550;
  }
  .account {
    max-width: 40%;
    font-size: 12px;
    color: var(--el-text-color-regular);
  }
  .required {
    font-size: 12px;
    color: var(--el-color-primary);
  }
  small {
    flex-basis: 100%;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
}
@media (max-width: 767px) {
  .quick-inventory.has-inventory,
  .inventory-preview {
    flex: 0 1 auto;
  }
}
</style>

<style lang="scss">
.select2-popper.quick-inventory-options {
  .el-select-dropdown__list {
    width: min(264px, calc(100vw - 32px));
  }
  .el-select-dropdown__item {
    height: auto;
    padding: 8px 14px;
    line-height: 18px;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
