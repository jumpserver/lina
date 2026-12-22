<template>
  <Dialog
    :visible="true"
    :title="isApprove ? $t('OpsWorkspace.ApproveRequest') : $t('OpsWorkspace.RejectRequest')"
    :confirm-title="isApprove ? 'OpsWorkspace.Approve' : 'Reject'"
    :confirm-type="isApprove ? 'primary' : 'danger'"
    :disabled-status="submitting"
    width="560px"
    @cancel="$emit('close')"
    @confirm="submit"
    @update:visible="!$event && $emit('close')"
  >
    <el-descriptions :column="1" border size="small" class="ops-workspace-process__summary">
      <el-descriptions-item :label="$t('Workspace')">
        {{ request.workspace?.name || '-' }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('Applicant')">
        {{ request.applicant_display || '-' }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('Assets')">{{ assetNames }}</el-descriptions-item>
      <el-descriptions-item :label="$t('Accounts')">
        {{ (request.accounts || []).join(', ') || '-' }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('Reason')">
        {{ request.reason || '-' }}
      </el-descriptions-item>
    </el-descriptions>
    <el-form label-position="top" @submit.prevent>
      <el-form-item v-if="isApprove" :label="$t('DateExpired')">
        <el-date-picker
          v-model="form.date_expired"
          type="datetime"
          clearable
          :placeholder="$t('OpsWorkspace.NeverExpires')"
          style="width: 100%"
        />
        <div class="help-block">{{ $t('OpsWorkspace.ApproveExpirationHelp') }}</div>
      </el-form-item>
      <el-form-item :label="$t('Comment')">
        <el-input
          v-model="form.comment"
          type="textarea"
          :rows="3"
          maxlength="1024"
          show-word-limit
        />
      </el-form-item>
    </el-form>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import { buildProcessPayload } from '../payloads'

const URL = '/api/v1/ops/workspace-asset-requests/'

// Approvers approve a pending asset request (optionally changing its expiration) or reject it.
export default {
  name: 'WorkspaceAssetRequestProcessDialog',
  components: { Dialog },
  props: {
    action: { type: String, required: true },
    request: { type: Object, required: true }
  },
  emits: ['close', 'processed'],
  data() {
    return {
      submitting: false,
      form: {
        comment: '',
        date_expired: this.request.date_expired ? new Date(this.request.date_expired) : null
      }
    }
  },
  computed: {
    isApprove() {
      return this.action === 'approve'
    },
    assetNames() {
      return (this.request.assets || []).map((asset) => asset.name).join(', ') || '-'
    }
  },
  methods: {
    async submit() {
      const value = {
        comment: this.form.comment,
        date_expired: this.form.date_expired ? this.form.date_expired.toISOString() : null
      }
      this.submitting = true
      try {
        // The request names its workspace: never send the workbench selection.
        const data = await this.$axios.post(
          `${URL}${this.request.id}/${this.action}/`,
          buildProcessPayload(this.action, value),
          { workspace: false }
        )
        this.$message.success(
          this.$t(
            this.isApprove ? 'OpsWorkspace.RequestApprovedMsg' : 'OpsWorkspace.RequestRejectedMsg'
          )
        )
        this.$emit('processed', data)
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-process__summary {
  margin-bottom: 16px;
}
</style>
