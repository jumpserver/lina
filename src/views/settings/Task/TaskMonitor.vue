<template>
  <TabPage
    v-model:active-menu="monitorTab"
    :submenu="monitorTabs"
    :title="t('TaskMonitor')"
    :content-centered="false"
  >
    <keep-alive>
      <TaskMonitorTasks v-if="monitorTab === 'Tasks' && canMonitor && canViewLogs" />
    </keep-alive>
    <div v-if="monitorTab === 'Workers'" class="task-monitor">
      <el-alert
        v-if="!canMonitor"
        :title="t('TaskMonitorNoPermission')"
        type="warning"
        :closable="false"
      />
      <template v-else>
        <div class="monitor-sampling" aria-live="polite">
          <span>{{ t('TaskMonitorSampledAt') }}: {{ formatTime(snapshot?.sampled_at) }}</span>
          <el-tag v-if="isStale" type="warning" effect="plain">{{ t('TaskMonitorStale') }}</el-tag>
          <span class="monitor-hint">{{ t('TaskMonitorPollingHelp') }}</span>
        </div>
        <el-alert
          v-if="loadError"
          :title="loadError"
          :description="snapshot ? t('TaskMonitorShowingLastSample') : ''"
          type="error"
          show-icon
          :closable="false"
        />
        <el-alert
          v-for="code in sampleErrors"
          :key="code"
          :title="errorLabel(code)"
          type="warning"
          show-icon
          :closable="false"
        />
        <div v-loading="loading && !snapshot" class="monitor-summary">
          <IBox v-for="metric in metrics" :key="metric.key" class="summary-card">
            <span class="summary-label">{{ t(metric.label) }}</span>
            <strong>{{ formatCount(snapshot?.summary?.[metric.key]) }}</strong>
          </IBox>
        </div>
        <IBox :title="t('TaskMonitorWorkers')">
          <TableAction
            class="monitor-worker-toolbar"
            local-data
            :has-left-actions="false"
            :has-right-actions="false"
            :get-table-metadata="getWorkerMetadata"
            :search-table="(query) => (workerSearch = query)"
            table-url="/api/v1/ops/celery/monitor/"
          />
          <el-table
            :data="visibleWorkers"
            border
            row-key="name"
            highlight-current-row
            show-summary
            :summary-method="workerSummary"
            :empty-text="t('TaskMonitorNoWorkerData')"
          >
            <el-table-column prop="name" :label="t('TaskMonitorWorker')" min-width="220">
              <template #default="{ row }">
                <CellActions :value="row.name" copy>
                  <el-link
                    :title="row.name"
                    class="monitor-worker-name"
                    type="info"
                    underline="never"
                    @click="selectedWorkerName = row.name"
                    >{{ row.name }}</el-link
                  >
                </CellActions>
              </template>
            </el-table-column>
            <el-table-column :label="t('Status')" width="125">
              <template #default="{ row }">
                <StatusLabel :status="row.status">
                  {{ t(row.status === 'online' ? 'TaskMonitorOnline' : 'TaskMonitorUnavailable') }}
                </StatusLabel>
              </template>
            </el-table-column>
            <el-table-column
              v-for="metric in workerMetrics"
              :key="metric.key"
              :prop="metric.key"
              :label="t(metric.label)"
              width="115"
              align="right"
            >
              <template #default="{ row }">{{ formatCount(row[metric.key]) }}</template>
            </el-table-column>
            <el-table-column :label="t('TaskMonitorLoadAverage')" min-width="160" align="right">
              <template #default="{ row }">{{ formatLoadAverage(row.load_average) }}</template>
            </el-table-column>
            <el-table-column :label="t('TaskMonitorConcurrency')" width="100" align="right">
              <template #default="{ row }">{{ formatCount(row.concurrency) }}</template>
            </el-table-column>
            <el-table-column :label="t('TaskMonitorQueues')" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">{{ queueNames(row.queues) }}</template>
            </el-table-column>
          </el-table>
          <div ref="workerViewport" class="list-pagination-viewport">
            <el-pagination
              v-model:current-page="workerPage"
              v-model:page-size="workerPageSize"
              v-bind="workerPagerAttrs(workerPage, workerPageSize, filteredWorkers.length)"
              class="monitor-pagination"
              :page-sizes="pageSizes"
              :total="filteredWorkers.length"
              :layout="pagerLayout"
              popper-class="list-page-size-options"
              background
            />
          </div>
          <p class="monitor-hint">{{ t('TaskMonitorWorkerHelp') }}</p>
          <p class="monitor-hint">{{ t('TaskMonitorStatisticsHelp') }}</p>
        </IBox>
        <IBox :title="t('TaskMonitorQueueDepth')">
          <el-table :data="queues" border :empty-text="t('NoData')">
            <el-table-column prop="name" :label="t('Queue')" min-width="220">
              <template #default="{ row }">
                <CellActions :value="row.name" :copy="!!row.name" />
              </template>
            </el-table-column>
            <el-table-column :label="t('TaskMonitorQueued')" min-width="150" align="right">
              <template #default="{ row }">{{ formatCount(row.pending) }}</template>
            </el-table-column>
          </el-table>
          <p class="monitor-hint">{{ t('TaskMonitorQueueHelp') }}</p>
        </IBox>
        <IBox :title="t('TaskMonitorWorkerTasks')">
          <div class="monitor-task-toolbar">
            <label for="monitor-worker">{{ t('TaskMonitorWorker') }}</label>
            <el-select
              id="monitor-worker"
              v-model="selectedWorkerName"
              :placeholder="t('TaskMonitorSelectWorker')"
              filterable
            >
              <el-option
                v-for="worker in workers"
                :key="worker.name"
                :label="worker.name"
                :value="worker.name"
              />
            </el-select>
            <span class="monitor-hint">{{ t('TaskMonitorTaskLimit', { count: taskLimit }) }}</span>
          </div>
          <el-tabs v-model="taskState">
            <el-tab-pane v-for="state in taskStates" :key="state.key" :name="state.key">
              <template #label>
                <svg-icon :icon-class="state.icon" class="task-state-icon" />
                {{ t(state.label) }} ({{ formatCount(selectedWorker?.[`${state.key}_count`]) }})
              </template>
            </el-tab-pane>
          </el-tabs>
          <el-alert
            v-if="listTruncated"
            :title="t('TaskMonitorTruncated', { count: taskLimit })"
            type="info"
            :closable="false"
          />
          <el-table
            class="monitor-task-table"
            :data="visibleTasks"
            border
            :empty-text="taskEmptyText"
          >
            <el-table-column prop="id" :label="t('TaskID')" min-width="260">
              <template #default="{ row }">
                <CellActions :value="row.id" :copy="!!row.id" />
              </template>
            </el-table-column>
            <el-table-column prop="name" :label="t('Name')" min-width="260">
              <template #default="{ row }">
                <CellActions :value="row.name" :copy="!!row.name" />
              </template>
            </el-table-column>
            <el-table-column :label="t('TaskMonitorStartTime')" width="190">
              <template #default="{ row }">{{ formatTime(row.time_start) }}</template>
            </el-table-column>
            <el-table-column :label="t('TaskMonitorAcknowledged')" width="125">
              <template #default="{ row }">
                <ChoicesFormatter :cell-value="row.acknowledged" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="canViewLogs || canViewHistory || visibleTasks.some(showStopTask)"
              :label="t('Actions')"
              width="104"
              align="center"
              fixed="right"
            >
              <template #default="{ row }">
                <ActionsFormatter :key="row.id" :row="row" :col="taskActionColumn" />
              </template>
              <template #header><ActionColumnHeader /></template>
            </el-table-column>
          </el-table>
          <div
            v-if="tasks.length > pageSizes[0]"
            ref="taskViewport"
            class="list-pagination-viewport"
          >
            <el-pagination
              v-model:current-page="taskPage"
              v-model:page-size="taskPageSize"
              v-bind="taskPagerAttrs(taskPage, taskPageSize, tasks.length)"
              :layout="pagerLayout"
              class="monitor-pagination"
              :page-sizes="pageSizes"
              :total="tasks.length"
              popper-class="list-page-size-options"
              background
            />
          </div>
          <p class="monitor-hint">{{ t('TaskMonitorHistoryHelp') }}</p>
        </IBox>
      </template>
    </div>
  </TabPage>
</template>

<script setup>
import CellActions from '@/components/Table/CellActions.vue'
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import TabPage from '@/layout/components/TabPage/index.vue'
import TaskMonitorTasks from './TaskMonitorTasks.vue'
import IBox from '@/components/Common/IBox/index.vue'
import TableAction from '@/components/Table/ListTable/TableAction/index.vue'
import StatusLabel from '@/components/Table/TableFormatters/StatusLabel.vue'
import ActionsFormatter from '@/components/Table/TableFormatters/ActionsFormatter.vue'
import ChoicesFormatter from '@/components/Table/TableFormatters/ChoicesFormatter.vue'
import ActionColumnHeader from '@/components/Table/ActionColumnHeader.vue'
import { filterStaticRows } from '@/components/Table/TagSearch/expression'
import { useListPager } from '@/components/Table/Pagination/useListPager'
import request from '@/utils/request'
import { hasPermission, openTaskPage } from '@/utils/jms'

const { t, locale } = useI18n()
const router = useRouter()
const monitorTab = ref('Workers')
const pageSizes = [15, 30, 50, 100]
const pagerLayout = 'total, sizes, prev, pager, next'
const workerSearch = ref({})
const workerPage = ref(1)
const workerPageSize = ref(pageSizes[0])
const { paginationViewport: workerViewport, pagerAttrs: workerPagerAttrs } = useListPager()
const snapshot = ref(null)
const loading = ref(false)
const loadError = ref('')
const sampledNow = ref(Date.now())
const selectedWorkerName = ref('')
const taskState = ref('active')
const taskPage = ref(1)
const taskPageSize = ref(pageSizes[0])
const { paginationViewport: taskViewport, pagerAttrs: taskPagerAttrs } = useListPager()
const pollInterval = 10000
const taskStates = [
  { key: 'active', label: 'TaskMonitorActive', icon: 'nav-activity' },
  { key: 'reserved', label: 'TaskMonitorReserved', icon: 'nav-clock' },
  { key: 'scheduled', label: 'TaskMonitorScheduled', icon: 'nav-calendar' }
]
const workerMetrics = [
  { key: 'active_count', label: 'TaskMonitorActive' },
  { key: 'processed', label: 'TaskMonitorProcessed' },
  { key: 'failed', label: 'Failed' },
  { key: 'succeeded', label: 'Success' },
  { key: 'retried', label: 'Retry' },
  { key: 'reserved_count', label: 'TaskMonitorReserved' },
  { key: 'scheduled_count', label: 'TaskMonitorScheduled' }
]
const metrics = [
  { key: 'online_workers', label: 'TaskMonitorOnlineWorkers' },
  ...taskStates,
  { key: 'queued', label: 'TaskMonitorQueued' }
]
const canMonitor = computed(() => hasPermission('ops.view_taskmonitor'))
const canStopTasks = computed(() => hasPermission('ops.stop_taskmonitor'))
const stoppingTasks = ref(new Set())
const canViewTasks = computed(() => hasPermission('ops.view_celerytask'))
const canViewLogs = computed(() => hasPermission('ops.view_celerytaskexecution'))
const canViewHistory = computed(() => canViewTasks.value && canViewLogs.value)
const taskActionColumn = {
  formatterArgs: {
    hasUpdate: false,
    hasDelete: false,
    hasClone: false,
    extraActions: [
      {
        name: 'output',
        title: () => t('Output'),
        has: ({ row }) => canViewLogs.value && Boolean(row.id),
        callback: ({ row }) => openTaskPage(row.id)
      },
      {
        name: 'history',
        title: () => t('ExecutionHistory'),
        icon: 'nav-history',
        has: ({ row }) => canViewHistory.value && Boolean(row.definition_id),
        callback: ({ row }) => openHistory(row)
      },
      {
        name: 'stop',
        type: 'danger',
        title: () => t(taskState.value === 'active' ? 'Stop' : 'TaskMonitorRevoke'),
        icon: () => (taskState.value === 'active' ? 'action-stop-circle' : 'action-close'),
        has: ({ row }) => showStopTask(row),
        can: ({ row }) => canStopTask(row),
        callback: ({ row }) => stopTask(row)
      }
    ]
  }
}
const monitorTabs = computed(() => [
  { name: 'Workers', title: t('TaskMonitorWorkers') },
  { name: 'Tasks', title: t('TaskList'), hidden: !canMonitor.value || !canViewLogs.value }
])
const workers = computed(() => snapshot.value?.workers || [])
// The monitor returns a complete snapshot. Keep searches local to that snapshot.
const workerFields = new Set(['name', 'status'])
const getWorkerMetadata = () => ({
  filters: {
    name: { type: 'string', label: t('TaskMonitorWorker') },
    status: {
      type: 'choice',
      label: t('Status'),
      choices: [
        { value: 'online', label: t('TaskMonitorOnline') },
        { value: 'unavailable', label: t('TaskMonitorUnavailable') }
      ]
    }
  },
  search: { fields: [{ name: 'name', label: t('TaskMonitorWorker') }] }
})
const filteredWorkers = computed(() =>
  filterStaticRows(workers.value, workerSearch.value, workerFields, ['name'])
)
const visibleWorkers = computed(() =>
  filteredWorkers.value.slice(
    (workerPage.value - 1) * workerPageSize.value,
    workerPage.value * workerPageSize.value
  )
)
const queues = computed(() => snapshot.value?.queues || [])
const selectedWorker = computed(() =>
  workers.value.find((worker) => worker.name === selectedWorkerName.value)
)
const taskLimit = computed(() => snapshot.value?.task_limit || 100)
const tasks = computed(() =>
  (selectedWorker.value?.[taskState.value] || []).slice(0, taskLimit.value)
)
const visibleTasks = computed(() =>
  tasks.value.slice((taskPage.value - 1) * taskPageSize.value, taskPage.value * taskPageSize.value)
)
const taskEmptyText = computed(() =>
  typeof selectedWorker.value?.[`${taskState.value}_count`] === 'number'
    ? t('TaskMonitorNoTaskData')
    : t('TaskMonitorPartialData')
)
const listTruncated = computed(() => Boolean(selectedWorker.value?.truncated?.[taskState.value]))
const sampleErrors = computed(() => [...new Set(snapshot.value?.errors || [])])
const isStale = computed(() => {
  if (!snapshot.value) return false
  const timestamp = Date.parse(snapshot.value.sampled_at)
  return Boolean(
    loadError.value ||
    snapshot.value.stale ||
    !Number.isFinite(timestamp) ||
    sampledNow.value - timestamp > 30000
  )
})
let pollTimer = null
let requestController = null
let routeActive = false
let refreshRequested = false
let disposed = false

function formatCount(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—'
}

function formatLoadAverage(value) {
  return Array.isArray(value) && value.length === 3
    ? value.map((number) => number.toFixed(2)).join(', ')
    : '—'
}

function workerSummary({ columns }) {
  return columns.map((column, index) => {
    if (index === 0) return t('Total')
    if (!workerMetrics.some((metric) => metric.key === column.property)) return ''
    const values = filteredWorkers.value.map((worker) => worker[column.property])
    if (!values.length || values.some((value) => !Number.isFinite(value))) return '—'
    return formatCount(values.reduce((total, value) => total + value, 0))
  })
}

function formatTime(value) {
  if (value === null || value === undefined || value === '') return '—'
  const date = new Date(typeof value === 'number' ? value * 1000 : value)
  if (!Number.isFinite(date.getTime())) return '—'
  const language = locale.value.replace('_', '-')
  return date.toLocaleString(language, { hour12: false })
}

function queueNames(values) {
  return (
    (values || [])
      .map((value) => (typeof value === 'string' ? value : value.name))
      .filter(Boolean)
      .join(', ') || '—'
  )
}

function errorLabel(code) {
  const keys = {
    inspection_failed: 'TaskMonitorInspectionFailed',
    queue_depth_failed: 'TaskMonitorQueueFailed',
    no_workers: 'TaskMonitorNoWorkers',
    refresh_in_progress: 'TaskMonitorRefreshing'
  }
  return t(keys[code] || 'TaskMonitorPartialData')
}

function openHistory(task) {
  router.push({
    name: 'TaskDetail',
    params: { id: task.definition_id },
    query: { tab: 'TaskHistory' }
  })
}

function showStopTask(task) {
  return (
    canStopTasks.value &&
    selectedWorker.value?.status === 'online' &&
    Boolean(task.id) &&
    (taskState.value !== 'active' || task.can_stop === true)
  )
}

function canStopTask(task) {
  return showStopTask(task) && !stoppingTasks.value.has(task.id)
}

async function stopTask(task) {
  if (!canStopTask(task)) return
  const worker = selectedWorkerName.value
  const mode = taskState.value === 'active' ? 'running' : 'waiting'
  stoppingTasks.value.add(task.id)
  try {
    await ElMessageBox.confirm(
      t(mode === 'running' ? 'TaskMonitorStopConfirm' : 'TaskMonitorRevokeConfirm', {
        id: task.id
      }),
      t(mode === 'running' ? 'Stop' : 'TaskMonitorRevoke'),
      { type: 'warning', confirmButtonText: t('Confirm'), cancelButtonText: t('Cancel') }
    )
  } catch {
    stoppingTasks.value.delete(task.id)
    return
  }
  try {
    const result = await request.post(
      '/api/v1/ops/celery/monitor/stop/',
      {
        worker,
        task_id: task.id,
        mode
      },
      { timeout: 15000, disableFlashErrorMsg: true, 'axios-retry': { retries: 0 } }
    )
    if (result.status === 'revoked') {
      ElMessage.success(t('TaskMonitorRevoked'))
    } else {
      ElMessage.info(t('TaskMonitorStopRequested'))
    }
    await loadSnapshot()
  } catch (error) {
    const keys = {
      already_running: 'TaskMonitorStopAlreadyRunning',
      not_running: 'TaskMonitorStopNotRunning',
      not_found: 'TaskMonitorStopNotFound',
      unsupported_queue: 'TaskMonitorStopUnsupportedQueue',
      unsupported_pool: 'TaskMonitorStopUnsupportedPool',
      unavailable: 'TaskMonitorStopUnavailable'
    }
    ElMessage.error(t(keys[error.response?.data?.status] || 'TaskMonitorStopUnavailable'))
    await loadSnapshot()
  } finally {
    stoppingTasks.value.delete(task.id)
  }
}

function canPoll() {
  return (
    !disposed &&
    routeActive &&
    monitorTab.value === 'Workers' &&
    canMonitor.value &&
    !document.hidden
  )
}

function clearPollTimer() {
  window.clearTimeout(pollTimer)
  pollTimer = null
}

function pausePolling() {
  clearPollTimer()
  refreshRequested = false
  requestController?.abort()
}

async function loadSnapshot() {
  if (!canPoll()) return
  if (requestController) {
    refreshRequested = true
    return
  }
  clearPollTimer()
  const controller = new AbortController()
  requestController = controller
  loading.value = true
  try {
    const data = await request.get('/api/v1/ops/celery/monitor/', {
      signal: controller.signal,
      timeout: 15000,
      disableFlashErrorMsg: true,
      'axios-retry': { retries: 0 }
    })
    if (controller.signal.aborted || !canPoll()) return
    snapshot.value = data
    sampledNow.value = Date.now()
    loadError.value = ''
    if (!workers.value.some((worker) => worker.name === selectedWorkerName.value)) {
      selectedWorkerName.value = workers.value[0]?.name || ''
    }
  } catch (error) {
    if (controller.signal.aborted || !canPoll()) return
    sampledNow.value = Date.now()
    loadError.value = t(
      error.response?.status === 403 ? 'TaskMonitorNoPermission' : 'TaskMonitorLoadFailed'
    )
  } finally {
    requestController = null
    loading.value = false
    if (canPoll()) {
      pollTimer = window.setTimeout(loadSnapshot, refreshRequested ? 0 : pollInterval)
    }
    refreshRequested = false
  }
}

function activateRoute() {
  if (routeActive) return
  routeActive = true
  loadSnapshot()
}

function deactivateRoute() {
  routeActive = false
  pausePolling()
}

function onVisibilityChange() {
  if (document.hidden) pausePolling()
  else loadSnapshot()
}

watch(monitorTab, (tab) => {
  if (tab === 'Workers') loadSnapshot()
  else pausePolling()
})
watch([workerSearch, workerPageSize], () => {
  workerPage.value = 1
})
watch(
  () => filteredWorkers.value.length,
  (length) => {
    workerPage.value = Math.min(
      workerPage.value,
      Math.max(1, Math.ceil(length / workerPageSize.value))
    )
  }
)
watch([selectedWorkerName, taskState, taskPageSize], () => {
  taskPage.value = 1
})
watch(
  () => tasks.value.length,
  (length) => {
    taskPage.value = Math.min(taskPage.value, Math.max(1, Math.ceil(length / taskPageSize.value)))
  }
)
watch(canMonitor, (allowed) => {
  if (allowed) loadSnapshot()
  else {
    pausePolling()
    snapshot.value = null
    selectedWorkerName.value = ''
  }
})
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  activateRoute()
})
onActivated(activateRoute)
onDeactivated(deactivateRoute)
onBeforeUnmount(() => {
  disposed = true
  deactivateRoute()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<style scoped lang="scss">
.task-monitor {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.monitor-sampling,
.monitor-task-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.monitor-worker-name {
  --color-link: var(--el-text-color-regular);
}
.monitor-worker-toolbar {
  margin-bottom: 12px;
}
.monitor-sampling {
  font-size: 12px;
}
.monitor-hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}
p.monitor-hint {
  margin: 12px 0 0;
}
.monitor-summary {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
.summary-card {
  min-width: 0;
  strong {
    margin-top: 8px;
    color: var(--el-text-color-primary);
    font-size: 26px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
}
.summary-label {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.monitor-task-toolbar {
  margin-bottom: 12px;
  label {
    margin: 0;
    font-size: 13px;
  }
  .el-select {
    width: 320px;
    max-width: 100%;
  }
}
.task-state-icon {
  margin-inline-end: 6px;
  padding: 0;
}
.monitor-pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
:deep(.el-alert + .el-table) {
  margin-top: 12px;
}
@media (max-width: 1000px) {
  .monitor-summary {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 767px) {
  // Avoid doubling the empty row's height when the default half-width label wraps.
  .task-monitor :deep(.el-table__empty-text) {
    width: 100%;
    padding-inline: 12px;
    line-height: 1.6;
  }
}
@media (max-width: 600px) {
  .monitor-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
