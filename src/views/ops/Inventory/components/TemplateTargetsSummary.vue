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
    <div
      v-if="inventory || targetGroup || template.run_options?.prompt_target_group"
      class="template-targets__line"
    >
      <span class="template-targets__key">{{ $t('OpsInventory.TargetGroup') }}</span>
      <span v-if="template.run_options?.prompt_target_group">{{
        $t('OpsInventory.GroupAtRun')
      }}</span>
      <code v-else>{{ targetGroup ? '@' + targetGroup : 'all' }}</code>
      <el-button
        v-if="inventory && template.id"
        link
        type="primary"
        :aria-expanded="showPreview"
        @click="togglePreview"
      >
        {{ $t('OpsInventory.Preview') }}
        <el-icon><ArrowUp v-if="showPreview" /><ArrowDown v-else /></el-icon>
      </el-button>
    </div>
    <TargetsPreview
      v-if="showPreview"
      :preview="preview"
      :loading="loading"
      :error="error"
      refreshable
      @refresh="loadPreview"
    />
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
import { responseErrorText } from '@/views/ops/Binding/messages'
import TargetsPreview from './TargetsPreview.vue'
import TargetsView from './TargetsView.vue'

// Where a job template's targets come from: an inventory (pinned or the latest published
// revision), or its inline targets, shown by name.
export default {
  name: 'TemplateTargetsSummary',
  components: { TargetsView, TargetsPreview },
  props: {
    template: { type: Object, default: () => ({}) }
  },
  data() {
    return { showPreview: false, preview: null, loading: false, error: '', request: 0 }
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
      return this.template.target_group || ''
    }
  },
  watch: {
    template() {
      this.request++
      this.showPreview = false
    }
  },
  methods: {
    togglePreview() {
      this.showPreview = !this.showPreview
      if (this.showPreview) this.loadPreview()
    },
    async loadPreview() {
      const seq = ++this.request
      this.preview = null
      this.error = ''
      this.loading = true
      try {
        const result = await this.$axios.get(
          `/api/v1/ops/job-templates/${this.template.id}/preview-targets/`,
          {
            disableFlashErrorMsg: true
          }
        )
        if (seq === this.request) this.preview = result
      } catch (error) {
        if (seq === this.request) {
          this.error = responseErrorText(error.response?.data) || String(error)
        }
      } finally {
        if (seq === this.request) this.loading = false
      }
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
