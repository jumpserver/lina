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
        :resource="$t('Job')"
        :table-config="tableConfig"
        @loaded="onRunsLoaded"
      />
    </JobCreateMenu>
    <JobRunOptionsDialog
      v-if="showRunOptionsDialog"
      v-model:visible="showRunOptionsDialog"
      :item="item"
      @submit="onRunOptions"
    />
    <RunVersionDialog
      v-if="showRunVersionDialog"
      v-model:visible="showRunVersionDialog"
      :can-edit="canEditJobs"
      :item="item"
      @submit="onRunVersion"
    />
    <RunConfirmation
      v-if="confirmation"
      ref="runDialog"
      :key="JSON.stringify(confirmation.preview.versions)"
      @group-change="changeRunGroup"
      :busy="runBusy"
      :preview="confirmation.preview"
      @cancel="confirmation = null"
      @confirm="confirmRun"
    />
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="job_template"
      :resource="publishing"
      @close="publishing = null"
      @done="publishing = null"
    />
  </Page>
</template>

<script lang="jsx">
import { defineAsyncComponent, markRaw } from 'vue'
import { ElSkeleton } from 'element-plus'
import { useRunRefresh } from '@/views/ops/Job/useRunRefresh'
import {
  getWorkspacePerms,
  rowLocation,
  rowRequest,
  rowWorkspace,
  workspaceColumn
} from '@/utils/jms/opsWorkspace'
import { jobQuickFilters, jobSections } from './sections'
import { scheduleText } from './schedule'
import WorkspaceSectionSelect from '../Workspace/WorkspaceSectionSelect.vue'
import JobCreateMenu from './JobCreateMenu.vue'
import { Page } from '@/layout/components'
import { templateTargetLabel } from '@/utils/jms/targets'
import { jobSourceLabel, jobSourceOptions } from '@/utils/jms/jobSource'
import RunConfirmation from './RunConfirmation.vue'
import JobRunOptionsDialog from '@/views/ops/Job/JobRunOptionsDialog.vue'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import GenericListTable from '@/components/Table/DrawerListTable'
import RunVersionDialog from '@/views/ops/Revision/RunVersionDialog.vue'
import { openTaskPage } from '@/utils/jms/index'
import { parameterErrors } from '@/utils/jms/jobParameters'
import { revisionLabel, revisionUrl } from '@/utils/jms/resourceRevisions'
import { revisionBadge } from '../heading'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'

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
    LibraryItemDialog,
    JobRunOptionsDialog,
    RunConfirmation,
    RunVersionDialog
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
      item: {},
      sections: joined ? [] : jobSections(this),
      quickFilters: jobQuickFilters(this.$t, jobSourceOptions(this.$t)),
      tableConfig: {
        url: '/api/v1/ops/job-templates/' + (query.size ? '?' + query : ''),
        columnsShow: {
          min: ['is_favorite', 'name', ...scope, 'actions'],
          default: [
            'is_favorite',
            'name',
            ...scope,
            'type',
            'latest_revision',
            'has_unpublished_changes',
            ...(scheduled
              ? ['periodic_display', 'next_run', ...identity]
              : ['targets', ...(!joined ? ['periodic_display'] : [])]),
            'last_status',
            lastRun,
            'actions'
          ]
        },
        columns: [
          'is_favorite',
          'name',
          ...scope,
          'type',
          'latest_revision',
          'has_unpublished_changes',
          'last_status',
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
          latest_revision: {
            label: this.$t('OpsRevision.PublishedColumn'),
            width: '92px',
            formatter: (row) => revisionLabel(row.latest_revision) || '-'
          },
          has_unpublished_changes: {
            label: this.$t('PublishStatus'),
            minWidth: '112px',
            sortable: false,
            formatter: (row) => {
              const badge = revisionBadge(this, row)
              return (
                <el-tag
                  type={badge ? 'warning' : 'success'}
                  size="small"
                  disable-transitions
                  title={badge?.tip}
                >
                  {badge?.text || this.$t('OpsRevision.Published')}
                </el-tag>
              )
            }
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
            ...(scheduled ? { width: '88px' } : { minWidth: '124px' }),
            formatter: (row) => jobSourceLabel(this.$t, row)
          },
          comment: {
            width: '240px'
          },
          next_run: {
            label: this.$t('NextExecution'),
            formatter: DateFormatter,
            sortable: false,
            minWidth: '164px'
          },
          periodic_display: {
            minWidth: scheduled ? '120px' : '140px',
            formatter: (row) => (
              <span style="display: inline-flex; align-items: center; gap: 6px">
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
              </span>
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
            formatter: (row) => {
              return row.average_time_cost.toFixed(2) + 's'
            }
          },
          targets: {
            label: this.$t('OpsInventory.Targets'),
            sortable: false,
            formatter: (row) =>
              (row.has_unpublished_changes ? this.$t('OpsRevision.Draft') + ' · ' : '') +
              templateTargetLabel(row, this.$t)
          },
          last_status: {
            label: this.$t('OpsJobConsole.ExecutionStatus'),
            width: '100px',
            formatter: ({ last_status: status }) => {
              if (!status) return '-'
              const type = {
                success: 'success',
                partial: 'warning',
                queued: 'warning',
                running: 'primary',
                cancelled: 'info',
                timeout: 'warning',
                failed: 'danger'
              }
              return (
                <el-tag type={type[status.value]} size="small" disable-transitions>
                  {status.value === 'partial' ? this.$t('Partial') : status.label}
                </el-tag>
              )
            }
          },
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
                  order: 5,
                  type: 'primary',
                  can: canRun,
                  callback: ({ row }) => this.startRun(row.id, {}, undefined, row.workspace_id)
                },
                {
                  // A published revision other than the latest, or the draft (editors).
                  title: this.$t('OpsRevision.RunVersion'),
                  name: 'runVersion',
                  order: 6,
                  can: canRun,
                  callback: ({ row }) => {
                    if (this.runBusy) return
                    this.canEditJobs = canEdit(row)
                    this.item = row
                    this.showRunVersionDialog = true
                  }
                },
                {
                  title: this.$t('OpsRunOptions.RunWithOptions'),
                  name: 'runWithOptions',
                  order: 7,
                  can: canRun,
                  callback: ({ row }) => this.openRunOptions(row.id, row.workspace_id)
                },
                ...['pause', 'resume'].map((action) => ({
                  name: action + 'Schedule',
                  title: this.$t(
                    action === 'pause'
                      ? 'OpsJobConsole.PauseSchedule'
                      : 'OpsJobConsole.ResumeSchedule'
                  ),
                  has: ({ row }) =>
                    canEdit(row) &&
                    (action === 'pause' ? row.is_periodic : !!row.schedule_paused_reason),
                  callback: ({ row }) => this.changeSchedule(row, action)
                })),
                {
                  // System administrators publish a revision for every organization.
                  title: this.$t('OpsLibrary.Publish'),
                  name: 'publish',
                  order: 8,
                  has: !joined && this.$hasPerm('ops.add_libraryitem'),
                  can: ({ row }) => Boolean(row.latest_revision),
                  callback: ({ row }) => {
                    this.publishing = row
                  }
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
      // The template being published to the template market.
      publishing: null,
      showRunOptionsDialog: false,
      showRunVersionDialog: false,
      canEditJobs: perms.edit && this.$hasPerm('ops.change_jobtemplate'),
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
    this.showRunOptionsDialog = false
    this.showRunVersionDialog = false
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
    async changeSchedule(row, action) {
      const title = this.$t(
        action === 'pause' ? 'OpsJobConsole.PauseSchedule' : 'OpsJobConsole.ResumeSchedule'
      )
      const plan = scheduleText(row, this.$t)
      const label = [row.name, plan, row.run_as?.label, row.owner?.name].filter(Boolean).join(' · ')
      if (!(await this.$confirm(label, title).catch(() => false))) return
      await this.$axios.post(
        '/api/v1/ops/job-templates/' + row.id + '/' + action + '-schedule/',
        {},
        rowRequest(row.workspace_id)
      )
      this.$refs.list.reloadTable()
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
    async openRunOptions(id, workspaceId) {
      if (this.runBusy) return
      this.runBusy = true
      this.runRequest = new AbortController()
      try {
        // Keep the form, parameter lookup and execution on the same published version.
        const { content, version } = await this.$axios.get(
          revisionUrl('jobTemplate', id, 'latest'),
          {
            ...rowRequest(workspaceId),
            signal: this.runRequest.signal
          }
        )
        if (this.runRequest.signal.aborted || !content || !version) return
        this.item = { ...content, id, version, workspace_id: workspaceId }
        this.showRunOptionsDialog = true
      } finally {
        this.runBusy = false
      }
    },
    startRun(id, choice = {}, options, workspaceId) {
      if (this.confirmation) return
      return this.previewRun(id, choice, options, workspaceId)
    },
    changeRunGroup(group) {
      const { id, preview, options, workspaceId } = this.confirmation
      const choice = preview.draft ? { draft: true } : { revision: preview.versions.template }
      return this.previewRun(id, choice, { ...options, target_group: group }, workspaceId)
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
      else payload.draft = true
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
          const choice = payload.draft ? { draft: true } : { revision: payload.revision }
          await this.loadRunPreview(id, choice, options, workspaceId)
          return
        }
        const errors = parameterErrors(error)
        if (Object.keys(errors).length) this.$refs.runDialog?.setErrors(errors)
        else this.confirmation = null
      } finally {
        this.runBusy = false
      }
    },
    onRunVersion(choice) {
      return this.startRun(this.item.id, choice, undefined, this.item.workspace_id)
    },
    onRunOptions(options) {
      return this.startRun(
        this.item.id,
        { revision: this.item.version },
        options,
        this.item.workspace_id
      )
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
