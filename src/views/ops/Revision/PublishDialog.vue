<template>
  <Dialog
    v-model:visible="iVisible"
    :title="$t('OpsRevision.PublishTitle')"
    :confirm-title="$t(conflict ? 'OpsJobConsole.ReviewLatest' : 'OpsRevision.Publish')"
    :disabled-status="submitting"
    width="560px"
    @confirm="conflict ? reviewLatest() : submit()"
  >
    <el-alert
      :closable="false"
      :title="$t(conflict ? 'OpsJobConsole.PublishConflict' : 'OpsRevision.PublishHelp')"
      class="publish-dialog__help"
      show-icon
      :type="conflict ? 'warning' : 'info'"
    />
    <el-form label-position="top" @submit.prevent>
      <el-form-item :label="$t('OpsRevision.NextVersion')">
        <span class="publish-dialog__version">{{ nextVersion }}</span>
        <el-button
          v-if="draft.latest_revision && !conflict"
          link
          type="primary"
          @click="comparing = true"
        >
          {{ $t('OpsRevision.ViewChanges') }}
        </el-button>
      </el-form-item>
      <el-form-item v-if="draft.draft_schedule || latest?.draft_schedule" :label="$t('Plan')">
        <template v-if="latest && planText(latest) !== planText(draft)">
          <del>{{ planText(draft) }}</del>
          <i class="fa fa-long-arrow-right publish-dialog__arrow" />
          <strong>{{ planText(latest) }}</strong>
        </template>
        <span v-else>{{ draftPlan }}</span>
      </el-form-item>
      <el-form-item :label="$t('OpsRevision.Changelog')" :error="error">
        <el-input
          v-model="changelog"
          :autosize="{ minRows: 3, maxRows: 8 }"
          :placeholder="$t('OpsRevision.ChangelogPlaceholder')"
          maxlength="1024"
          show-word-limit
          type="textarea"
        />
      </el-form-item>
    </el-form>
  </Dialog>
  <RevisionDiffDialog
    v-if="comparing"
    v-model:visible="comparing"
    :kind="kind"
    :resource="latest || draft"
    :review="conflict"
    @loaded="onReviewed"
  />
</template>

<script>
import Dialog from '@/components/Dialog'
import { useVModel } from '@/utils/vue/useVModel'
import { publishUrl, resourceUrl, revisionLabel } from '@/utils/jms/resourceRevisions'
import RevisionDiffDialog from './RevisionDiffDialog.vue'
import { responseErrorText } from '../Binding/messages'
import { revisionScheduleText } from '../Job/schedule'

// Publishes the draft of a script, project or job template as a new revision.
export default {
  name: 'PublishDialog',
  components: { Dialog, RevisionDiffDialog },
  props: {
    visible: { type: Boolean, default: false },
    kind: { type: String, required: true },
    resource: { type: Object, required: true }
  },
  emits: ['update:visible', 'published'],
  setup(props, { emit }) {
    return { iVisible: useVModel(props, emit, 'visible') }
  },
  data() {
    return {
      changelog: '',
      error: '',
      submitting: false,
      comparing: false,
      draft: { ...this.resource },
      conflict: false,
      latest: null
    }
  },
  computed: {
    draftPlan() {
      const schedule = this.planText(this.draft)
      return this.draft.schedule_paused_reason && this.draft.draft_schedule?.is_periodic
        ? this.$t('OpsJobConsole.PausedPlanHelp', { schedule })
        : schedule
    },
    nextVersion() {
      return revisionLabel((this.draft.latest_revision?.version || 0) + 1)
    }
  },
  methods: {
    planText(job) {
      return revisionScheduleText(job.draft_schedule || job, this.$t, job.owner)
    },
    async loadLatest() {
      this.latest = await this.$axios.get(resourceUrl(this.kind, this.draft.id)).catch(() => null)
    },
    async reviewLatest() {
      if (!this.latest) await this.loadLatest()
      if (this.latest) this.comparing = true
    },
    onReviewed() {
      if (!this.comparing || !this.latest) return
      this.draft = this.latest
      this.latest = null
      this.conflict = false
    },
    async submit() {
      if (this.submitting || this.conflict) return
      this.submitting = true
      this.error = ''
      try {
        const url = publishUrl(this.kind, this.draft.id)
        const body = { changelog: this.changelog.trim() }
        if (this.kind === 'jobTemplate') body.edit_hash = this.draft.edit_hash ?? ''
        const response = await this.$axios.post(url, body, { raw: 1, disableFlashErrorMsg: true })
        const revision = response.data
        const label = revisionLabel(revision)
        if (response.status === 201) {
          this.$message.success(this.$t('OpsRevision.PublishedMsg', { version: label }))
        } else {
          this.$message.info(this.$t('OpsRevision.NothingToPublish', { version: label }))
        }
        this.$emit('published', revision)
        this.iVisible = false
      } catch (error) {
        if (error.response?.data?.code === 'job_draft_conflict') {
          this.conflict = true
          await this.loadLatest()
          return
        }
        this.error = responseErrorText(error?.response?.data) || String(error)
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.publish-dialog__help {
  margin-bottom: 16px;
}

.publish-dialog__version {
  margin-right: 12px;
  font-weight: 600;
}

.publish-dialog__arrow {
  margin-inline: 12px;
  color: var(--el-text-color-secondary);
}
</style>
