<template>
  <Dialog
    :visible="true"
    :title="title"
    width="880px"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    @update:visible="!$event && !saving && $emit('cancel')"
  >
    <div class="inventory-targets__changes">
      <TemplateTargetsPreview
        v-if="state && assets.length"
        compact
        :inventory-definition="result.value"
      />
      <el-alert
        v-else-if="!state"
        type="info"
        :closable="false"
        :title="$t('OpsInventory.DraftTargetsHelp')"
      />
      <TargetRanges
        inventory
        compact-picker
        show-all-on-add
        :model-value="modelValue"
        :refs="refs"
        :paths="result?.paths"
        :errors="errors"
        :grouped="state?.grouped"
        :groups="result?.value.groups.map((group) => group.name)"
        :exclude-ids="excludeIds"
        :disabled="saving || disabled"
        @update:model-value="$emit('update:modelValue', $event)"
        @unavailable-change="unavailable = $event"
      />
    </div>
    <template #footer>
      <div class="inventory-targets__footer">
        <span>{{
          $t('OpsInventory.TargetProgress', {
            count: assets.length - missing,
            total: assets.length
          })
        }}</span>
        <el-button :disabled="saving" @click="$emit('cancel')">{{ $t('Cancel') }}</el-button>
        <el-button
          type="primary"
          :disabled="!canConfirm"
          :loading="saving"
          @click="canConfirm && $emit('confirm')"
        >
          {{ state ? $t('Confirm') : $t('TicketSaveDraft') }}
        </el-button>
      </div>
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import TargetRanges from './TargetRanges.vue'
import TemplateTargetsPreview from './TemplateTargetsPreview.vue'
import { targetDefinition } from './targetRows'

export default {
  name: 'InventoryTargetDialog',
  components: { Dialog, TargetRanges, TemplateTargetsPreview },
  props: {
    title: { type: String, required: true },
    modelValue: { type: Array, required: true },
    // Creation previews the entire form. Detail adds just the new rows to the draft.
    state: { type: Object, default: null },
    refs: { type: Object, default: () => ({}) },
    errors: { type: Object, default: () => ({}) },
    excludeIds: { type: Array, default: () => [] },
    disabled: Boolean,
    saving: Boolean
  },
  emits: ['update:modelValue', 'confirm', 'cancel'],
  data() {
    return { unavailable: new Set() }
  },
  computed: {
    result() {
      return this.state && targetDefinition({ ...this.state, rows: this.modelValue })
    },
    assets() {
      return this.modelValue.filter((row) => row.kind === 'assets' && row.ids.length)
    },
    missing() {
      return this.assets.filter(
        (row) =>
          !row.account.trim() ||
          row.account.length > 128 ||
          /[,\n\r\0]/.test(row.account) ||
          this.unavailable.has(row.ids[0])
      ).length
    },
    canConfirm() {
      return !this.disabled && !this.saving && !!this.assets.length && !this.missing
    }
  }
}
</script>

<style lang="scss" scoped>
.inventory-targets__changes {
  max-height: min(74dvh, calc(94dvh - 164px));
  overflow-y: auto;
  padding-inline: 2px;
  > :first-child:not(:last-child) {
    margin-bottom: 12px;
  }
}
.inventory-targets__footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
  font-size: 12px;
  > span {
    margin-inline-end: auto;
    color: var(--el-text-color-secondary);
  }
  .el-button {
    margin-left: 0;
  }
}
</style>
