<template>
  <el-drawer
    v-model="open"
    :title="title"
    size="min(760px, 100%)"
    class="execution-host-drawer"
    append-to-body
    @closed="$emit('close')"
  >
    <div v-loading="loading">
      <template v-if="host">
        <el-descriptions :column="2" border size="small" class="execution-host-drawer__info">
          <el-descriptions-item :label="$t('Status')">
            <el-tag :type="statusType(host)" size="small" disable-transitions>
              {{ host.status?.label }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item :label="$t('Address')">{{
            host.address || '-'
          }}</el-descriptions-item>
          <el-descriptions-item :label="$t('OpsExecutionHosts.TaskCounts')" :span="2">
            {{ countsText }}
          </el-descriptions-item>
          <el-descriptions-item :label="$t('Duration')">{{
            formatSeconds(host.duration)
          }}</el-descriptions-item>
          <el-descriptions-item :label="$t('DateStart')">{{
            formatDate(host.date_start)
          }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="host.tasks_dropped"
          :closable="false"
          :title="$t('OpsExecutionHosts.TasksDropped', { count: host.tasks_dropped })"
          class="execution-host-drawer__notice"
          show-icon
          type="info"
        />
        <el-table :data="host.tasks" size="small" row-key="index" :empty-text="$t('NoData')">
          <el-table-column type="expand" width="36">
            <template #default="{ row }">
              <div class="execution-host-drawer__output">
                <p v-if="row.no_log" class="execution-host-drawer__muted">
                  {{ $t('OpsExecutionHosts.NoLog') }}
                </p>
                <template v-for="field in outputFields" :key="field">
                  <div v-if="row[field]" class="execution-host-drawer__block">
                    <div class="execution-host-drawer__label">{{ field }}</div>
                    <pre>{{ row[field] }}</pre>
                  </div>
                </template>
                <p v-if="!row.no_log && !hasOutput(row)" class="execution-host-drawer__muted">
                  {{ $t('OpsExecutionHosts.NoOutput') }}
                </p>
              </div>
            </template>
          </el-table-column>
          <el-table-column
            :label="$t('OpsExecutionHosts.Task')"
            min-width="180"
            show-overflow-tooltip
          >
            <template #default="{ row }">{{ row.task || row.action || '-' }}</template>
          </el-table-column>
          <el-table-column :label="$t('Status')" width="100">
            <template #default="{ row }">
              <el-tag :type="taskStatusType(row.status)" size="small" disable-transitions>
                {{ taskStatusLabel(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="rc" width="56">
            <template #default="{ row }">{{ row.rc ?? '-' }}</template>
          </el-table-column>
          <el-table-column :label="$t('Duration')" width="88">
            <template #default="{ row }">{{ formatSeconds(row.duration) }}</template>
          </el-table-column>
          <el-table-column
            :label="$t('OpsExecutionHosts.Message')"
            min-width="200"
            show-overflow-tooltip
          >
            <template #default="{ row }">{{ row.msg || row.stderr || '-' }}</template>
          </el-table-column>
        </el-table>
        <p class="execution-host-drawer__muted execution-host-drawer__hint">
          {{ $t('OpsExecutionHosts.FullLogHint') }}
        </p>
      </template>
    </div>
  </el-drawer>
</template>

<script>
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import {
  EXECUTION_HOSTS_URL,
  formatSeconds,
  HOST_STATUS_TYPES,
  hostStatusValue
} from '@/utils/jms/executionHosts'

/** One host of an execution: its counts and the outcome and output of each task. */
export default {
  name: 'ExecutionHostDrawer',
  props: { hostId: { type: String, required: true } },
  emits: ['close'],
  data() {
    return {
      open: true,
      loading: true,
      host: null,
      outputFields: ['msg', 'stdout', 'stderr']
    }
  },
  computed: {
    title() {
      return this.host ? this.host.asset?.name || this.host.host : this.$t('Detail')
    },
    countsText() {
      const host = this.host || {}
      return [
        [this.$t('OpsExecutionHosts.Ok'), host.ok],
        [this.$t('OpsExecutionHosts.Changed'), host.changed],
        [this.$t('OpsExecutionHosts.Failed'), host.failures],
        [this.$t('OpsExecutionHosts.Unreachable'), host.dark],
        [this.$t('OpsExecutionHosts.Skipped'), host.skipped],
        [this.$t('OpsExecutionHosts.Ignored'), host.ignored]
      ]
        .map(([label, count]) => `${label} ${count || 0}`)
        .join(' · ')
    }
  },
  created() {
    this.$axios
      .get(`${EXECUTION_HOSTS_URL}${this.hostId}/`)
      .then((data) => {
        this.host = {
          ...data,
          tasks: (data.tasks || []).map((task, index) => ({ ...task, index }))
        }
      })
      .finally(() => {
        this.loading = false
      })
  },
  methods: {
    formatSeconds,
    formatDate(value) {
      return value ? toSafeLocalDateStr(value) : '-'
    },
    statusType(host) {
      return HOST_STATUS_TYPES[hostStatusValue(host)] || 'info'
    },
    taskStatusType(status) {
      return HOST_STATUS_TYPES[status] || 'info'
    },
    taskStatusLabel(status) {
      const labels = {
        ok: this.$t('OpsExecutionHosts.Ok'),
        changed: this.$t('OpsExecutionHosts.Changed'),
        failed: this.$t('OpsExecutionHosts.Failed'),
        unreachable: this.$t('OpsExecutionHosts.Unreachable'),
        skipped: this.$t('OpsExecutionHosts.Skipped'),
        ignored: this.$t('OpsExecutionHosts.Ignored')
      }
      return labels[status] || status
    },
    hasOutput(row) {
      return this.outputFields.some((field) => row[field])
    }
  }
}
</script>

<style lang="scss" scoped>
.execution-host-drawer__info,
.execution-host-drawer__notice {
  margin-bottom: 16px;
}

.execution-host-drawer__output {
  padding: 4px 16px 8px 48px;
}

.execution-host-drawer__block + .execution-host-drawer__block {
  margin-top: 8px;
}

.execution-host-drawer__label {
  margin-bottom: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.execution-host-drawer__block pre {
  max-height: 320px;
  margin: 0;
  padding: 8px 12px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.execution-host-drawer__muted {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.execution-host-drawer__hint {
  margin-top: 12px;
}
</style>
