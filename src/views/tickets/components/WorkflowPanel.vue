<template>
  <IBox
    v-if="object.workflow_instance || canReapply"
    v-loading="loading && !instance"
    title="WFProgress"
    class="workflow-panel"
  >
    <template #header>
      <div class="workflow-heading">
        <strong>{{ $t('WFProgress') }}</strong>
        <el-tag
          v-if="instance"
          :type="deadlinePassed ? 'warning' : stateTone(instance.state)"
          effect="light"
        >
          {{ $t(deadlinePassed ? 'WFTimeoutPending' : stateLabels[instance.state]) }}
        </el-tag>
        <span v-if="instance && !instance.workflow_is_system" class="workflow-identity hint">
          <span v-if="instance.workflow_name || object.workflow?.name"
            >{{ instance.workflow_name || object.workflow.name }} · </span
          >{{ $t('WFVersion') }} {{ instance.version_number }}
        </span>
        <el-button
          v-if="object.workflow_instance"
          link
          :loading="refreshing"
          :disabled="loading"
          @click="load(true)"
        >
          <el-icon v-if="!refreshing"><Refresh /></el-icon>{{ $t('Refresh') }}
        </el-button>
      </div>
    </template>
    <div
      v-if="canWithdraw || canReapply"
      class="approval-actions applicant-actions"
      :class="{ 'is-ended': instance?.state !== 'running' }"
    >
      <div v-if="applicantHeading" class="action-heading">
        <el-icon><Clock v-if="instance.state === 'running'" /><Finished v-else /></el-icon>
        <strong>{{ applicantHeading }}</strong>
      </div>
      <div class="buttons">
        <el-button
          v-if="canWithdraw"
          type="danger"
          icon="RefreshLeft"
          :disabled="deadlinePassed || busy || savingRequest"
          @click="openWithdraw"
          >{{ $t('WFWithdraw') }}</el-button
        >
        <TicketReapplyButton v-if="canReapply" :ticket="object" :disabled="busy || savingRequest" />
      </div>
    </div>
    <template v-if="instance">
      <el-alert
        v-if="instance.state === 'error'"
        type="error"
        :closable="false"
        :title="$t('WFErrorHelp')"
      />
      <div v-if="myTask" class="approval-actions">
        <div class="action-heading">
          <el-icon><EditPen /></el-icon>
          <strong>{{ $t('AwaitingMyApproval') }}</strong>
        </div>
        <el-input
          v-model="comment"
          type="textarea"
          :rows="2"
          maxlength="4096"
          :placeholder="$t('WFDecisionComment')"
          :disabled="deadlinePassed"
        />
        <div class="buttons">
          <el-button
            type="danger"
            icon="Close"
            :disabled="deadlinePassed || busy || savingRequest"
            @click="decide('reject')"
            >{{ $t('Reject') }}</el-button
          >
          <el-button
            type="primary"
            icon="Check"
            :disabled="
              deadlinePassed ||
              busy ||
              savingRequest ||
              editingRequest ||
              instance.resource_adjustment?.pending
            "
            @click="decide('approve')"
            >{{ $t('Accept') }}</el-button
          >
          <el-button
            v-if="currentNode.config.allow_transfer"
            :disabled="deadlinePassed || busy || savingRequest"
            @click="openReassign('transfer')"
            >{{ $t('WFTransfer') }}</el-button
          >
          <el-button
            v-if="currentNode.config.allow_add_approver"
            :disabled="deadlinePassed || busy || savingRequest"
            @click="openReassign('add-approver')"
            >{{ $t('WFAddApprover') }}</el-button
          >
        </div>
      </div>
      <el-timeline class="approval-timeline" :aria-label="$t('WFProgress')">
        <el-timeline-item
          v-for="node in timelineNodes"
          :key="node.id"
          class="workflow-step"
          :class="{ 'is-current': node.state === 'running' }"
        >
          <template #dot>
            <span class="timeline-dot" :class="`tone-${stateTone(node.state)}`">
              <el-icon>
                <VideoPlay v-if="node.type === 'start'" />
                <Promotion v-else-if="node.type === 'cc'" />
                <Share v-else-if="node.type === 'condition'" />
                <Finished v-else-if="node.type === 'end'" />
                <User v-else />
              </el-icon>
            </span>
          </template>
          <section class="step-card">
            <div class="step-heading">
              <div class="step-title">
                <strong>{{
                  node.type === 'start' ? $t('WFStarted') : node.name || $t(nodeLabels[node.type])
                }}</strong>
                <el-tag
                  v-if="node.type === 'approval' || node.state !== 'approved'"
                  :type="
                    node.id === currentNode?.id && deadlinePassed
                      ? 'warning'
                      : stateTone(node.state)
                  "
                  effect="plain"
                  size="small"
                  >{{
                    $t(
                      node.id === currentNode?.id && deadlinePassed
                        ? 'WFDeadlinePassed'
                        : stateLabels[node.state]
                    )
                  }}</el-tag
                >
              </div>
              <time
                v-if="node.date_finished || node.date_created"
                class="step-time"
                :datetime="node.date_finished || node.date_created"
                :title="$t(node.date_finished ? 'DateFinished' : 'WFNodeEntered')"
                >{{ toSafeLocalDateStr(node.date_finished || node.date_created) }}</time
              >
            </div>
            <div v-if="node.type === 'start'" class="step-description">
              <span class="hint">{{ $t('Applicant') }}</span>
              {{ formatUser(instance.context?.applicant) }}
            </div>
            <template v-if="node.type === 'approval'">
              <div class="step-description hint">
                <span v-if="node.config.approvers">{{ approverSource(node) }} · </span>
                {{
                  node.config.strategy === 'quorum'
                    ? $t('WFRequiredCount', { count: node.required })
                    : $t(`WFStrategy_${node.config.strategy}`)
                }}
              </div>
              <div
                v-if="node.state === 'running' && node.deadline"
                class="step-deadline hint"
                :class="{ 'login-deadline': object.type?.value === 'login_confirm' }"
              >
                <el-icon><Clock /></el-icon>
                <time :datetime="node.deadline"
                  >{{ $t('WFDeadline') }} {{ toSafeLocalDateStr(node.deadline) }}</time
                >
              </div>
            </template>
            <div v-if="node.historyTasks.length" class="step-tasks">
              <div v-for="task in node.historyTasks" :key="task.id" class="task-row">
                <span class="task-avatar" aria-hidden="true"
                  ><el-icon><User /></el-icon
                ></span>
                <div class="task-content">
                  <div class="task-heading">
                    <span class="task-assignee">{{ formatUser(task.assignee_snapshot) }}</span>
                    <el-tag v-if="task.is_added" type="info" effect="plain" size="small">{{
                      $t('WFAdded')
                    }}</el-tag>
                    <span class="task-state" :class="`tone-${stateTone(task.state)}`">
                      <i aria-hidden="true" />{{ $t(stateLabels[task.state]) }}
                    </span>
                    <time
                      v-if="task.date_finished"
                      class="task-time"
                      :datetime="task.date_finished"
                    >
                      {{ toSafeLocalDateStr(task.date_finished) }}
                    </time>
                  </div>
                  <p v-if="task.comment" class="task-comment">{{ task.comment }}</p>
                </div>
              </div>
            </div>
            <div v-if="node.pendingTasks.length" class="pending-reviewers">
              <span class="hint">{{ $t('Assignees') }}</span>
              <TicketValueList
                inline
                :items="
                  node.pendingTasks.map(
                    (task) =>
                      formatUser(task.assignee_snapshot) +
                      (task.is_added ? ' · ' + $t('WFAdded') : '')
                  )
                "
                :label="$t('Assignees')"
                :count-label="$t('TicketUserCount', { count: node.pendingTasks.length })"
                :expand-label="$t('CcUsersViewAll', { count: node.pendingTasks.length })"
              />
            </div>
            <div v-else-if="node.approvers?.length" class="pending-reviewers">
              <span class="hint">{{ $t('Reviewer') }}</span>
              <TicketValueList
                inline
                :items="node.approvers.map(formatUser)"
                :label="$t('Reviewer')"
                :count-label="$t('TicketUserCount', { count: node.approvers.length })"
                :expand-label="$t('CcUsersViewAll', { count: node.approvers.length })"
              />
            </div>
            <div v-if="node.result?.condition" class="step-description">
              <span class="hint">{{ $t('WFConditionResult') }}</span>
              {{ node.result.result ? $t('WFTrueBranch') : $t('WFFalseBranch') }}
            </div>
            <div v-if="node.type === 'cc' && node.state === 'approved'" class="step-description">
              <span class="hint">{{ $t('CcUsers') }}</span>
              <CcUsers :users="node.result?.recipients || []" />
            </div>
          </section>
        </el-timeline-item>
        <el-timeline-item v-if="instance.date_finished" class="workflow-step">
          <template #dot>
            <span class="timeline-dot" :class="`tone-${stateTone(instance.state)}`">
              <el-icon>
                <CircleCheck v-if="instance.state === 'approved'" />
                <CircleClose
                  v-else-if="instance.state === 'rejected' || instance.state === 'error'"
                />
                <Clock v-else-if="instance.state === 'expired'" />
                <Finished v-else />
              </el-icon>
            </span>
          </template>
          <div class="step-card step-end">
            <div class="step-heading">
              <div class="step-title">
                <strong>{{ $t('WFCompleted') }}</strong>
                <el-tag :type="stateTone(instance.state)" effect="plain" size="small">
                  {{ $t(stateLabels[instance.state]) }}
                </el-tag>
              </div>
              <time class="step-time" :datetime="instance.date_finished">
                {{ toSafeLocalDateStr(instance.date_finished) }}
              </time>
            </div>
          </div>
        </el-timeline-item>
      </el-timeline>
      <el-collapse v-if="skippedNodes.length" class="workflow-details">
        <el-collapse-item :title="$t('WFSkipped')" name="skipped">
          <div class="skipped-nodes">
            <el-tag v-for="node in skippedNodes" :key="node.id" type="info" effect="plain">
              {{ node.name || $t(nodeLabels[node.type]) }}
            </el-tag>
          </div>
        </el-collapse-item>
      </el-collapse>
    </template>
    <Dialog
      v-if="canWithdraw"
      v-model:visible="withdrawVisible"
      :title="$t('WFWithdraw')"
      width="440px"
      top="20vh"
      :close-on-click-modal="false"
      :close-on-press-escape="!busy"
      :show-close="!busy"
      :disabled-status="busy"
      :show-confirm="!deadlinePassed && !savingRequest"
      @cancel="withdrawVisible = false"
      @confirm="decide('cancel')"
    >
      <p v-if="deadlinePassed" class="withdraw-description" role="alert">
        {{ $t('WFTimeoutPending') }}
      </p>
      <p v-else class="withdraw-description">
        {{ $t('WFWithdrawConfirm', { number: object.serial_num }) }}
      </p>
      <el-input
        v-model="withdrawReason"
        type="textarea"
        :rows="3"
        maxlength="4096"
        :placeholder="$t('WFWithdrawReason')"
        :aria-label="$t('WFWithdrawReason')"
        :disabled="deadlinePassed || busy"
      />
    </Dialog>
    <Dialog
      v-model:visible="reassignVisible"
      :title="$t(operation === 'transfer' ? 'WFTransfer' : 'WFAddApprover')"
      class="workflow-reassign-dialog"
      width="520px"
      :close-on-click-modal="!busy"
      :close-on-press-escape="!busy"
      :show-close="!busy"
      destroy-on-close
      @cancel="reassignVisible = false"
    >
      <p class="reassign-description">
        {{ $t(operation === 'transfer' ? 'WFTransferHint' : 'WFAddHint') }}
      </p>
      <p v-if="deadlinePassed" class="reassign-warning" role="alert">
        {{ $t('WFTimeoutPending') }}
      </p>
      <p v-else-if="reassignTaskChanged" class="reassign-warning" role="alert">
        {{ $t('WFReassignTaskChanged') }}
      </p>
      <WorkflowMemberSelect
        v-if="myTask"
        v-model="target"
        :url="targetUrl"
        :disabled="deadlinePassed || busy || reassignTaskChanged"
        :label="$t(operation === 'transfer' ? 'WFTransferTo' : 'WFAddedApprover')"
      />
      <el-form class="reassign-comment" label-position="top" @submit.prevent>
        <el-form-item :label="$t(operation === 'transfer' ? 'WFTransferComment' : 'WFAddComment')">
          <el-input
            v-model="reassignComment"
            type="textarea"
            :rows="4"
            maxlength="4096"
            show-word-limit
            :disabled="deadlinePassed || busy"
            :placeholder="$t('WFReassignCommentPlaceholder')"
            resize="vertical"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button class="dialog-cancel-action" :disabled="busy" @click="reassignVisible = false">{{
          $t('Cancel')
        }}</el-button>
        <el-button
          type="primary"
          :disabled="deadlinePassed || !target || !myTask || busy || reassignTaskChanged"
          :loading="busy"
          @click="decide(operation)"
        >
          {{ $t(operation === 'transfer' ? 'WFConfirmTransfer' : 'WFConfirmAddApprover') }}
        </el-button>
      </template>
    </Dialog>
  </IBox>
</template>
<script>
import { formatTicketUser } from '../const'
import IBox from '@/components/Common/IBox'
import Dialog from '@/components/Dialog'
import WorkflowMemberSelect from './WorkflowMemberSelect'
import CcUsers from './CcUsers'
import TicketValueList from './TicketValueList'
import TicketReapplyButton from './TicketReapplyButton.vue'
import { useDateTime } from '@/composables/useDateTime'
import { eventBus } from '@/utils/vue/eventbus'
import { stateLabels, nodeLabels } from '../Workflow/graph'
export default {
  components: {
    IBox,
    Dialog,
    WorkflowMemberSelect,
    CcUsers,
    TicketValueList,
    TicketReapplyButton
  },
  props: {
    object: { type: Object, required: true },
    editingRequest: { type: Boolean, default: false },
    savingRequest: { type: Boolean, default: false }
  },
  emits: ['loaded', 'busy'],
  data: () => ({
    instance: null,
    loading: false,
    refreshing: false,
    requestId: 0,
    busy: false,
    comment: '',
    withdrawVisible: false,
    withdrawReason: '',
    reassignComment: '',
    target: null,
    operation: '',
    reassignVisible: false,
    reassignTaskId: null,
    stateLabels,
    nodeLabels,
    timer: null,
    deadlineTimer: null,
    now: Date.now(),
    disposed: false
  }),
  setup: useDateTime,
  computed: {
    workflowKey() {
      return `${this.object.org_id || ''}:${this.object.id || ''}:${this.object.workflow_instance || ''}`
    },
    reassignTaskChanged() {
      return this.reassignVisible && this.reassignTaskId !== this.myTask?.id
    },
    timelineNodes() {
      return [...(this.instance?.nodes || []), ...(this.instance?.upcoming_nodes || [])]
        .filter(
          (node) =>
            node.state !== 'skipped' && (node.type !== 'end' || !this.instance.date_finished)
        )
        .map((node) => ({
          ...node,
          pendingTasks: (node.tasks || []).filter((task) => task.state === 'pending'),
          historyTasks: (node.tasks || []).filter(
            (task) => task.state !== 'pending' && (task.state !== 'cancelled' || task.comment)
          )
        }))
    },
    skippedNodes() {
      return [...(this.instance?.nodes || []), ...(this.instance?.upcoming_nodes || [])].filter(
        (node) => node.state === 'skipped'
      )
    },
    currentNode() {
      return this.instance?.nodes.find((n) => n.state === 'running' && n.type === 'approval')
    },
    deadlinePassed() {
      return Boolean(
        this.currentNode?.deadline && Date.parse(this.currentNode.deadline) <= this.now
      )
    },
    myTask() {
      return this.currentNode?.tasks.find(
        (t) => t.assignee === this.$store.state.users.profile.id && t.state === 'pending'
      )
    },
    canWithdraw() {
      return (
        this.instance?.state === 'running' &&
        this.instance.applicant === this.$store.state.users.profile.id &&
        this.$route.name !== 'AuditTicketList'
      )
    },
    canReapply() {
      return this.object.reapply_action === 'reapply' && this.$route.name !== 'AuditTicketList'
    },
    applicantHeading() {
      if (!this.instance) return ''
      if (this.instance.state === 'cancelled') return this.$t('WFRequestWithdrawn')
      if (this.instance.state !== 'running') return this.$t('WFCompleted')
      if (this.deadlinePassed) return this.$t('WFDeadlinePassed')
      const pending = this.currentNode?.tasks.filter((task) => task.state === 'pending')
      const reviewer = pending?.length === 1 && pending[0].assignee_snapshot
      const name = reviewer?.name || reviewer?.username
      return name ? this.$t('WFWaitingForApprover', { name }) : this.$t('TicketPendingApproval')
    },
    requestConfig() {
      return { params: { oid: this.object.org_id } }
    },
    targetUrl() {
      return `/api/v1/tickets/approval-tasks/${this.myTask.id}/candidates/?oid=${this.object.org_id}`
    }
  },
  watch: {
    canWithdraw(allowed) {
      if (!allowed) this.withdrawVisible = false
    },
    instance(value) {
      this.scheduleDeadline()
      this.$emit('loaded', value)
    },
    busy(value) {
      this.$emit('busy', value)
    },
    workflowKey: {
      immediate: true,
      handler() {
        this.requestId++
        clearTimeout(this.timer)
        clearTimeout(this.deadlineTimer)
        this.instance = null
        this.loading = false
        this.refreshing = false
        this.comment = ''
        this.withdrawVisible = false
        this.withdrawReason = ''
        this.reassignComment = ''
        this.reassignVisible = false
        this.reassignTaskId = null
        this.target = null
        this.load()
      }
    }
  },
  activated() {
    this.disposed = false
    this.scheduleDeadline()
    if (this.object.workflow_instance && !this.loading) this.load()
  },
  deactivated() {
    this.disposed = true
    this.requestId++
    this.loading = false
    this.refreshing = false
    this.withdrawVisible = false
    this.reassignVisible = false
    clearTimeout(this.timer)
    clearTimeout(this.deadlineTimer)
  },
  beforeUnmount() {
    this.disposed = true
    this.requestId++
    clearTimeout(this.timer)
    clearTimeout(this.deadlineTimer)
  },
  methods: {
    approverSource(node) {
      const approvers = node.config.approvers
      if (
        approvers.type === 'role' &&
        this.instance?.approver_role_names &&
        approvers.value?.length
      ) {
        return approvers.value
          .map((id) => this.instance.approver_role_names[id] || this.$t('Unknown'))
          .join(', ')
      }
      return this.$t(
        approvers.type === 'user_selector' ? 'SelectByAttr' : `WFResolver_${approvers.type}`
      )
    },
    scheduleDeadline() {
      clearTimeout(this.deadlineTimer)
      this.deadlineTimer = null
      this.now = Date.now()
      const remaining = Date.parse(this.currentNode?.deadline) - this.now
      if (!this.disposed && remaining > 0) {
        this.deadlineTimer = setTimeout(
          () => this.scheduleDeadline(),
          Math.min(remaining, 2147483647)
        )
      }
    },
    stateTone(state) {
      if (state === 'approved') return 'success'
      if (state === 'running' || state === 'pending') return 'primary'
      if (state === 'rejected' || state === 'error') return 'danger'
      if (state === 'expired') return 'warning'
      return 'info'
    },
    formatUser(user) {
      return formatTicketUser(user)
    },
    async load(force = false, resultOnly = false) {
      if (
        (this.loading && (!force || resultOnly)) ||
        !this.object.workflow_instance ||
        this.disposed
      ) {
        return
      }
      clearTimeout(this.timer)
      const requestId = ++this.requestId
      const workflowKey = this.workflowKey
      const ticket = this.object
      const requestConfig = this.requestConfig
      const refreshResultOnly =
        resultOnly ||
        (!force &&
          this.instance?.state === 'approved' &&
          (ticket.type?.value || ticket.type) === 'change_secret')
      let retry = true
      this.loading = true
      this.refreshing = force && !refreshResultOnly
      try {
        let instance = this.instance
        if (!refreshResultOnly) {
          instance = await this.$axios.get(
            `/api/v1/tickets/workflow-instances/${ticket.workflow_instance}/`,
            requestConfig
          )
          if (requestId !== this.requestId || workflowKey !== this.workflowKey || this.disposed) {
            return
          }
        }
        if (
          refreshResultOnly ||
          force ||
          ticket.result?.processing ||
          instance.state !== this.instance?.state ||
          instance.resource_adjustment?.revision !== this.instance?.resource_adjustment?.revision
        ) {
          const updatedTicket = await this.$axios.get(
            `/api/v1/tickets/tickets/${ticket.id}/`,
            requestConfig
          )
          if (requestId !== this.requestId || workflowKey !== this.workflowKey || this.disposed) {
            return
          }
          if (refreshResultOnly) {
            ticket.result = updatedTicket.result
          } else {
            Object.assign(ticket, updatedTicket)
          }
        }
        if (!refreshResultOnly) this.instance = instance
        retry = !instance || instance.state === 'running' || Boolean(ticket.result?.processing)
      } catch {
        // Axios reports errors; retry until ticket details and access actions are refreshed.
      } finally {
        if (requestId === this.requestId && workflowKey === this.workflowKey) {
          this.loading = false
          this.refreshing = false
          if (!this.disposed && retry) {
            this.timer = setTimeout(() => this.load(), 15000)
          }
        }
      }
    },
    openWithdraw() {
      this.now = Date.now()
      if (!this.canWithdraw || this.deadlinePassed || this.busy || this.savingRequest) return
      this.withdrawReason = ''
      this.withdrawVisible = true
    },
    openReassign(operation) {
      this.now = Date.now()
      if (this.deadlinePassed || this.busy || this.savingRequest || !this.myTask) return
      this.reassignTaskId = this.myTask.id
      this.operation = operation
      this.target = null
      this.reassignComment = this.comment
      this.reassignVisible = true
    },
    async decide(operation) {
      this.now = Date.now()
      if (this.deadlinePassed || this.busy || this.savingRequest) return
      if (
        operation === 'approve' &&
        (this.editingRequest || this.instance?.resource_adjustment?.pending)
      ) {
        return
      }
      const taskId = this.myTask?.id
      const reassign = ['transfer', 'add-approver'].includes(operation)
      const withdraw = operation === 'cancel'
      if (withdraw ? !this.canWithdraw || !this.withdrawVisible : !taskId) return
      if (reassign && (!this.target || this.reassignTaskId !== taskId)) return
      const workflowKey = this.workflowKey
      const requestConfig = this.requestConfig
      this.busy = true
      try {
        const url = withdraw
          ? `/api/v1/tickets/workflow-instances/${this.instance.id}/cancel/`
          : `/api/v1/tickets/approval-tasks/${taskId}/${operation}/`
        await this.$axios.post(
          url,
          {
            comment: withdraw
              ? this.withdrawReason
              : reassign
                ? this.reassignComment
                : this.comment,
            ...(operation === 'approve' && this.instance?.resource_adjustment
              ? { expected_revision: this.instance.resource_adjustment.revision }
              : {}),
            ...(reassign ? { target: this.target } : {})
          },
          requestConfig
        )
        if (workflowKey !== this.workflowKey || this.disposed) return
        eventBus.emit('drawer-resource-change', { path: this.$route.path })
        this.reassignVisible = false
        this.withdrawVisible = false
        this.withdrawReason = ''
        this.comment = ''
        this.reassignComment = ''
        await this.load(true)
        if (workflowKey !== this.workflowKey || this.disposed) return
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch (e) {
        if (e.response?.status === 409 && workflowKey === this.workflowKey && !this.disposed) {
          await this.load(true)
        }
      } finally {
        this.busy = false
      }
    }
  }
}
</script>
<style scoped>
.workflow-panel {
  margin-bottom: 16px;
}
.withdraw-description {
  margin: 0 0 14px;
}
.workflow-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.workflow-heading strong {
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 600;
}
.workflow-heading .el-button {
  margin-left: auto;
}
.workflow-identity + .el-button {
  margin-left: 0;
}
.workflow-identity {
  margin-left: auto;
  font-size: 12px;
  font-weight: normal;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: right;
}
.workflow-panel :deep(.el-alert) {
  margin-bottom: 16px;
}
.approval-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  margin-bottom: 18px;
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
}
.applicant-actions.is-ended {
  border-color: var(--el-border-color-light);
  background: var(--el-fill-color-light);
}
.applicant-actions.is-ended .action-heading {
  color: var(--el-text-color-regular);
}
.applicant-actions:last-child {
  margin-bottom: 0;
}
.action-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--el-color-primary);
  overflow-wrap: anywhere;
}
.buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.buttons .el-button {
  height: 30px;
  font-size: 13px;
}
.buttons .el-button + .el-button {
  margin-left: 0;
}
.approval-timeline {
  padding: 0;
  margin: 0;
}
.approval-timeline :deep(.el-timeline-item) {
  padding-bottom: 20px;
}
.approval-timeline :deep(.el-timeline-item:last-child) {
  padding-bottom: 0;
}
.approval-timeline :deep(.el-timeline-item__wrapper) {
  padding-left: 44px;
  top: 0;
}
.approval-timeline :deep(.el-timeline-item__tail) {
  left: 13px;
  top: 28px;
  height: calc(100% - 28px);
  border-left: 1px solid var(--el-border-color);
}
.approval-timeline :deep(.el-timeline-item__dot) {
  left: 0;
  top: 0;
}
.timeline-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--timeline-background);
  color: var(--timeline-color);
  font-size: 15px;
}
.tone-primary {
  --timeline-color: var(--el-color-primary);
  --timeline-background: var(--el-color-primary-light-9);
}
.tone-success {
  --timeline-color: var(--el-color-success);
  --timeline-background: var(--el-color-success-light-9);
}
.tone-warning {
  --timeline-color: var(--el-color-warning);
  --timeline-background: var(--el-color-warning-light-9);
}
.tone-danger {
  --timeline-color: var(--el-color-danger);
  --timeline-background: var(--el-color-danger-light-9);
}
.tone-info {
  --timeline-color: var(--el-text-color-secondary);
  --timeline-background: var(--el-fill-color);
}
.is-current .timeline-dot {
  color: var(--el-color-white);
  background: var(--el-color-primary);
  box-shadow: 0 0 0 4px var(--el-color-primary-light-9);
}
.step-card {
  padding: 2px 0 4px;
  min-width: 0;
}
.workflow-panel:not(:has(.approval-actions)) .is-current .step-card {
  padding: 14px 16px;
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
}
.step-heading,
.step-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.step-heading {
  justify-content: space-between;
  min-height: 24px;
}
.step-title {
  min-width: 0;
  font-size: 14px;
  color: var(--el-text-color-primary);
}
.step-title strong {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.step-time,
.task-time {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.step-time {
  flex-shrink: 0;
}
.step-description {
  margin-top: 6px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}
.step-description > .hint {
  margin-right: 8px;
}
.step-deadline {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  font-size: 12px;
}
.step-deadline.login-deadline {
  display: inline-flex;
  flex-wrap: wrap;
  padding: 3px 8px;
  border-radius: 4px;
  background: var(--el-color-warning-light-9);
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 600;
}
.login-deadline > .el-icon {
  color: var(--el-color-warning);
}
.step-tasks {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}
.task-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.task-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
}
.task-content {
  flex: 1;
  min-width: 0;
}
.task-heading {
  display: flex;
  align-items: center;
  gap: 4px 10px;
  flex-wrap: wrap;
  min-height: 26px;
}
.task-assignee {
  overflow-wrap: anywhere;
  color: var(--el-text-color-primary);
}
.task-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--timeline-color);
  font-size: 12px;
}
.task-state i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}
.task-comment {
  margin: 6px 0 0;
  padding: 8px 12px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.pending-reviewers {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 12px;
}
.pending-reviewers > .hint {
  flex-shrink: 0;
}
.pending-reviewers :deep(.ticket-value-list) {
  flex: 1;
  min-width: 0;
  padding-bottom: 0;
}
.skipped-nodes {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
}
.workflow-details {
  margin-top: 24px;
  border-bottom: 0;
}
.workflow-details :deep(.el-collapse-item__header) {
  font-weight: 400;
  color: var(--el-text-color-secondary);
}
.hint {
  color: var(--el-text-color-secondary);
}
@media (max-width: 600px) {
  .approval-timeline :deep(.el-timeline-item__wrapper) {
    padding-left: 38px;
  }
  .step-heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .workflow-panel:not(:has(.approval-actions)) .is-current .step-card {
    padding: 12px;
  }
  .approval-actions {
    padding: 12px;
  }
}
</style>

<style lang="scss">
.el-dialog.dialog.workflow-reassign-dialog {
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;

  .el-dialog__header,
  .el-dialog__footer {
    flex-shrink: 0;
  }

  .el-dialog__body {
    padding: 24px;
    overflow-y: auto;
  }

  .reassign-comment {
    margin-top: 24px;

    .el-form-item {
      margin-bottom: 0;
    }

    .el-form-item__label {
      color: var(--el-text-color-primary);
    }
  }

  .reassign-warning {
    margin: 0 0 16px;
    color: var(--el-color-danger);
    line-height: 1.7;
  }

  .reassign-description {
    margin: 0 0 20px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.7;
  }
}
</style>
