<template>
  <Dialog
    v-model:visible="iVisible"
    :show-cancel="false"
    :show-confirm="false"
    :title="
      isJob
        ? $t('OpsJobConsole.ChangeHistory')
        : $t('OpsRevision.RevisionTitle', { version: label })
    "
    width="860px"
  >
    <div v-loading="!revision" class="revision-view">
      <template v-if="revision">
        <div class="revision-view__meta">
          <span>{{ revision.creator?.name || '-' }}</span>
          <span>{{ date }}</span>
          <span v-if="isJob && codeVersion">{{ $t('Command') }} v{{ codeVersion }}</span>
          <span v-if="!isJob && revision.changelog" class="revision-view__changelog">
            {{ revision.changelog }}
          </span>
        </div>
        <div v-for="row in rows" :key="row.field" class="revision-view__row">
          <div class="revision-view__label">{{ row.label }}</div>
          <pre class="revision-view__value">{{ row.value || '-' }}</pre>
        </div>
        <div v-if="files.length" class="revision-view__row">
          <div class="revision-view__label">
            {{ $t('OpsRevision.FilesCount', { count: files.length }) }}
          </div>
          <pre class="revision-view__value">{{ files.join('\n') }}</pre>
        </div>
      </template>
    </div>
    <template #footer>
      <el-button
        v-if="!isJob || resource.latest_revision?.version > 1"
        @click="$emit('diff', version)"
      >
        {{ $t(isJob ? 'OpsRevision.Diff' : 'OpsRevision.CompareWithDraft') }}
      </el-button>
      <el-button
        v-if="canEdit && (!isJob || canRestoreCode)"
        type="warning"
        @click="$emit('revert', version)"
      >
        {{ $t(isJob ? 'OpsJobConsole.RestoreCode' : 'OpsRevision.RevertDraft') }}
      </el-button>
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { useVModel } from '@/utils/vue/useVModel'
import { formatFieldValue, revisionLabel, revisionUrl } from '@/utils/jms/resourceRevisions'
import { bindingNamesOf, revisionFieldLabels } from './labels'

// The content of one published revision.
export default {
  name: 'RevisionViewDialog',
  components: { Dialog },
  props: {
    visible: { type: Boolean, default: false },
    kind: { type: String, required: true },
    resource: { type: Object, required: true },
    version: { type: Number, required: true },
    codeVersion: { type: Number, default: null },
    canEdit: { type: Boolean, default: false }
  },
  emits: ['update:visible', 'diff', 'revert'],
  setup(props, { emit }) {
    return { iVisible: useVModel(props, emit, 'visible') }
  },
  data() {
    return { revision: null, bindingNames: {} }
  },
  computed: {
    isJob() {
      return this.kind === 'jobTemplate'
    },
    canRestoreCode() {
      const content = this.revision?.content
      const source = this.resource.code_source
      return Boolean(
        content?.type === 'adhoc' &&
        !content.script &&
        !content.project &&
        source &&
        !source.name &&
        !this.resource.has_unpublished_changes &&
        this.version !== this.resource.latest_revision?.version &&
        (this.codeVersion !== source.version || !content.code_version)
      )
    },
    label() {
      return revisionLabel(this.version)
    },
    date() {
      return toSafeLocalDateStr(this.revision?.date_created)
    },
    rows() {
      const labels = revisionFieldLabels(this)
      const content = this.revision?.content || {}
      return Object.keys(content)
        .filter((field) => field !== 'files' && field !== 'code_version')
        .map((field) => ({
          field,
          label: labels[field] || field,
          value: formatFieldValue(field, content[field], this.bindingNames)
        }))
        .filter((row) => !this.isJob || row.value)
    },
    files() {
      return Object.keys(this.revision?.content?.files || {}).sort()
    }
  },
  async mounted() {
    bindingNamesOf(this, this.kind, this.resource).then((names) => {
      this.bindingNames = names
    })
    this.revision = await this.$axios.get(revisionUrl(this.kind, this.resource.id, this.version))
  }
}
</script>

<style lang="scss" scoped>
.revision-view {
  min-height: 120px;
}

.revision-view__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  color: var(--el-text-color-secondary);
}

.revision-view__changelog {
  color: var(--el-text-color-primary);
}

.revision-view__row {
  display: grid;
  grid-template-columns: 140px 1fr;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.revision-view__label {
  color: var(--el-text-color-secondary);
}

.revision-view__value {
  max-height: 260px;
  margin: 0;
  overflow: auto;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
