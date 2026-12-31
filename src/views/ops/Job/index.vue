<template>
  <Page :hide-heading="!joined">
    <WorkspaceSectionSelect
      v-if="!joined"
      :label="$t('OpsJobConsole.Jobs')"
      :active="scheduled ? 'WorkspaceSchedules' : 'JobManagement'"
      :options="sections"
    />
    <JobCreateMenu
      v-slot="{ moreCreates, extraActions }"
      :joined="joined"
      :scheduled="scheduled"
      @create="openCreate"
    >
      <GenericListTable
        ref="list"
        activation-refresh="always"
        reload-order-query=""
        :quick-filters="quickFilters"
        :header-actions="{ ...headerActions, moreCreates, extraActions }"
        :create-drawer="createDrawer"
        :detail-drawer="detailDrawer"
        :get-drawer-title="getDrawerTitle"
        :resource="$t('Job')"
        :table-config="tableConfig"
        @loaded="onRunsLoaded"
      />
    </JobCreateMenu>
    <RunConfirmation
      v-if="confirmation"
      ref="runDialog"
      :key="JSON.stringify(confirmation.preview.versions)"
      @options-change="updateRunOptions"
      :busy="runBusy"
      :preview="confirmation.preview"
      @cancel="confirmation = null"
      @confirm="confirmRun"
    />
  </Page>
</template>

<script lang="jsx">
import { defineAsyncComponent, markRaw } from 'vue'
import { ElSkeleton } from 'element-plus'
import { formatDuration } from '@/utils/common/duration'
import { useRunRefresh } from '@/views/ops/Job/useRunRefresh'
import { executionStatusMark } from '@/views/ops/Execution/columns'
import {
  getWorkspacePerms,
  rowLocation,
  rowRequest,
  rowWorkspace,
  workspaceColumn
} from '@/utils/jms/opsWorkspace'
import { jobQuickFilters, jobSections } from './sections'
import { localZoneFor, scheduleText } from './schedule'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import WorkspaceSectionSelect from '../Workspace/WorkspaceSectionSelect.vue'
import JobCreateMenu from './JobCreateMenu.vue'
import { Page } from '@/layout/components'
import { templateTargetLabel } from '@/utils/jms/targets'
import { jobCodeLabel, jobSourceLabel, jobSourceOptions } from '@/utils/jms/jobSource'
import RunConfirmation from './RunConfirmation.vue'
import GenericListTable from '@/components/Table/DrawerListTable'
import { getTextDisplayWidth } from '@/components/Table/AutoDataTable/utils'
import { openTaskPage } from '@/utils/jms/index'
import { parameterErrors } from '@/utils/jms/jobParameters'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'

const statusTypes = {
  success: 'success',
  partial: 'warning',
  queued: 'warning',
  running: 'primary',
  cancelled: 'info',
  timeout: 'warning',
  failed: 'danger'
}

export default {
  setup: useRunRefresh,
  provide() {
    return { startSavedJob: this.startRun }
  },
  components: {
    Page,
    JobCreateMenu,
    WorkspaceSectionSelect,
    GenericListTable,
    RunConfirmation
  },
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    const isRootOrg = this.$store.getters.currentOrgIsRoot
    const joined = Boolean(this.$route.meta.joined)
    const recent = this.$route.name === 'RecentJobs'
    const favorites = this.$route.name === 'FavoriteJobs'
    const scheduled = ['ScheduledJobs', 'WorkspaceSchedules'].includes(this.$route.name)
    const query = new URLSearchParams()
    if (joined) query.set('workspace_scope', 'joined')
    if (recent) query.set('recent', '1')
    if (favorites) query.set('favorites', '1')
    if (scheduled) query.set('scheduled', 'true')
    const permissions = (row) => (joined ? getWorkspacePerms(rowWorkspace(this, row)) : perms)
    const canRun = ({ row }) =>
      this.$hasPerm('ops.add_jobexecution') && !isRootOrg && permissions(row).run && !this.runBusy
    const canEdit = (row) =>
      this.$hasPerm('ops.change_jobtemplate') && !isRootOrg && permissions(row).edit
    const identity = joined || perms.isTeam ? ['owner', 'run_as'] : ['run_as']
    const scope = joined ? ['workspace_id'] : []
    const lastRun = recent ? 'last_used' : 'date_last_run'
    const results = ['last_normal_status', 'last_check_status']
    const resultColumn = (label) => ({
      label,
      width: `${Math.max(92, getTextDisplayWidth(label) + 32)}px`,
      sortable: false,
      showOverflowTooltip: true,
      formatter: (row, column, status) => {
        if (!status) return '—'
        const text = status.value === 'partial' ? this.$t('Partial') : status.label
        return executionStatusMark(statusTypes[status.value], text)
      }
    })
    return {
      joined,
      scheduled,
      favorites,
      favoriting: new Set(),
      createDrawer: markRaw(
        defineAsyncComponent({
          loader: () => import('./JobUpdateCreate.vue'),
          loadingComponent: ElSkeleton,
          delay: 0
        })
      ),
      detailDrawer: () => import('@/views/ops/Job/JobDetail/index.vue'),
      sections: joined ? [] : jobSections(this),
      quickFilters: jobQuickFilters(this.$t, jobSourceOptions(this.$t)),
      tableConfig: {
        url: '/api/v1/ops/job-templates/' + (query.size ? '?' + query : ''),
        columnsShow: {
          min: ['is_favorite', 'name', ...scope, ...results, 'actions'],
          default: [
            'is_favorite',
            'name',
            ...scope,
            'type',
            'code_source',
            ...(scheduled
              ? ['periodic_display', 'next_run', ...identity]
              : ['targets', ...(!joined ? ['periodic_display'] : [])]),
            ...results,
            'actions'
          ]
        },
        columns: [
          'is_favorite',
          'name',
          ...scope,
          'type',
          'code_source',
          ...results,
          'summary',
          'average_time_cost',
          'targets',
          'is_periodic',
          'periodic_display',
          ...(scheduled ? ['next_run'] : []),
          ...identity,
          lastRun,
          'comment',
          'date_updated',
          'date_created',
          'actions'
        ],
        columnsMeta: {
          workspace_id: workspaceColumn(this),
          is_favorite: {
            label: '★',
            width: '48px',
            align: 'center',
            sortable: false,
            formatter: (row) => (
              <button
                type="button"
                class={['favorite-toggle', { marked: row.is_favorite }]}
                aria-label={this.$t(row.is_favorite ? 'RemoveFavorite' : 'OpsJobConsole.Favorite')}
                aria-pressed={row.is_favorite}
                disabled={this.favoriting.has(row.id)}
                onClick={(event) => {
                  event.stopPropagation()
                  this.toggleFavorite(row)
                }}
              >
                <svg-icon icon-class={row.is_favorite ? 'action-star-filled' : 'action-star'} />
              </button>
            )
          },
          code_source: {
            label: this.$t('OpsInventory.ExecutionContent'),
            minWidth: '154px',
            sortable: false,
            showOverflowTooltip: true,
            formatter: (row) => jobCodeLabel(this.$t, row)
          },
          name: {
            minWidth: '140px',
            formatter: DetailFormatter,
            formatterArgs: {
              can: true,
              ...(joined && {
                onClick: ({ row }) => this.$router.push(rowLocation(this, row, 'JobDetail'))
              }),
              getRoute: ({ row }) => ({
                name: 'JobDetail',
                params: { id: row.id }
              })
            }
          },
          type: {
            width: '88px',
            formatter: (row) => jobSourceLabel(this.$t, row)
          },
          comment: {
            width: '240px'
          },
          next_run: {
            label: this.$t('NextExecution'),
            formatter: (row) => {
              if (!row.next_run) return '-'
              const local = localZoneFor(row.schedule_timezone)
              return [toSafeLocalDateStr(row.next_run), local].filter(Boolean).join(' ')
            },
            sortable: false,
            minWidth: '164px'
          },
          periodic_display: {
            minWidth: scheduled ? '120px' : '140px',
            formatter: (row) => (
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; word-break: normal; overflow-wrap: anywhere">
                <span>
                  {row.is_periodic || row.schedule_paused_reason ? scheduleText(row, this.$t) : '-'}
                </span>
                {row.schedule_paused_reason ? (
                  <el-tag
                    type="warning"
                    size="small"
                    disable-transitions
                    title={row.schedule_paused_reason}
                  >
                    {this.$t('OpsWorkspace.SchedulePaused')}
                  </el-tag>
                ) : null}
              </div>
            )
          },
          owner: {
            width: '140px',
            formatter: (row) => <span>{row.owner?.name || '-'}</span>
          },
          run_as: {
            width: '120px',
            formatter: (row) => <span>{row.run_as?.label || '-'}</span>
          },
          summary: {
            label: this.$t('Summary'),
            formatter: (row) => {
              return row.summary['success'] + '/' + row.summary['total']
            }
          },
          average_time_cost: {
            minWidth: '135px',
            formatter: (row) => formatDuration(row.average_time_cost) || '-'
          },
          targets: {
            label: this.$t('OpsInventory.Targets'),
            sortable: false,
            formatter: (row) => templateTargetLabel(row, this.$t)
          },
          last_normal_status: resultColumn(this.$t('OpsJobConsole.LastNormal')),
          last_check_status: resultColumn(this.$t('OpsJobConsole.LastDryRun')),
          [lastRun]: {
            label: this.$t(recent ? 'RecentlyUsed' : 'LatestExecution'),
            width: scheduled ? '92px' : '140px',
            formatter: DateFormatter,
            formatterArgs: { relative: true }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: ({ row }) => canEdit(row),
              ...(joined && {
                onUpdate: ({ row }) => this.$router.push(rowLocation(this, row, 'JobUpdate'))
              }),
              updateRoute: 'JobUpdate',
              hasDelete: !joined,
              canDelete: this.$hasPerm('ops.delete_jobtemplate') && perms.edit,
              hasClone: false,
              extraActions: [
                {
                  title: this.$t('Run'),
                  name: 'run',
                  primary: true,
                  type: 'primary',
                  can: canRun,
                  callback: ({ row }) => this.startRun(row.id, {}, undefined, row.workspace_id)
                },
                {
                  title: this.$t('OpsJobConsole.EditSchedule'),
                  name: 'editSchedule',
                  icon: 'nav-clock',
                  order: 15,
                  has: ({ row }) => canEdit(row),
                  callback: ({ row }) => this.openSchedule(row)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasCreate: false,
        hasBulkDelete: !joined && perms.edit,
        createRoute: 'JobCreate',
        searchConfig: {
          excludeFields: [
            'type',
            'execution_source',
            ...(!joined || scheduled ? ['is_periodic'] : [])
          ]
        },
        hasRefresh: true,
        hasExport: false,
        hasImport: false
      },
      confirmation: null,
      runBusy: false,
      runRequest: null
    }
  },
  mounted() {
    this.openRequestedCreate()
  },
  activated() {
    this.openRequestedCreate()
  },
  deactivated() {
    this.runRequest?.abort()
    this.confirmation = null
  },
  beforeUnmount() {
    this.runRequest?.abort()
  },
  methods: {
    openRequestedCreate() {
      if (this.joined) return
      const history = this.$router.options.history
      const type = history.state?.createJobType
      if (!type) return
      const resource = history.state?.createJobResource
      // Consume once, including when KeepAlive activates immediately after mounting.
      history.replace(history.location, {
        ...history.state,
        createJobType: null,
        createJobResource: null
      })
      if (this.$store.getters['opsWorkspace/perms'].edit && this.$router.hasRoute('JobCreate')) {
        this.openCreate(type, resource)
      }
    },
    openCreate(type, resource) {
      this.$refs.list.onCreate({
        jobCreate: {
          type,
          ...(resource && { id: resource }),
          ...(this.scheduled && { scheduled: '1' })
        }
      })
    },
    getDrawerTitle({ action, row, query }) {
      if (action === 'detail') return row.name
      if (query?.schedule === '1') return this.$t('OpsJobConsole.EditSchedule') + ' · ' + row.name
      return this.$t(action === 'update' ? 'JobTemplateUpdate' : 'JobTemplateCreate')
    },
    openSchedule(row) {
      if (!this.joined) return this.$refs.list.onUpdate({ row, query: { schedule: '1' } })
      const location = rowLocation(this, row, 'JobUpdate')
      location.query.schedule = '1'
      return this.$router.push(location)
    },
    async toggleFavorite(row) {
      if (this.favoriting.has(row.id)) return
      this.favoriting.add(row.id)
      try {
        const response = await this.$axios.post(
          '/api/v1/ops/job-templates/' + row.id + '/favorite/',
          { favorite: !row.is_favorite },
          rowRequest(row.workspace_id)
        )
        row.is_favorite = response.is_favorite
        if (this.favorites && !response.is_favorite) this.$refs.list.reloadTable()
      } finally {
        this.favoriting.delete(row.id)
      }
    },
    startRun(id, choice = {}, options, workspaceId) {
      if (this.confirmation) return
      return this.previewRun(id, choice, options, workspaceId)
    },
    updateRunOptions(changes) {
      const { id, preview, options, workspaceId } = this.confirmation
      const choice = { revision: preview.versions.template }
      return this.previewRun(id, choice, { ...options, ...changes }, workspaceId)
    },
    async previewRun(id, choice, options, workspaceId) {
      if (this.runBusy) return
      this.runBusy = true
      try {
        await this.loadRunPreview(id, choice, options, workspaceId)
      } finally {
        this.runBusy = false
      }
    },
    async loadRunPreview(id, choice, options, workspaceId) {
      const controller = new AbortController()
      this.runRequest = controller
      const preview = await this.$axios.post(
        '/api/v1/ops/job-templates/' + id + '/preview-run/',
        { ...choice, run_options: options },
        { ...rowRequest(workspaceId), signal: controller.signal }
      )
      if (controller.signal.aborted || !preview?.preview_hash) return
      this.confirmation = { id, workspaceId, options, preview }
    },
    async confirmRun(parameters) {
      const pending = this.confirmation
      if (!pending?.preview.runnable || pending.preview.required_error || this.runBusy) return
      const { id, workspaceId, options, preview } = pending
      const payload = { job: id, preview_hash: preview.preview_hash }
      if (preview.versions.template) payload.revision = preview.versions.template
      if (options) payload.run_options = options
      if (parameters) payload.parameters = parameters
      this.runBusy = true
      try {
        const resp = await this.$axios.post(
          '/api/v1/ops/job-executions/',
          payload,
          rowRequest(workspaceId)
        )
        this.confirmation = null
        this.onRunSubmitted()
        openTaskPage(resp.task_id)
      } catch (error) {
        if (error?.response?.data?.code === 'run_preview_changed') {
          // Drop the old form even when the new preview has the same template version.
          this.confirmation = null
          if (this.runRequest?.signal.aborted) return
          const choice = { revision: payload.revision }
          await this.loadRunPreview(id, choice, options, workspaceId)
          return
        }
        const errors = parameterErrors(error)
        if (Object.keys(errors).length) this.$refs.runDialog?.setErrors(errors)
        else this.confirmation = null
      } finally {
        this.runBusy = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.favorite-toggle) {
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--el-text-color-placeholder);
  font-size: 16px;
  &:hover {
    background: var(--el-fill-color-light);
  }
  &.marked,
  &:hover {
    color: var(--el-color-warning);
  }
}
</style>
