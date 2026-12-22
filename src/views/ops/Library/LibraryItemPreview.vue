<template>
  <Dialog
    :visible="true"
    :title="item.name"
    :show-cancel="false"
    :confirm-title="canCopy ? 'OpsLibrary.CopyToWorkspace' : 'Close'"
    width="760px"
    @confirm="canCopy ? $emit('copy', item) : $emit('close')"
    @update:visible="!$event && $emit('close')"
  >
    <div v-loading="loading">
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item :label="$t('Type')">
          {{ item.resource_type?.label }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('OpsLibrary.Publisher')">
          {{ item.publisher?.name || item.created_by || '-' }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('OpsLibrary.Copies')">
          {{ item.copies ?? 0 }}
        </el-descriptions-item>
        <el-descriptions-item :label="$t('DateCreated')">{{ dateCreated }}</el-descriptions-item>
        <el-descriptions-item :label="$t('Comment')" :span="2">
          {{ item.comment || '-' }}
        </el-descriptions-item>
        <el-descriptions-item v-if="isAdhoc" :label="$t('Module')" :span="2">
          {{ content.module || '-' }}
        </el-descriptions-item>
      </el-descriptions>

      <template v-if="isAdhoc">
        <h4 class="ops-library-preview__title">{{ $t('OpsLibrary.Script') }}</h4>
        <pre class="ops-library-preview__code">{{ content.args || '' }}</pre>
      </template>
      <el-alert v-else type="info" :closable="false" class="ops-library-preview__note">
        {{ $t('OpsLibrary.PlaybookFilesHelp') }}
      </el-alert>

      <h4 class="ops-library-preview__title">{{ $t('Variable') }}</h4>
      <el-table :data="variables" size="small" :empty-text="$t('NoData')">
        <el-table-column :label="$t('Name')" prop="name" min-width="120" />
        <el-table-column :label="$t('VariableName')" prop="var_name" min-width="120" />
        <el-table-column :label="$t('DefaultValue')" prop="default_value" min-width="120" />
        <el-table-column :label="$t('OpsLibrary.VariableRequired')" width="90">
          <template #default="{ row }">{{ row.required ? $t('Yes') : $t('No') }}</template>
        </el-table-column>
        <el-table-column :label="$t('Tip')" prop="tips" min-width="120" show-overflow-tooltip />
      </el-table>
    </div>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { libraryItemUrl, resourceTypeOf } from './library'

// The snapshot of a market template: module and script of ad hoc commands, variables of both.
export default {
  name: 'LibraryItemPreview',
  components: { Dialog },
  props: {
    item: { type: Object, required: true },
    canCopy: { type: Boolean, default: false }
  },
  emits: ['close', 'copy'],
  data() {
    return {
      loading: false,
      detail: null
    }
  },
  computed: {
    current() {
      return this.detail || this.item
    },
    content() {
      return this.current.content || {}
    },
    variables() {
      return Array.isArray(this.content.variables) ? this.content.variables : []
    },
    isAdhoc() {
      return resourceTypeOf(this.item) === 'adhoc'
    },
    dateCreated() {
      return this.item.date_created ? toSafeLocalDateStr(this.item.date_created) : '-'
    }
  },
  async created() {
    // List rows include the content too; reload in case the row is stale.
    this.loading = true
    try {
      this.detail = await this.$axios.get(libraryItemUrl(this.item.id))
    } finally {
      this.loading = false
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-library-preview__title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 500;
}

.ops-library-preview__note {
  margin-top: 16px;
}

.ops-library-preview__code {
  max-height: 320px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  font-family: var(--el-font-family-mono, monospace);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
