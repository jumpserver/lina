<template>
  <Dialog
    v-model:visible="iVisible"
    :show-cancel="false"
    :show-confirm="false"
    :title="$t(kind === 'jobTemplate' ? 'OpsRevision.Diff' : 'OpsRevision.DiffTitle')"
    width="960px"
  >
    <div class="revision-diff__sides">
      <el-select v-model="iFrom" class="revision-diff__side" @change="load">
        <el-option v-for="item in sideOptions" :key="item.value" v-bind="item" />
      </el-select>
      <i class="fa fa-long-arrow-right" />
      <el-select v-model="iTo" class="revision-diff__side" @change="load">
        <el-option v-for="item in sideOptions" :key="item.value" v-bind="item" />
      </el-select>
    </div>
    <div v-loading="loading" class="revision-diff__body">
      <el-alert v-if="error" :closable="false" :title="error" show-icon type="error" />
      <template v-else-if="diff">
        <el-alert
          v-if="diff.truncated"
          :closable="false"
          :title="$t('OpsRevision.Truncated')"
          class="revision-diff__notice"
          show-icon
          type="warning"
        />
        <el-empty v-if="!rows.length && !files.length" :description="$t('OpsRevision.NoChanges')" />
        <template v-if="rows.length">
          <h4 class="revision-diff__heading">{{ $t('OpsRevision.ChangedFields') }}</h4>
          <div v-for="row in rows" :key="row.field" class="revision-diff__field">
            <div class="revision-diff__label">{{ row.label }}</div>
            <UnifiedDiff v-if="row.diff" :diff="row.diff" />
            <div v-else class="revision-diff__values">
              <div class="revision-diff__value is-from">
                <span class="revision-diff__side-name">{{ fromLabel }}</span>
                <pre>{{ row.from || '-' }}</pre>
              </div>
              <div class="revision-diff__value is-to">
                <span class="revision-diff__side-name">{{ toLabel }}</span>
                <pre>{{ row.to || '-' }}</pre>
              </div>
            </div>
          </div>
        </template>
        <template v-if="files.length">
          <h4 class="revision-diff__heading">
            {{ $t('OpsRevision.ChangedFiles', { count: files.length }) }}
          </h4>
          <el-collapse v-model="openFiles" class="revision-diff__files">
            <el-collapse-item v-for="file in files" :key="file.path" :name="file.path">
              <template #title>
                <span class="revision-diff__file">
                  <el-tag :type="statusTypes[file.status]" size="small" disable-transitions>
                    {{ statusLabels[file.status] }}
                  </el-tag>
                  <span class="revision-diff__path">{{ file.path }}</span>
                </span>
              </template>
              <div v-if="file.binary" class="revision-diff__binary">
                {{ $t('OpsRevision.Binary') }}
              </div>
              <UnifiedDiff v-else-if="file.diff" :diff="file.diff" />
              <div v-else class="revision-diff__binary">{{ $t('OpsRevision.DiffOmitted') }}</div>
            </el-collapse-item>
          </el-collapse>
        </template>
      </template>
    </div>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { useVModel } from '@/utils/vue/useVModel'
import {
  diffFieldRows,
  diffSideLabel,
  diffUrl,
  DRAFT,
  revisionsUrl
} from '@/utils/jms/resourceRevisions'
import { revisionOptionLabel } from '@/utils/jms/gitProjects'
import { bindingNamesOf, FILE_STATUS_TYPES, fileStatusLabels, revisionFieldLabels } from './labels'
import UnifiedDiff from './UnifiedDiff.vue'

// Compares two revisions of a resource, or a revision and the draft.
export default {
  name: 'RevisionDiffDialog',
  components: { Dialog, UnifiedDiff },
  props: {
    visible: { type: Boolean, default: false },
    kind: { type: String, required: true },
    resource: { type: Object, required: true },
    // Version numbers or `draft`; empty uses the latest revision against the draft.
    from: { type: [String, Number], default: '' },
    to: { type: [String, Number], default: '' }
  },
  emits: ['update:visible'],
  setup(props, { emit }) {
    return { iVisible: useVModel(props, emit, 'visible') }
  },
  data() {
    const latest = this.resource.latest_revision?.version
    return {
      iFrom: String(this.from || latest || DRAFT),
      iTo: String(this.to || DRAFT),
      revisions: [],
      bindingNames: {},
      diff: null,
      error: '',
      loading: false,
      openFiles: [],
      statusLabels: fileStatusLabels(this),
      statusTypes: FILE_STATUS_TYPES
    }
  },
  computed: {
    sideOptions() {
      if (this.kind === 'jobTemplate') {
        return this.revisions.map(({ version, date_created, creator }) => ({
          value: String(version),
          label: [toSafeLocalDateStr(date_created), creator?.name].filter(Boolean).join(' · ')
        }))
      }
      const draft = { value: DRAFT, label: this.$t('OpsRevision.Draft') }
      const versions = this.revisions.map((item) => ({
        value: String(item.version),
        label: revisionOptionLabel(item)
      }))
      return [draft, ...versions]
    },
    rows() {
      return diffFieldRows(this.diff, revisionFieldLabels(this), this.bindingNames)
    },
    files() {
      return this.diff?.files || []
    },
    fromLabel() {
      return this.sideLabel(this.diff?.from)
    },
    toLabel() {
      return this.sideLabel(this.diff?.to)
    }
  },
  async mounted() {
    this.revisions = await this.$axios.get(revisionsUrl(this.kind, this.resource.id))
    bindingNamesOf(this, this.kind, this.resource).then((names) => {
      this.bindingNames = names
    })
    await this.load()
  },
  methods: {
    sideLabel(side) {
      if (this.kind !== 'jobTemplate') return diffSideLabel(side, this.$t('OpsRevision.Draft'))
      return this.sideOptions.find((item) => item.value === String(side))?.label || '-'
    },
    async load() {
      this.loading = true
      this.error = ''
      try {
        const url = diffUrl(this.kind, this.resource.id, this.iFrom, this.iTo)
        this.diff = await this.$axios.get(url, { disableFlashErrorMsg: true })
        // Open small change sets right away; large ones stay folded.
        const files = this.diff.files || []
        this.openFiles = files.length <= 3 ? files.map((file) => file.path) : []
      } catch (error) {
        const data = error?.response?.data || {}
        this.error = String(data.revision || data.detail || error)
        this.diff = null
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.revision-diff__sides {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  color: var(--el-text-color-secondary);
}

.revision-diff__side {
  width: 280px;
}

.revision-diff__body {
  min-height: 120px;
}

.revision-diff__notice {
  margin-bottom: 12px;
}

.revision-diff__heading {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.revision-diff__field {
  margin-bottom: 12px;
}

.revision-diff__label {
  margin-bottom: 6px;
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.revision-diff__values {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.revision-diff__value {
  min-width: 0;
  padding: 6px 10px;
  border-radius: 4px;

  &.is-from {
    background: var(--el-color-danger-light-9);
  }

  &.is-to {
    background: var(--el-color-success-light-9);
  }

  pre {
    max-height: 240px;
    margin: 4px 0 0;
    overflow: auto;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
  }
}

.revision-diff__side-name {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.revision-diff__file {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.revision-diff__path {
  overflow: hidden;
  font-family: var(--el-font-family-mono, Menlo, Consolas, monospace);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.revision-diff__binary {
  color: var(--el-text-color-secondary);
}
</style>
