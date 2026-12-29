<template>
  <IBox :title="$t('Assets')">
    <template #header>
      <div class="inventory-targets-tab__header">
        <span>{{ $t('Assets') }}</span>
        <el-button
          link
          type="primary"
          @click="showPreview = !showPreview"
          :aria-expanded="showPreview"
        >
          {{ $t('OpsInventory.Preview') }}
          <i :class="showPreview ? 'fa fa-angle-up' : 'fa fa-angle-down'" />
        </el-button>
      </div>
    </template>
    <InventoryTargets v-if="object.id" :key="object.id" :object="object" />
    <TargetsPreview
      v-if="showPreview"
      :error="previewError"
      :loading="previewLoading"
      :preview="preview"
      refreshable
      @refresh="loadPreview"
    >
      <template #extra>
        <el-radio-group v-model="previewOf" class="inventory-targets-tab__preview-of" size="small">
          <el-radio-button value="draft">{{ $t('OpsRevision.Draft') }}</el-radio-button>
          <el-radio-button :disabled="!object.latest_revision" value="latest">
            {{ latestLabel }}
          </el-radio-button>
        </el-radio-group>
      </template>
    </TargetsPreview>
  </IBox>
</template>

<script>
import { IBox } from '@/components'
import { revisionLabel } from '@/utils/jms/resourceRevisions'
import TargetsPreview from '../components/TargetsPreview.vue'
import InventoryTargets from './InventoryTargets.vue'

export default {
  name: 'InventoryTargetsTab',
  components: { IBox, InventoryTargets, TargetsPreview },
  props: { object: { type: Object, required: true } },
  data() {
    return {
      showPreview: false,
      previewOf: 'draft',
      preview: null,
      previewLoading: false,
      previewError: ''
    }
  },
  computed: {
    latestLabel() {
      const version = revisionLabel(this.object.latest_revision)
      return version
        ? this.$t('OpsRevision.LatestPublishedWith', { version })
        : this.$t('OpsRevision.LatestPublished')
    }
  },
  watch: {
    showPreview: 'loadPreview',
    previewOf: 'loadPreview',
    // Edits and publishing change what the preview shows.
    'object.definition': { deep: true, handler: 'loadPreview' },
    'object.latest_revision': 'loadPreview'
  },
  beforeUnmount() {
    this.previewRequest?.abort()
  },
  methods: {
    async loadPreview() {
      this.previewRequest?.abort()
      this.preview = null
      this.previewError = ''
      if (!this.showPreview || !this.object.id) {
        this.previewLoading = false
        return
      }
      const controller = new AbortController()
      this.previewRequest = controller
      this.previewLoading = true
      try {
        const preview = await this.$axios.get(
          `/api/v1/ops/inventories/${this.object.id}/preview/`,
          {
            params: { revision: this.previewOf },
            signal: controller.signal,
            disableFlashErrorMsg: true
          }
        )
        if (!controller.signal.aborted) this.preview = preview
      } catch (error) {
        if (controller.signal.aborted) return
        const data = error?.response?.data || {}
        this.previewError = String(data.detail || data.revision || error)
      } finally {
        if (!controller.signal.aborted) this.previewLoading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.inventory-targets-tab__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  i {
    margin-left: 6px;
  }
}
.inventory-targets-tab__preview-of {
  margin-bottom: 10px;
}
</style>
