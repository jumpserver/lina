<template>
  <TwoCol>
    <el-alert
      v-if="dryRun"
      class="dry-run-alert"
      style="margin-bottom: 16px"
      :closable="false"
      :title="$t('OpsRunOptions.DryRunExecution')"
      show-icon
      type="warning"
    />
    <AutoDetailCard :excludes="excludes" :fields="detailFields" :object="object" :url="url" />
    <template v-if="hasSummary || rerun.rerun" #right>
      <QuickActions
        v-if="rerun.rerun"
        :actions="quickActions"
        :title="$t('OpsExecutionHosts.RunAgain')"
        type="primary"
      />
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
      <IBox
        v-if="!hostResults && object.summary.ok"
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
        v-if="object.summary.excludes"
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
        v-if="!hostResults && object.summary.failures"
        :title="`${$tc('FailedAsset')} (${Object.keys(Object.assign(object.summary.failures, object.summary.dark)).length})`"
        type="danger"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(val, key, index) in Object.assign(object.summary.failures, object.summary.dark)"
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
        v-if="object.summary.limit_skipped?.length"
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
      <IBox v-if="object.summary.error" :title="$tc('SystemError')" type="danger">
        {{ object.summary.error }}
      </IBox>
    </template>
  </TwoCol>
</template>

<script>
import { QuickActions } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import IBox from '@/components/Common/IBox'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { openTaskPage } from '@/utils/jms'
import {
  hasHostResults,
  HOST_STATUS_TYPES,
  HOST_STATUSES,
  rerunState
} from '@/utils/jms/executionHosts'
import { describeRunOptions, isDryRun } from '@/utils/jms/runOptions'

export default {
  components: {
    TwoCol,
    IBox,
    AutoDetailCard,
    QuickActions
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
        'run_options',
        'playbook_entry'
      ],
      detailFields: [
        'task_id',
        'time_cost',
        {
          key: this.$t('IsFinished'),
          value: this.object.is_finished ? this.$t('Yes') : this.$t('No')
        },
        {
          key: this.$t('IsSuccess'),
          value: this.object.is_success ? this.$t('Yes') : this.$t('No')
        },
        'job_type',
        // Playbook runs record the entry they ran; other runs leave it empty.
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
      url: `/api/v1/ops/job-executions/${this.object.id}/`
    }
  },
  computed: {
    dryRun() {
      return isDryRun(this.object)
    },
    hasSummary() {
      return this.object.is_finished && Object.keys(this.object.summary).length
    },
    hostResults() {
      return hasHostResults(this.object)
    },
    rerun() {
      return rerunState(this.object)
    },
    hostSummary() {
      const counts = this.object.host_counts || {}
      const labels = {
        unreachable: this.$t('OpsExecutionHosts.Unreachable'),
        failed: this.$t('OpsExecutionHosts.Failed'),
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
    quickActions() {
      return [
        {
          title: this.$t('OpsExecutionHosts.RetryFailed'),
          attrs: {
            type: 'primary',
            label: this.$t('OpsExecutionHosts.RetryFailedButton', { count: this.rerun.failed }),
            disabled: !this.rerun.retryFailed
          },
          callbacks: { click: () => this.retry('failed') }
        },
        {
          title: this.$t('OpsExecutionHosts.Rerun'),
          attrs: { type: 'primary', label: this.$t('OpsExecutionHosts.RerunButton') },
          callbacks: { click: () => this.retry('all') }
        }
      ]
    }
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
    retry(scope) {
      return this.$axios
        .post(`/api/v1/ops/job-executions/${this.object.id}/retry/`, { scope })
        .then((data) => {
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
</style>
