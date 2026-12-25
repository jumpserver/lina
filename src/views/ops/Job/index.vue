<template>
  <Page>
    <GenericListTable
      :quick-filters="quickFilters"
      :header-actions="headerActions"
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :resource="$t('Job')"
      :table-config="tableConfig"
    />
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
    <SetVariableDialog
      v-if="showVariableDialog"
      ref="variableDialog"
      v-model:visible="showVariableDialog"
      :form-data="pendingRun.parameters"
      :query-param="pendingRun.query"
      @submit="runJobWithParams"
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
import { Page } from '@/layout/components'
import { jobSourceLabel, jobSourceOptions } from '@/utils/jms/jobSource'
import JobRunOptionsDialog from '@/views/ops/Job/JobRunOptionsDialog.vue'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import GenericListTable from '@/components/Table/DrawerListTable'
import SetVariableDialog from '@/views/ops/Template/components/SetVariableDialog.vue'
import RunVersionDialog from '@/views/ops/Revision/RunVersionDialog.vue'
import { openTaskPage } from '@/utils/jms/index'
import { parameterErrors } from '@/utils/jms/jobParameters'
import { revisionUrl } from '@/utils/jms/resourceRevisions'
import { revisionColumnMeta } from '@/views/ops/Revision/columns'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'

export default {
  components: {
    Page,
    GenericListTable,
    LibraryItemDialog,
    JobRunOptionsDialog,
    RunVersionDialog,
    SetVariableDialog
  },
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    const isRootOrg = this.$store.getters.currentOrgIsRoot
    const canRun = () =>
      this.$hasPerm('ops.add_jobexecution') && !isRootOrg && perms.run && !this.runBusy
    return {
      createDrawer: () => import('@/views/ops/Job/JobUpdateCreate.vue'),
      detailDrawer: () => import('@/views/ops/Job/JobDetail/index.vue'),
      item: {},
      quickFilters: [
        {
          label: this.$t('Type'),
          options: jobSourceOptions(this.$t).map(({ value, label }) => ({
            label,
            filter: { execution_source: value }
          }))
        }
      ],
      tableConfig: {
        url: '/api/v1/ops/job-templates/',
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'type',
            'latest_revision',
            'asset_amount',
            'average_time_cost',
            'summary',
            ...(perms.isTeam ? ['owner'] : []),
            'periodic_display',
            'date_last_run',
            'actions'
          ]
        },
        columns: [
          'name',
          'type',
          'latest_revision',
          'summary',
          'average_time_cost',
          'asset_amount',
          'is_periodic',
          'periodic_display',
          ...(perms.isTeam ? ['owner', 'run_as'] : []),
          'date_last_run',
          'comment',
          'date_updated',
          'date_created',
          'actions'
        ],
        columnsMeta: {
          latest_revision: revisionColumnMeta(this),
          name: {
            minWidth: '140px',
            formatter: DetailFormatter,
            formatterArgs: {
              can: true,
              getRoute: ({ row }) => ({
                name: 'JobDetail',
                params: { id: row.id }
              })
            }
          },
          type: {
            minWidth: '124px',
            formatter: (row) => jobSourceLabel(this.$t, row)
          },
          comment: {
            width: '240px'
          },
          periodic_display: {
            minWidth: '140px',
            formatter: (row) => (
              <span style="display: inline-flex; align-items: center; gap: 6px">
                <span>{row.is_periodic ? row.periodic_display : '-'}</span>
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
          asset_amount: {
            label: this.$t('AssetsOfNumber'),
            formatter: (row) => {
              return row.assets.length
            }
          },
          date_last_run: {
            width: '140px',
            formatter: DateFormatter,
            formatterArgs: { relative: true }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: this.$hasPerm('ops.change_jobtemplate') && !isRootOrg && perms.edit,
              updateRoute: 'JobUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_jobtemplate') && perms.edit,
              hasClone: false,
              extraActions: [
                {
                  title: this.$t('Run'),
                  name: 'run',
                  order: 5,
                  type: 'primary',
                  can: canRun,
                  callback: ({ row }) => this.startRun(row.id)
                },
                {
                  // A published revision other than the latest, or the draft (editors).
                  title: this.$t('OpsRevision.RunVersion'),
                  name: 'runVersion',
                  order: 6,
                  can: canRun,
                  callback: ({ row }) => {
                    if (this.runBusy) return
                    this.item = row
                    this.showRunVersionDialog = true
                  }
                },
                {
                  title: this.$t('OpsRunOptions.RunWithOptions'),
                  name: 'runWithOptions',
                  order: 7,
                  can: canRun,
                  callback: ({ row }) => this.openRunOptions(row.id)
                },
                {
                  // System administrators publish a revision for every organization.
                  title: this.$t('OpsLibrary.Publish'),
                  name: 'publish',
                  order: 8,
                  has: this.$hasPerm('ops.add_libraryitem'),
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
        hasCreate: perms.edit,
        hasBulkDelete: perms.edit,
        createRoute: 'JobCreate',
        searchConfig: { excludeFields: ['type', 'execution_source'] },
        hasRefresh: true,
        hasExport: false,
        hasImport: false
      },
      // The template being published to the template market.
      publishing: null,
      showRunOptionsDialog: false,
      showRunVersionDialog: false,
      showVariableDialog: false,
      canEditJobs: perms.edit && this.$hasPerm('ops.change_jobtemplate'),
      runBusy: false,
      runRequest: null,
      pendingRun: null
    }
  },
  beforeUnmount() {
    this.runRequest?.abort()
  },
  methods: {
    async openRunOptions(id) {
      if (this.runBusy) return
      this.runBusy = true
      this.runRequest = new AbortController()
      try {
        // Keep the form, parameter lookup and execution on the same published version.
        const { content, version } = await this.$axios.get(
          revisionUrl('jobTemplate', id, 'latest'),
          {
            signal: this.runRequest.signal
          }
        )
        if (this.runRequest.signal.aborted || !content || !version) return
        this.item = { ...content, id, version }
        this.showRunOptionsDialog = true
      } finally {
        this.runBusy = false
      }
    },
    async startRun(id, choice = {}, options) {
      if (this.runBusy || this.showVariableDialog) return
      this.runBusy = true
      this.runRequest = new AbortController()
      const payload = { job: id, ...choice }
      if (options) payload.run_options = options
      const query = new URLSearchParams({ job: id })
      if (choice.draft) query.set('draft', '1')
      if (choice.revision) query.set('revision', String(choice.revision))
      try {
        const data = await this.$axios.get(`/api/v1/ops/variables/form-data/?${query}`, {
          signal: this.runRequest.signal
        })
        if (this.runRequest.signal.aborted || !Array.isArray(data?.parameters)) return
        if (data.parameters.length) {
          this.pendingRun = { payload, parameters: data.parameters, query: query.toString() }
          this.showVariableDialog = true
        } else {
          await this.runJob(payload)
        }
      } finally {
        this.runBusy = false
      }
    },
    onRunVersion(choice) {
      return this.startRun(this.item.id, choice)
    },
    onRunOptions(options) {
      return this.startRun(this.item.id, { revision: this.item.version }, options)
    },
    async runJob(payload) {
      try {
        const resp = await this.$axios.post('/api/v1/ops/job-executions/', payload)
        this.showVariableDialog = false
        openTaskPage(resp.task_id)
      } catch (error) {
        const errors = parameterErrors(error)
        if (Object.keys(errors).length) this.$refs.variableDialog?.setErrors(errors)
      }
    },
    async runJobWithParams(parameters) {
      if (this.runBusy || !this.showVariableDialog) return
      this.runBusy = true
      try {
        await this.runJob({ ...this.pendingRun.payload, parameters })
      } finally {
        this.runBusy = false
      }
    }
  }
}
</script>
