<template>
  <div class="direct-targets">
    <TargetSummary
      v-if="ids.length"
      :count="ids.length"
      :names="names"
      :disabled="disabled"
      @edit="open()"
    />
    <ExecutionTargetPicker v-else compact next-step :saving="disabled" @confirm="open" />
    <div v-if="hasErrors" class="target-error" role="alert">
      {{ $t('OpsInventory.FixTargets') }}
    </div>

    <Dialog
      v-if="draft"
      :visible="true"
      :title="$t('OpsInventory.ExecutionTargets')"
      width="880px"
      :close-on-click-modal="false"
      :close-on-press-escape="!saving"
      :show-close="!saving"
      @cancel="cancel"
      @update:visible="!$event && cancel()"
    >
      <div class="target-layout">
        <el-alert v-if="problem" :title="problem" type="warning" :closable="false" show-icon />
        <TemplateTargetsPreview v-else compact :draft-targets="draft" />
        <div class="target-list">
          <TargetsEditor
            ref="editor"
            v-model="draft"
            inventory
            compact-picker
            :refs="draftRefs"
            :errors="errors"
            :disabled="saving"
          />
          <div v-if="canSaveInventory" class="save-inventory">
            <el-checkbox v-model="saveInventory" :disabled="saving" :validate-event="false">
              {{ $t('OpsJobConsole.SaveInventory') }}
            </el-checkbox>
            <el-input
              v-if="saveInventory"
              v-model="name"
              :placeholder="$t('Name')"
              :aria-label="$t('Name')"
              :disabled="saving"
              :validate-event="false"
            />
          </div>
        </div>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <el-button :disabled="saving" @click="cancel">{{ $t('Cancel') }}</el-button>
          <el-button type="primary" :loading="saving" :disabled="!canConfirm" @click="confirm">
            {{ $t('Confirm') }}
          </el-button>
        </div>
      </template>
    </Dialog>
  </div>
</template>

<script>
import Dialog from '@/components/Dialog'
import {
  definitionErrors,
  INVENTORIES_URL,
  mergeRefs,
  normalizeDefinition,
  refName
} from '@/utils/jms/targets'
import TargetSummary from '../../ExecutionTargets/TargetSummary.vue'
import ExecutionTargetPicker from '../../ExecutionTargets/index.vue'
import TargetsEditor from '../../Inventory/components/TargetsEditor.vue'
import TemplateTargetsPreview from '../../Inventory/components/TemplateTargetsPreview.vue'

export default {
  name: 'DirectTargets',
  components: {
    Dialog,
    TargetSummary,
    ExecutionTargetPicker,
    TargetsEditor,
    TemplateTargetsPreview
  },
  inheritAttrs: false,
  props: {
    modelValue: { type: Object, default: () => ({}) },
    refs: { type: Object, default: () => ({}) },
    disabled: Boolean,
    errors: { type: [Object, String, Array], default: null }
  },
  emits: ['update:modelValue', 'change', 'selectedRefs', 'savedInventory'],
  data() {
    return { draft: null, draftRefs: {}, saveInventory: false, name: '', saving: false }
  },
  computed: {
    ids() {
      return [...new Set((this.modelValue?.ranges || []).flatMap((row) => row.ids))]
    },
    names() {
      return this.ids
        .slice(0, 3)
        .map((id) => this.refs?.assets?.[id]?.name || refName(this.refs, 'assets', id))
        .join(' · ')
    },
    hasErrors() {
      return this.errors && Object.keys(this.errors).length > 0
    },
    canSaveInventory() {
      return this.$hasPerm('ops.add_inventory') && this.$hasPerm('ops.view_inventory')
    },
    problem() {
      if (!this.draft?.ranges?.length) return this.$t('OpsInventory.NoTargets')
      if (this.draft.ranges.some((row) => !row.account?.trim())) {
        return this.$t('OpsInventory.MissingExecutionAccount')
      }
      if (Object.keys(definitionErrors(this.draft)).length) {
        return this.$t('OpsInventory.FixTargets')
      }
      return ''
    },
    canConfirm() {
      return (
        !this.disabled &&
        !this.saving &&
        !this.problem &&
        (!this.saveInventory || (this.canSaveInventory && !!this.name.trim()))
      )
    }
  },
  methods: {
    open(assets = []) {
      if (this.disabled || this.draft) return
      const draft = normalizeDefinition(this.modelValue)
      if (assets.length) {
        draft.ranges = assets.map(({ id, account }) => ({ kind: 'assets', ids: [id], account }))
      }
      this.draftRefs = mergeRefs(this.refs, {
        assets: Object.fromEntries(assets.map((asset) => [asset.id, asset]))
      })
      this.saveInventory = false
      this.name = ''
      this.draft = draft
    },
    cancel() {
      if (!this.saving) this.draft = null
    },
    async confirm() {
      if (!this.canConfirm) return
      const targets = normalizeDefinition(this.draft)
      const refs = mergeRefs(this.draftRefs, this.$refs.editor.selectedAssetRefs())
      this.saving = true
      try {
        let inventory
        if (this.saveInventory) {
          inventory = await this.$axios.post(INVENTORIES_URL + '?static=true', {
            name: this.name.trim(),
            definition: targets
          })
        }
        this.$emit('selectedRefs', refs)
        this.$emit('update:modelValue', targets)
        this.$emit('change', targets)
        if (inventory) this.$emit('savedInventory', inventory.id)
        this.draft = null
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style scoped lang="scss">
.direct-targets {
  width: 100%;
  min-width: 0;
}
.direct-targets > .target-picker {
  margin-bottom: 0;
}
.save-inventory {
  display: flex;
  align-items: center;
  gap: 10px;
}
.target-error {
  color: var(--el-color-danger);
  font-size: 12px;
}
.target-layout {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: min(74dvh, calc(94dvh - 164px));
  overflow-y: auto;
  line-height: 1.5;
  > * {
    flex: none;
    min-width: 0;
  }
}
.target-list {
  padding-inline: 2px;
}
.save-inventory {
  margin-top: 12px;
  flex-wrap: wrap;
  .el-input {
    flex: 1 1 160px;
  }
}
</style>
