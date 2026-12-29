<template>
  <TwoCol>
    <el-alert
      v-if="object.status === 'timeout'"
      style="margin-bottom: 16px"
      :closable="false"
      :title="$t('OpsExecutionHosts.TimeoutWarning')"
      show-icon
      type="warning"
    />
    <el-alert
      v-else-if="object.summary?.cancelled && object.date_start"
      style="margin-bottom: 16px"
      :closable="false"
      :title="$t('OpsExecutionHosts.StopWarning')"
      show-icon
      type="warning"
    />
    <el-alert
      v-if="dryRun"
      class="dry-run-alert"
      style="margin-bottom: 16px"
      :closable="false"
      :title="$t('OpsRunOptions.DryRunExecution')"
      show-icon
      type="warning"
    />
    <el-alert
      v-if="object.is_draft_run"
      class="draft-run-alert"
      style="margin-bottom: 16px"
      :closable="false"
      :title="$t('OpsRevision.DraftRunExecution')"
      show-icon
      type="warning"
    />
    <AutoDetailCard :excludes="excludes" :fields="detailFields" :object="object" :url="url" />
    <template
      v-if="
        hostResults ||
        hasSummary ||
        rerun.rerun ||
        parameters.length ||
        hasBindings ||
        groupRows.length
      "
      #right
    >
      <IBox
        v-if="object.summary?.error && !object.summary?.cancelled"
        :title="$tc('SystemError')"
        type="danger"
      >
        {{ object.summary.error }}
      </IBox>
      <IBox
        v-if="hostResults"
        :title="$t('OpsExecutionHosts.HostResults')"
        class="execution-host-summary"
      >
        <button
          v-for="item in hostSummary"
          :key="item.status"
          type="button"
          class="execution-host-summary__row"
          @click="openHosts(item.filter)"
        >
          <el-tag :type="item.type" size="small" disable-transitions>{{ item.label }}</el-tag>
          <span class="execution-host-summary__count">{{ item.count }}</span>
        </button>
        <el-button
          class="execution-host-summary__all"
          link
          type="primary"
          @click="openHosts('all')"
        >
          {{ $t('OpsExecutionHosts.ViewHosts') }}
        </el-button>
      </IBox>
      <QuickActions
        v-if="rerun.rerun"
        :actions="quickActions"
        :title="$t('OpsExecutionHosts.RunAgain')"
        type="primary"
      />
      <IBox
        v-if="parameters.length"
        :title="$t('OpsJobParameters.Parameters')"
        class="execution-parameters"
      >
        <div v-for="item in parameters" :key="item.key" class="execution-parameters__row">
          <span class="execution-parameters__name" :title="item.key">{{ item.label }}</span>
          <span
            class="execution-parameters__value"
            :class="{ 'is-secret': item.secret }"
            :title="item.secret ? $t('OpsJobParameters.SecretHidden') : displayValue(item.value)"
          >
            {{ displayValue(item.value) }}
          </span>
        </div>
      </IBox>
      <IBox v-if="hasBindings" :title="$t('OpsVariableSet.Reference')" class="execution-bindings">
        <BindingsSummary
          :credentials="object.bindings.credentials || []"
          :variable-sets="object.bindings.variable_sets || []"
        />
      </IBox>
      <IBox
        v-if="groupRows.length"
        :title="$t('OpsInventory.HostsByGroup')"
        class="execution-groups"
      >
        <div v-if="object.inventory_revision" class="execution-groups__inventory">
          <ExecutionRevisions :execution="inventoryOnly" />
        </div>
        <div
          v-for="row in groupRows"
          :key="row.name"
          :class="{ 'is-target': row.name === targetGroup }"
          class="execution-groups__row"
        >
          <code>@{{ row.name }}</code>
          <el-tag v-if="row.name === targetGroup" disable-transitions size="small" type="primary">
            {{ $t('OpsInventory.TargetGroup') }}
          </el-tag>
          <span class="execution-groups__count">
            {{ $t('OpsInventory.HostsCount', { count: row.hosts }) }}
          </span>
        </div>
        <div class="execution-groups__hint">{{ $t('OpsInventory.HostsByGroupHelp') }}</div>
      </IBox>
      <IBox
        v-if="!hostResults && object.summary?.ok?.length"
        class="detail-right-quick-actions"
        :title="`${$tc('SuccessAsset')} (${object.summary.ok.length})`"
        type="success"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(item, index) in object.summary.ok"
            :key="index"
            :name="index"
            disabled
          >
            <template #title>
              <el-tooltip :content="item" placement="top" class="text-overflow">
                <span>{{ item }}</span>
              </el-tooltip>
            </template>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox
        v-if="Object.keys(object.summary?.excludes || {}).length"
        :title="`${$tc('ExcludeAsset')} (${Object.keys(object.summary.excludes).length})`"
        type="warning"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(val, key, index) in object.summary.excludes"
            :key="index"
            :name="index"
          >
            <template #title>
              <el-tooltip :content="key" placement="top" class="text-overflow">
                <span>{{ key }}</span>
              </el-tooltip>
            </template>

            <div>{{ $tc('Reason') }}: {{ val }}</div>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox
        v-if="Object.keys(legacyFailures).length"
        :title="`${$tc('FailedAsset')} (${Object.keys(legacyFailures).length})`"
        type="danger"
      >
        <el-collapse>
          <el-collapse-item v-for="(val, key, index) in legacyFailures" :key="index" :name="index">
            <template #title>
              <el-tooltip :content="key" placement="top" class="text-overflow">
                <span>{{ key }}</span>
              </el-tooltip>
            </template>

            <div>{{ $tc('Reason') }}: {{ val }}</div>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox
        v-if="object.summary?.target_group_skipped?.length"
        :title="`${$t('OpsInventory.OutsideTargetGroup')} (${object.summary.target_group_skipped.length})`"
        type="info"
      >
        <div class="execution-groups__skipped">
          {{ object.summary.target_group_skipped.join(', ') }}
        </div>
      </IBox>
      <IBox
        v-if="object.summary?.limit_skipped?.length"
        :title="`${$t('OpsRunOptions.LimitSkipped')} (${object.summary.limit_skipped.length})`"
        type="info"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(name, index) in object.summary.limit_skipped"
            :key="index"
            :name="index"
            disabled
          >
            <template #title>
              <el-tooltip :content="name" placement="top" class="text-overflow">
                <span>{{ name }}</span>
              </el-tooltip>
            </template>
          </el-collapse-item>
        </el-collapse>
      </IBox>
    </template>
    <RunConfirmation
      v-if="retryConfirmation"
      :preview="retryConfirmation.preview"
      @cancel="retryConfirmation = null"
      @confirm="confirmRetry"
    />
    <Dialog
      v-if="secretPrompt.visible"
      v-model:visible="secretPrompt.visible"
      :title="$t('OpsJobParameters.RetrySecretsTitle')"
      width="560px"
      @confirm="confirmRetrySecrets"
    >
      <el-alert
        :closable="false"
        :title="$t('OpsJobParameters.RetrySecretsHelp')"
        show-icon
        type="info"
        style="margin-bottom: 16px"
      />
      <el-form ref="secretForm" :model="secretPrompt.values" label-position="top">
        <el-form-item
          v-for="item in secretPrompt.fields"
          :key="item.var_name"
          :label="item.name || item.var_name"
          :prop="item.var_name"
          :required="item.required"
          :error="secretPrompt.errors[item.var_name]"
        >
          <el-input
            v-model="secretPrompt.values[item.var_name]"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </el-form-item>
      </el-form>
    </Dialog>
  </TwoCol>
</template>

<script>
import { QuickActions } from '@/components'
import Dialog from '@/components/Dialog'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import IBox from '@/components/Common/IBox'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { openTaskPage } from '@/utils/jms'
import {
  formatSeconds,
  hasHostResults,
  HOST_STATUS_TYPES,
  HOST_STATUSES,
  rerunState
} from '@/utils/jms/executionHosts'
import { describeRunOptions, isDryRun } from '@/utils/jms/runOptions'
import { formatParameterValue, parameterErrors, parameterRows } from '@/utils/jms/jobParameters'
import { executionRevisions } from '@/utils/jms/resourceRevisions'
import RunConfirmation from '@/views/ops/Job/RunConfirmation.vue'
import ExecutionRevisions from '@/views/ops/Revision/ExecutionRevisions.vue'
import BindingsSummary from '@/views/ops/Binding/BindingsSummary.vue'
import { executionGroupRows } from '@/utils/jms/targets'

export default {
  components: {
    TwoCol,
    IBox,
    AutoDetailCard,
    QuickActions,
    Dialog,
    BindingsSummary,
    ExecutionRevisions,
    RunConfirmation
  },
  inject: { openExecutionHosts: { default: null } },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      excludes: [
        'job',
        'parameters',
        'summary',
        'task_id',
        'timedelta',
        'can_stop',
        'queue_time',
        'run_options',
        'playbook_entry',
        'template_revision',
        'script_revision',
        'project_revision',
        'is_draft_run',
        'bindings',
        'inventory_revision'
      ],
      detailFields: [
        'task_id',
        { key: this.$t('OpsJobConsole.QueueTime'), value: formatSeconds(this.object.queue_time) },
        {
          key: this.$t('OpsJobConsole.RunTime'),
          value: this.object.date_start ? formatSeconds(this.object.time_cost) : '-'
        },
        'job_type',
        // Revisions the run used, or the draft-run tag.
        ...(this.object.is_draft_run || executionRevisions(this.object).length
          ? [
              {
                key: this.$t('OpsRevision.UsedVersions'),
                component: ExecutionRevisions,
                execution: this.object
              }
            ]
          : []),
        // Project runs record the concrete file resolved for this execution.
        ...(this.object.playbook_entry
          ? [{ key: this.$t('OpsPlaybookEntry.Label'), value: this.object.playbook_entry }]
          : []),
        { key: this.$t('OpsWorkspace.Trigger'), value: this.object.trigger?.label || '-' },
        { key: this.$t('OpsWorkspace.RunBy'), value: this.object.creator_display || '-' },
        { key: this.$t('OpsRunOptions.Title'), value: this.runOptionsText() },
        ...(this.object.retry_of
          ? [{ key: this.$t('OpsExecutionHosts.RetryOf'), value: this.retryOfText() }]
          : []),
        'material',
        'org_name',
        'date_start',
        'date_finished',
        'date_created'
      ],
      url: `/api/v1/ops/job-executions/${this.object.id}/`,
      secretPrompt: { visible: false },
      retryBusy: false,
      retryConfirmation: null,
      retryRequest: null,
      // Off reruns the revisions of this execution (`source`); on, the latest published.
      retryLatest: {
        model: false,
        showTip: true,
        tip: this.$t('OpsRevision.RetryLatestHelp')
      }
    }
  },
  computed: {
    dryRun() {
      return isDryRun(this.object)
    },
    hasSummary() {
      return this.object.is_finished && Object.keys(this.object.summary || {}).length
    },
    hostResults() {
      return hasHostResults(this.object)
    },
    legacyFailures() {
      if (this.hostResults) return {}
      return { ...this.object.summary?.failures, ...this.object.summary?.dark }
    },
    // Hosts per target group as the run built them (before the host limit).
    groupRows() {
      return executionGroupRows(this.object.summary)
    },
    targetGroup() {
      return this.object.summary?.target_group || ''
    },
    // The inventory revision alone, linking to the versions of the inventory.
    inventoryOnly() {
      return { inventory_revision: this.object.inventory_revision }
    },
    // The variable sets and credentials the run used (names and kinds, never values).
    hasBindings() {
      const bindings = this.object.bindings || {}
      return Boolean(bindings.variable_sets?.length || bindings.credentials?.length)
    },
    rerun() {
      return rerunState(this.object)
    },
    // Secret values are stored masked: the server never returns them.
    parameters() {
      return parameterRows(this.object.parameters)
    },
    hostSummary() {
      const counts = this.object.host_counts || {}
      const labels = {
        unreachable: this.$t('OpsExecutionHosts.Unreachable'),
        failed: this.$t('OpsExecutionHosts.Failed'),
        timeout: this.$t('Timeout'),
        changed: this.$t('OpsExecutionHosts.Changed'),
        ok: this.$t('OpsExecutionHosts.Ok'),
        skipped: this.$t('OpsExecutionHosts.Skipped')
      }
      const filters = { unreachable: 'failed', failed: 'failed' }
      return HOST_STATUSES.filter((status) => counts[status]).map((status) => ({
        status,
        label: labels[status],
        count: counts[status],
        type: HOST_STATUS_TYPES[status],
        filter: filters[status] || status
      }))
    },
    // Reruns of executions that used revisions may run the latest published ones.
    hasRevisions() {
      return executionRevisions(this.object).length > 0 || this.object.is_draft_run
    },
    quickActions() {
      const canRetryFailed = this.rerun.retryFailed && this.rerun.failed > 0
      return [
        {
          title: this.$t('OpsRevision.RetryLatest'),
          type: 'switch',
          has: this.hasRevisions,
          attrs: this.retryLatest
        },
        {
          title: this.$t('OpsExecutionHosts.RetryFailed'),
          has: canRetryFailed,
          attrs: {
            type: 'primary',
            emphasis: true,
            label: this.$t('OpsExecutionHosts.RetryFailedButton', { count: this.rerun.failed }),
            disabled: this.retryBusy
          },
          callbacks: { click: () => this.retry('failed') }
        },
        {
          title: this.$t('OpsExecutionHosts.Rerun'),
          attrs: {
            type: 'primary',
            label: this.$t('OpsExecutionHosts.RerunButton'),
            disabled: this.retryBusy
          },
          callbacks: { click: () => this.retry('all') }
        }
      ]
    }
  },
  watch: {
    'retryLatest.model'() {
      this.retryConfirmation = null
      this.retryRequest?.abort()
      this.secretPrompt = { visible: false }
    },
    'secretPrompt.visible'(visible) {
      if (!visible) this.secretPrompt = { visible: false }
    }
  },
  beforeUnmount() {
    this.retryRequest?.abort()
  },
  methods: {
    openHosts(filter) {
      this.openExecutionHosts?.(filter)
    },
    retryOfText() {
      const source = this.object.retry_of || {}
      const scope = this.object.retry_scope?.label || ''
      // Same short id as the execution heading.
      const id = String(source.id || '').slice(0, 8)
      return scope ? `${scope} · ${id}` : id
    },
    displayValue(value) {
      return formatParameterValue(value, { yes: this.$t('Yes'), no: this.$t('No') })
    },
    async retry(scope) {
      if (this.retryBusy) return
      this.retryBusy = true
      const id = this.object.id
      const latest = this.hasRevisions && this.retryLatest.model
      const data = { scope }
      if (this.hasRevisions) data.revision = latest ? 'latest' : 'source'
      try {
        let fields = this.rerun.secrets
        if (latest) {
          this.retryRequest = new AbortController()
          const detail = await this.$axios.get(`/api/v1/ops/job-executions/${id}/`, {
            params: { rerun_revision: 'latest' },
            signal: this.retryRequest.signal
          })
          if (
            this.retryRequest.signal.aborted ||
            !this.retryLatest.model ||
            this.object.id !== id
          ) {
            return
          }
          const rerun = rerunState(detail)
          if (!rerun.rerun || (scope === 'failed' && !rerun.retryFailed)) return
          fields = rerun.secrets
        }
        this.retryRequest = new AbortController()
        const preview = await this.$axios.post(
          `/api/v1/ops/job-executions/${id}/preview-retry/`,
          data,
          { signal: this.retryRequest.signal }
        )
        if (this.retryRequest.signal.aborted || this.object.id !== id || !preview?.preview_hash) {
          return
        }
        this.retryConfirmation = {
          id,
          preview,
          fields,
          data: { ...data, preview_hash: preview.preview_hash }
        }
      } finally {
        this.retryBusy = false
      }
    },
    async confirmRetry() {
      const pending = this.retryConfirmation
      if (
        !pending?.preview.runnable ||
        pending.preview.required_error ||
        pending.id !== this.object.id ||
        this.retryBusy
      ) {
        return
      }
      this.retryConfirmation = null
      const { id, data, fields } = pending
      this.retryBusy = true
      try {
        if (fields.length) {
          this.secretPrompt = { visible: true, id, data, fields, values: {}, errors: {} }
          return
        }
        await this.postRetry(id, data)
      } finally {
        this.retryBusy = false
      }
    },
    async confirmRetrySecrets() {
      const prompt = this.secretPrompt
      if (this.retryBusy || !prompt.visible || prompt.id !== this.object.id) return
      const { fields, values } = prompt
      const missing = fields.filter((item) => item.required && !values[item.var_name])
      if (missing.length) {
        prompt.errors = Object.fromEntries(
          missing.map((item) => [item.var_name, this.$t('FieldRequiredError')])
        )
        return
      }
      const secrets = Object.fromEntries(Object.entries(values).filter(([, value]) => value))
      this.retryBusy = true
      try {
        await this.postRetry(prompt.id, { ...prompt.data, secrets })
        prompt.visible = false
      } catch (error) {
        prompt.errors = parameterErrors(error)
      } finally {
        this.retryBusy = false
      }
    },
    postRetry(id, data) {
      return this.$axios.post(`/api/v1/ops/job-executions/${id}/retry/`, data).then((data) => {
        this.$message.success(this.$t('OpsExecutionHosts.RetryStarted'))
        if (data?.task_id) openTaskPage(data.task_id)
        this.$router.push({ name: 'ExecutionDetail', params: { id: data.id } })
      })
    },
    runOptionsText() {
      const labels = {
        check: this.$t('OpsRunOptions.DryRun'),
        diff: this.$t('OpsRunOptions.Diff'),
        forks: this.$t('OpsRunOptions.Forks'),
        tags: this.$t('OpsRunOptions.Tags'),
        skip_tags: this.$t('OpsRunOptions.SkipTags'),
        limit: this.$t('OpsRunOptions.Limit'),
        verbosity: this.$t('OpsRunOptions.Verbosity')
      }
      const items = describeRunOptions(this.object.run_options)
      if (!items.length) return this.$t('OpsRunOptions.DefaultOptions')
      return items
        .map(({ key, value }) => (value === true ? labels[key] : `${labels[key]}: ${value}`))
        .join(' · ')
    }
  }
}
</script>

<style lang="scss" scoped>
.execution-parameters__row {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);

  &:last-child {
    border-bottom: 0;
  }
}

.execution-parameters__name {
  flex: none;
  max-width: 45%;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.execution-parameters__value {
  min-width: 0;
  overflow: hidden;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-secret {
    color: var(--el-text-color-placeholder);
    letter-spacing: 1px;
  }
}

.execution-host-summary__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 0;
  font: inherit;
  text-align: left;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  cursor: pointer;

  &:hover .execution-host-summary__count {
    color: var(--el-color-primary);
  }
}

.execution-host-summary__count {
  font-weight: 500;
}

.execution-host-summary__all {
  margin-top: 8px;
}
.execution-groups__inventory {
  margin-bottom: 6px;
}

.execution-groups__row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 0;

  &.is-target code {
    font-weight: 600;
  }
}

.execution-groups__count {
  margin-left: auto;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.execution-groups__hint,
.execution-groups__skipped {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 18px;
}
</style>
