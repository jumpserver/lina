<template>
  <div>
    <GenericListTable
      ref="ListTable"
      :header-actions="headerActions"
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :resource="$t('Job')"
      :table-config="tableConfig"
    />
    <JobRunDialog
      v-if="showJobRunDialog"
      v-model:visible="showJobRunDialog"
      :item="item"
      @submit="runJob"
    />
    <JobRunOptionsDialog
      v-if="showRunOptionsDialog"
      v-model:visible="showRunOptionsDialog"
      :item="item"
      @submit="onRunOptions"
    />
    <SetVariableDialog
      v-if="showVariableDialog"
      ref="variableDialog"
      v-model:visible="showVariableDialog"
      :form-data="formData"
      :query-param="'job=' + item.id"
      @submit="runJobWithParams"
    />
  </div>
</template>

<script lang="jsx">
import JobRunDialog from '@/views/ops/Job/JobRunDialog'
import JobRunOptionsDialog from '@/views/ops/Job/JobRunOptionsDialog.vue'
import GenericListTable from '@/components/Table/DrawerListTable'
import SetVariableDialog from '@/views/ops/Template/components/SetVariableDialog.vue'
import { openTaskPage } from '@/utils/jms/index'
import { parameterErrors } from '@/utils/jms/jobParameters'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'

export default {
  components: {
    GenericListTable,
    JobRunDialog,
    JobRunOptionsDialog,
    SetVariableDialog
  },
  props: {
    type: {
      type: String,
      default: 'adhoc'
    }
  },
  data() {
    const vm = this
    const perms = this.$store.getters['opsWorkspace/perms']
    const isRootOrg = this.$store.getters.currentOrgIsRoot
    return {
      createDrawer: () => import('@/views/ops/Job/JobUpdateCreate.vue'),
      detailDrawer: () => import('@/views/ops/Job/JobDetail/index.vue'),
      item: {},
      tableConfig: {
        url: `/api/v1/ops/job-templates/?type=${this.type}`,
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'type',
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
            width: '96px',
            formatter: (row) => {
              return row.type.label
            }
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
                    {vm.$t('OpsWorkspace.SchedulePaused')}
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
              onUpdate: ({ row, col }) => {
                vm.$refs.ListTable.onUpdate({ row, col, query: { _type: this.type } })
              },
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_jobtemplate') && perms.edit,
              hasClone: false,
              extraActions: [
                {
                  title: this.$t('Run'),
                  name: 'run',
                  order: 5,
                  type: 'primary',
                  can: this.$hasPerm('ops.add_jobexecution') && !isRootOrg && perms.run,
                  callback: ({ row }) => {
                    this.runOptions = null
                    this.startRun(row)
                  }
                },
                {
                  title: this.$t('OpsRunOptions.RunWithOptions'),
                  name: 'runWithOptions',
                  order: 6,
                  can: this.$hasPerm('ops.add_jobexecution') && !isRootOrg && perms.run,
                  callback: ({ row }) => {
                    this.item = row
                    this.showRunOptionsDialog = true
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
        onCreate: () => {
          vm.$refs.ListTable.onCreate({ query: { _type: this.type } })
        },
        hasRefresh: true,
        hasExport: false,
        hasImport: false
      },
      showJobRunDialog: false,
      showRunOptionsDialog: false,
      showVariableDialog: false,
      // Options chosen for the next run; null runs with the job defaults.
      runOptions: null
    }
  },
  computed: {
    formData() {
      return this.item.variable.map((data) => {
        return data.form_data
      })
    }
  },
  methods: {
    // Ask for parameters when the job has any, then run it.
    startRun(row) {
      this.item = row
      if (row?.use_parameter_define && row?.parameters_define) {
        const params = JSON.parse(row.parameters_define)
        if (Object.keys(params).length > 0) {
          this.showJobRunDialog = true
        }
      } else if (row?.variable?.length) {
        this.showVariableDialog = true
      } else {
        this.runJob(row)
      }
    },
    onRunOptions(options) {
      this.runOptions = options
      this.startRun(this.item)
    },
    runJob(row, parameters) {
      const data = { job: row.id, parameters }
      if (this.runOptions) data.run_options = this.runOptions
      this.$axios
        .post('/api/v1/ops/job-executions/', data)
        .then((resp) => {
          this.showVariableDialog = false
          openTaskPage(resp.task_id)
        })
        .catch((error) => {
          // Keep the dialog open with the errors on the parameters they belong to.
          const errors = parameterErrors(error)
          if (Object.keys(errors).length) this.$refs.variableDialog?.setErrors(errors)
        })
    },
    runJobWithParams(parameters) {
      this.runJob(this.item, parameters)
    }
  }
}
</script>
