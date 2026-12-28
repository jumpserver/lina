<template>
  <div class="template-targets">
    <div class="template-targets__line">
      <span class="template-targets__key">{{
        inventory ? $t('OpsInventory.Title') : $t('OpsInventory.TargetSource')
      }}</span>
      <span v-if="inventory">
        <router-link
          v-if="inventory.id"
          :to="{ name: 'InventoryDetail', params: { id: inventory.id } }"
        >
          {{ inventory.name || inventory.id }}
        </router-link>
        <el-tag class="template-targets__pin" disable-transitions size="small" type="info">
          {{ pinText }}
        </el-tag>
      </span>
      <span v-else>{{ $t('OpsInventory.InlineTargets') }}</span>
    </div>
    <div v-if="targetGroup" class="template-targets__line">
      <span class="template-targets__key">{{ $t('OpsInventory.TargetGroup') }}</span>
      <code>@{{ targetGroup }}</code>
    </div>
    <TargetsView
      v-if="!inventory"
      :definition="template.targets || {}"
      :refs="template.target_refs || {}"
    />
    <div v-if="accountMode !== 'inventory'" class="template-targets__line">
      <span class="template-targets__key">{{ $t('OpsInventory.ExecutionAccount') }}</span>
      <span>{{ modeLabel }} · {{ $t('OpsInventory.DefaultAccount') }} {{ template.runas }}</span>
    </div>
    <TargetsView
      v-if="template.account_overrides?.length"
      :definition="{ ranges: template.account_overrides }"
      :refs="template.target_refs || {}"
    />
  </div>
</template>

<script>
import TargetsView from './TargetsView.vue'

// Where a job template's targets come from: an inventory (pinned or the latest published
// revision), or its inline targets, shown by name.
export default {
  name: 'TemplateTargetsSummary',
  components: { TargetsView },
  props: {
    template: { type: Object, default: () => ({}) }
  },
  computed: {
    accountMode() {
      return this.template.account_mode?.value || this.template.account_mode
    },
    modeLabel() {
      const mode = this.accountMode
      if (mode === 'uniform') return this.$t('OpsInventory.Uniform')
      if (mode === 'custom') return this.$t('OpsInventory.Custom')
      return this.$t('OpsInventory.Inherit')
    },
    inventory() {
      const value = this.template.inventory
      if (!value) return null
      return typeof value === 'object' ? value : { id: value, name: '' }
    },
    pinText() {
      const version = this.template.inventory_revision
      return version ? `v${version}` : this.$t('OpsRevision.LatestPublished')
    },
    targetGroup() {
      const type = this.template.type?.value ?? this.template.type
      return type === 'adhoc' ? this.template.target_group || '' : ''
    }
  }
}
</script>

<style lang="scss" scoped>
.template-targets {
  font-size: 13px;
  line-height: 24px;
}

.template-targets__line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.template-targets__key {
  flex: 0 0 72px;
  color: var(--el-text-color-secondary);
}

.template-targets__pin {
  margin-left: 8px;
}
</style>
