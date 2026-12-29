<template>
  <div class="target-picker">
    <div class="target-picker__controls">
      <span v-if="!labelled">{{ $t('OpsInventory.AccountMatchOrder') }}</span>
      <el-input-tag
        class="target-picker__accounts"
        :aria-label="$t('OpsInventory.AccountMatchOrder')"
        :model-value="order"
        :placeholder="`${$t('Username')} (${$t('EnterToContinue')})`"
        :disabled="saving || selecting || resolving"
        :delimiter="delimiter"
        :validate-event="false"
        save-on-blur
        draggable
        @update:model-value="setOrder"
      />
    </div>
    <div class="target-picker__help" :class="{ 'is-error': invalidOrder }">
      {{ invalidOrder ? $t('OpsInventory.InvalidRange') : $t('OpsInventory.AccountHint') }}
    </div>
    <div class="target-picker__assets">
      <el-button
        type="primary"
        plain
        :loading="resolving"
        :disabled="saving || invalidOrder"
        @click="selecting = true"
      >
        <i class="fa fa-plus" /> {{ $t('ResourceSelectDialogTitle', { resource: $t('Asset') }) }}
      </el-button>
    </div>
    <component
      :is="isTeam ? 'AssetSelectDialog' : 'UserAssetSelectDialog'"
      v-if="selecting"
      v-model:visible="selecting"
      :title="$t('ResourceSelectDialogTitle', { resource: $t('Asset') })"
      :base-url="assetUrl"
      :can-select="canSelect"
      :value="retry?.ids"
      :initial-rows="retry?.rows"
      plain-text-cells
      show-selected-items
      @confirm="confirm"
    />
  </div>
</template>

<script>
import AssetSelectDialog from '@/components/Apps/AssetSelect/dialog.vue'
import UserAssetSelectDialog from '@/components/Apps/GrantedAssets/UserAssetSelectDialog.vue'
import { INVENTORIES_URL, defaultAccountNames, idList, idOf } from '@/utils/jms/targets'
import { poolAssetsUrl } from '@/views/ops/Workspace/poolAssets'

export default {
  name: 'ExecutionTargetPicker',
  components: { AssetSelectDialog, UserAssetSelectDialog },
  props: {
    labelled: Boolean,
    saving: Boolean,
    excludeIds: { type: Array, default: () => [] }
  },
  emits: ['confirm'],
  data() {
    return {
      order: [],
      delimiter: /[,，\r\n]/,
      selecting: false,
      request: null,
      retry: null
    }
  },
  computed: {
    isTeam() {
      return this.$store.getters['opsWorkspace/perms'].isTeam
    },
    assetUrl() {
      return this.isTeam ? poolAssetsUrl() : '/api/v1/perms/users/self/assets/?is_active=true'
    },
    resolving() {
      return !!this.request
    },
    excluded() {
      return new Set(this.excludeIds)
    },
    invalidOrder() {
      return this.order.some((name) => name.length > 128 || /[,\n\r\0]/.test(name))
    }
  },
  watch: {
    selecting(visible) {
      if (!visible) this.retry = null
    }
  },
  beforeUnmount() {
    this.request?.abort()
  },
  methods: {
    canSelect(asset) {
      return asset.is_active !== false && !this.excluded.has(idOf(asset))
    },
    setOrder(names) {
      this.order = defaultAccountNames(names)
    },
    async confirm(ids, rows) {
      if (this.request || this.invalidOrder || this.saving) return
      const byId = new Map(rows.map((asset) => [idOf(asset), asset]))
      const selected = idList(ids).filter((id) => this.canSelect(byId.get(id) || { id }))
      if (!selected.length) return

      let accounts = {}
      if (this.order.length) {
        const controller = new AbortController()
        this.request = controller
        try {
          const result = await this.$axios.post(
            INVENTORIES_URL + 'match-accounts/',
            { assets: selected, accounts: [...this.order] },
            { signal: controller.signal }
          )
          if (controller.signal.aborted) return
          accounts = result.accounts
        } catch (error) {
          if (controller.signal.aborted) return
          // The shared dialog closes on confirm. Restore the selection for a retry.
          this.retry = { ids: selected, rows }
          this.selecting = true
          throw error
        } finally {
          this.request = null
        }
      }
      const targets = selected.map((id) => ({
        id,
        name: byId.get(id)?.name || id,
        address: byId.get(id)?.address || '',
        account: accounts[id] || ''
      }))
      this.$emit('confirm', targets)
    }
  }
}
</script>

<style lang="scss" scoped>
.target-picker {
  width: 100%;
  margin-bottom: 12px;
  &__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    line-height: 24px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  &__assets {
    margin-top: var(--form-section-gap, 14px);
    line-height: 1;
    i {
      margin-right: 5px;
    }
  }
  &__accounts {
    flex: 1 1 190px;
    min-height: 30px;
    min-width: 0;
  }
  &__help {
    margin-top: 5px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-secondary);
    &.is-error {
      color: var(--el-color-danger);
    }
  }
}
</style>
