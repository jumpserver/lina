<template>
  <Dialog
    v-model:visible="iVisible"
    :title="$t('OpsRevision.PublishTitle')"
    confirm-title="OpsRevision.Publish"
    :disabled-status="submitting"
    width="560px"
    @confirm="submit"
  >
    <el-alert
      :closable="false"
      :title="$t('OpsRevision.PublishHelp')"
      class="publish-dialog__help"
      show-icon
      type="info"
    />
    <el-form label-position="top" @submit.prevent>
      <el-form-item :label="$t('OpsRevision.NextVersion')">
        <span class="publish-dialog__version">{{ nextVersion }}</span>
        <el-button v-if="resource.latest_revision" link type="primary" @click="comparing = true">
          {{ $t('OpsRevision.ViewChanges') }}
        </el-button>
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
    :resource="resource"
  />
</template>

<script>
import Dialog from '@/components/Dialog'
import { useVModel } from '@/utils/vue/useVModel'
import { publishUrl, revisionLabel } from '@/utils/jms/resourceRevisions'
import RevisionDiffDialog from './RevisionDiffDialog.vue'
import { responseErrorText } from '../Binding/messages'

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
      comparing: false
    }
  },
  computed: {
    nextVersion() {
      return revisionLabel((this.resource.latest_revision?.version || 0) + 1)
    }
  },
  methods: {
    async submit() {
      if (this.submitting) return
      this.submitting = true
      this.error = ''
      try {
        const url = publishUrl(this.kind, this.resource.id)
        const body = { changelog: this.changelog.trim() }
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
</style>
