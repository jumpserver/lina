<template>
  <PublishDialog
    v-if="dialog === 'publish'"
    v-model:visible="dialogVisible"
    :kind="kind"
    :resource="resource"
    @published="onChanged"
  />
  <RevisionDiffDialog
    v-else-if="dialog === 'diff'"
    v-model:visible="dialogVisible"
    :from="diffSides.from"
    :kind="kind"
    :resource="resource"
    :to="diffSides.to"
  />
  <RevisionViewDialog
    v-else-if="dialog === 'view'"
    v-model:visible="dialogVisible"
    :can-edit="canEdit"
    :kind="kind"
    :resource="resource"
    :version="viewVersion"
    :code-version="codeVersion"
    @diff="compare"
    @revert="revert"
  />
</template>

<script>
import { revertDraftUrl, revisionLabel } from '@/utils/jms/resourceRevisions'
import PublishDialog from './PublishDialog.vue'
import RevisionDiffDialog from './RevisionDiffDialog.vue'
import RevisionViewDialog from './RevisionViewDialog.vue'

// Dialogs for publishing, comparing, viewing and reverting revisions; open them with
// the methods through a template ref. Emits `changed` when the resource changed.
export default {
  name: 'RevisionActions',
  components: { PublishDialog, RevisionDiffDialog, RevisionViewDialog },
  props: {
    kind: { type: String, required: true },
    resource: { type: Object, required: true },
    canEdit: { type: Boolean, default: false }
  },
  emits: ['changed'],
  data() {
    return { dialog: '', dialogVisible: false, diffSides: {}, viewVersion: 0, codeVersion: null }
  },
  watch: {
    dialogVisible(visible) {
      if (!visible) this.dialog = ''
    }
  },
  methods: {
    open(dialog) {
      // Re-create the dialog so it loads fresh data each time.
      this.dialog = ''
      this.$nextTick(() => {
        this.dialog = dialog
        this.dialogVisible = true
      })
    },
    publish() {
      this.open('publish')
    },
    diff(from = '', to = '') {
      this.diffSides = { from, to }
      this.open('diff')
    },
    view(version, codeVersion) {
      this.codeVersion = codeVersion
      this.viewVersion = version
      this.open('view')
    },
    compare(version) {
      if (this.kind !== 'jobTemplate') return this.diff(version, 'draft')
      const current = this.resource.latest_revision.version
      return this.diff(version === current ? version - 1 : version, current)
    },
    async revert(version) {
      const label = revisionLabel(version)
      const body = { version }
      const isJob = this.kind === 'jobTemplate'
      if (isJob) body.edit_hash = this.resource.edit_hash ?? ''
      try {
        await this.$confirm(
          isJob
            ? this.$t('OpsJobConsole.RestoreCodeConfirm')
            : this.$t('OpsRevision.RevertDraftConfirm', { version: label }),
          this.$t(isJob ? 'OpsJobConsole.RestoreCode' : 'OpsRevision.RevertDraft'),
          { type: 'warning', confirmButtonClass: 'el-button--warning' }
        )
      } catch {
        return
      }
      try {
        await this.$axios.post(revertDraftUrl(this.kind, this.resource.id), body)
      } catch (error) {
        if (error.response?.data?.code === 'job_draft_conflict') {
          this.$message.warning(this.$t('OpsJobConsole.RevertConflict'))
        }
        return
      }
      this.$message.success(
        isJob
          ? this.$t('UpdateSuccessMsg')
          : this.$t('OpsRevision.RevertDraftDone', { version: label })
      )
      this.dialogVisible = false
      this.onChanged()
    },
    onChanged(revision) {
      this.$emit('changed', revision)
    }
  }
}
</script>
