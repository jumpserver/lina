<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <IBox :title="$t('OpsInventory.Targets')">
      <TargetsView :definition="object.definition" :refs="object.refs || {}" />
    </IBox>
    <IBox :title="$t('OpsVariableSet.Reference')">
      <BindingsSummary
        :variable-sets="object.variable_sets || []"
        :credentials="object.credentials || []"
      />
    </IBox>
    <template #right>
      <TargetsPreview
        :error="previewError"
        :loading="previewLoading"
        :preview="preview"
        refreshable
        @refresh="loadPreview"
      >
        <template #extra>
          <el-radio-group v-model="previewOf" class="inventory-info__preview-of" size="small">
            <el-radio-button value="draft">{{ $t('OpsRevision.Draft') }}</el-radio-button>
            <el-radio-button :disabled="!object.latest_revision" value="latest">
              {{ latestLabel }}
            </el-radio-button>
          </el-radio-group>
        </template>
      </TargetsPreview>
      <ActionPanel :count="usedBy.length" :title="$t('OpsCredential.UsedBy')" icon="nav-template">
        <UsedBy :items="usedBy" />
      </ActionPanel>
    </template>
  </TwoCol>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import { IBox } from '@/components'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { revisionLabel } from '@/utils/jms/resourceRevisions'
import BindingsSummary from '@/views/ops/Binding/BindingsSummary.vue'
import UsedBy from '@/views/ops/Binding/UsedBy.vue'
import TargetsPreview from '../components/TargetsPreview.vue'
import TargetsView from '../components/TargetsView.vue'

export default {
  components: {
    BindingsSummary,
    ActionPanel,
    AutoDetailCard,
    IBox,
    TargetsPreview,
    TargetsView,
    TwoCol,
    UsedBy
  },
  props: {
    object: { type: Object, default: () => ({}) }
  },
  data() {
    return {
      url: `/api/v1/ops/inventories/${this.object.id}/`,
      excludes: [
        'definition',
        'variable_sets',
        'credentials',
        'refs',
        'used_by',
        'workspace_id',
        'summary',
        'has_unpublished_changes'
      ],
      previewOf: 'draft',
      preview: null,
      previewLoading: false,
      previewError: ''
    }
  },
  computed: {
    usedBy() {
      return this.object.used_by || []
    },
    latestLabel() {
      const version = revisionLabel(this.object.latest_revision)
      return version
        ? this.$t('OpsRevision.LatestPublishedWith', { version })
        : this.$t('OpsRevision.LatestPublished')
    }
  },
  watch: {
    previewOf: 'loadPreview',
    // Edits and publishing change what the preview shows.
    'object.definition': { deep: true, handler: 'loadPreview' },
    'object.latest_revision': 'loadPreview'
  },
  mounted() {
    this.loadPreview()
  },
  methods: {
    async loadPreview() {
      if (!this.object.id) return
      this.previewLoading = true
      try {
        this.preview = await this.$axios.get(`${this.url}preview/`, {
          params: { revision: this.previewOf },
          disableFlashErrorMsg: true
        })
        this.previewError = ''
      } catch (error) {
        const data = error?.response?.data || {}
        this.previewError = String(data.detail || data.revision || error)
      } finally {
        this.previewLoading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.inventory-info__preview-of {
  margin-bottom: 10px;
}
</style>
