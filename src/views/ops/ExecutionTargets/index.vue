<template>
  <div class="target-picker" :class="{ 'is-compact': compact }">
    <AccountMatchOrder
      v-if="!compact"
      v-model:fallback="fallback"
      :order="order"
      :labelled="labelled"
      :disabled="saving || selecting || resolving"
      :invalid-order="invalidOrder"
      @change="setOrder"
    />
    <div class="target-picker__assets">
      <el-button
        :type="quickAction ? 'default' : 'primary'"
        :plain="!quickAction"
        :loading="resolving"
        :disabled="saving || (!compact && invalidOrder)"
        @click="selecting = true"
      >
        <el-icon v-if="quickAction"><Plus /></el-icon>
        <i v-else class="fa fa-plus" />
        {{ buttonLabel || $t('ResourceSelectDialogTitle', { resource: $t('Asset') }) }}
      </el-button>
    </div>
    <component
      :is="isTeam ? 'AssetSelectDialog' : 'UserAssetSelectDialog'"
      v-if="selecting"
      v-model:visible="selecting"
      :title="$t('ResourceSelectDialogTitle', { resource: $t('Asset') })"
      :base-url="assetUrl"
      :can-select="canSelect"
      v-bind="quickAction && !isTeam ? { nodeValue: retry?.nodes || [], pageSize: 50 } : {}"
      :value="retry?.ids"
      :initial-rows="retry?.rows"
      plain-text-cells
      show-selected-items
      :confirm-title="nextStep ? 'NextStep' : 'Confirm'"
      :show-confirm="!invalidOrder"
      @confirm="confirm"
    >
      <template v-if="compact" #before-table>
        <AccountMatchOrder
          v-model:fallback="fallback"
          class="picker-priority"
          :order="order"
          :invalid-order="invalidOrder"
          @change="setOrder"
        />
      </template>
    </component>
  </div>
</template>

<script>
import AccountMatchOrder from './AccountMatchOrder.vue'
import AssetSelectDialog from '@/components/Apps/AssetSelect/dialog.vue'
import UserAssetSelectDialog from '@/components/Apps/GrantedAssets/UserAssetSelectDialog.vue'
import { INVENTORIES_URL, defaultAccountNames, idList, idOf } from '@/utils/jms/targets'
import { poolAssetsUrl } from '@/views/ops/Workspace/poolAssets'

export default {
  name: 'ExecutionTargetPicker',
  components: { AccountMatchOrder, AssetSelectDialog, UserAssetSelectDialog },
  props: {
    labelled: Boolean,
    compact: Boolean,
    quickAction: { type: String, default: '' },
    nextStep: Boolean,
    buttonLabel: { type: String, default: '' },
    saving: Boolean,
    excludeIds: { type: Array, default: () => [] }
  },
  emits: ['confirm', 'resolving'],
  data() {
    return {
      order: [],
      fallback: 'manual',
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
      if (this.isTeam) return poolAssetsUrl(this.quickAction || 'execute')
      const base = '/api/v1/perms/users/self/assets/?is_active=true'
      return this.quickAction === 'upload' ? base + '&category__in!=database,web' : base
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
    async confirm(ids, rows, nodes = []) {
      if (this.request || this.invalidOrder || this.saving) return
      const byId = new Map(rows.map((asset) => [idOf(asset), asset]))
      // A quick run assigns an exact username to each reviewed asset, including node members.
      const expanded = this.quickAction ? [...ids, ...nodes.flatMap((node) => node.assetIds)] : ids
      const selected = idList(expanded).filter((id) => this.canSelect(byId.get(id) || { id }))
      if (!selected.length) return

      let accounts = {}
      let refs = {}
      let options
      const autoSelect = this.fallback !== 'manual'
      if (this.quickAction || this.order.length || autoSelect) {
        const controller = new AbortController()
        this.request = controller
        if (this.quickAction) this.$emit('resolving', true)
        try {
          const result = await this.$axios.post(
            this.quickAction ? '/api/v1/ops/quick-accounts/' : INVENTORIES_URL + 'match-accounts/',
            {
              assets: selected,
              ...(this.quickAction && { action: this.quickAction }),
              accounts: [...this.order],
              ...(autoSelect && { fallback: this.fallback })
            },
            { signal: controller.signal }
          )
          if (controller.signal.aborted) return
          accounts = result.accounts
          refs = result.refs || {}
          options = result.options
        } catch (error) {
          if (controller.signal.aborted) return
          // The shared dialog closes on confirm. Restore the selection for a retry.
          this.retry = this.quickAction ? { ids, rows, nodes } : { ids: selected, rows }
          this.selecting = true
          throw error
        } finally {
          this.request = null
          if (this.quickAction) this.$emit('resolving', false)
        }
      }
      const targets = selected.map((id) => ({
        id,
        name: byId.get(id)?.name || refs[id]?.name || id,
        address: byId.get(id)?.address || refs[id]?.address || '',
        account: accounts[id] || ''
      }))
      if (this.quickAction) this.$emit('confirm', targets, options)
      else this.$emit('confirm', targets)
    }
  }
}
</script>

<style lang="scss" scoped>
.target-picker {
  width: 100%;
  margin-bottom: 12px;
  &.is-compact &__assets {
    margin-top: 0;
  }
  &__assets {
    margin-top: var(--form-section-gap, 14px);
    line-height: 1;
    i {
      margin-right: 5px;
    }
  }
}
.picker-priority {
  padding: 10px 12px;
  margin-bottom: 10px;
  background: var(--el-bg-color);
  border-radius: var(--list-corner-radius, 4px);
}
</style>
