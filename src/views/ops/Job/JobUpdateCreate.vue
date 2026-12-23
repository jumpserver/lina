<template>
  <div v-if="ready">
    <VariableHelpDialog v-model:visible="showHelpDialog" />
    <GenericCreateUpdatePage
      v-bind="{ ...$data, ...$attrs }"
      ref="form"
      @submit-success="openExecutionLog"
    />
  </div>
</template>

<script>
import AssetSelect from '@/components/Apps/AssetSelect'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect/index.vue'
import { Required } from '@/components/Form/DataForm/rules'
import CodeEditor from '@/components/Form/FormFields/CodeEditor'
import { crontab, interval } from '@/components/const'
import i18n from '@/i18n/i18n'
import { GenericCreateUpdatePage } from '@/layout/components'
import { openTaskPage } from '@/utils/jms'
import VariableHelpDialog from '@/views/ops/Adhoc/VariableHelpDialog.vue'
import LoadTemplateLink from '@/views/ops/Job/components/LoadTemplateLink.vue'
import PlaybookEntrySelect from '@/views/ops/Job/components/PlaybookEntrySelect.vue'
import Variable from '@/views/ops/Template/components/Variable'
import { poolAssetSelectProps } from '@/views/ops/Workspace/poolAssets'
import { RUN_OPTION_FIELD_NAMES, runOptionFieldsMeta } from '@/views/ops/Job/runOptionFields'
import { packRunOptions, supportsRunOptions, unpackRunOptions } from '@/utils/jms/runOptions'

export default {
  components: {
    GenericCreateUpdatePage,
    VariableHelpDialog
  },
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    return {
      ready: false,
      showHelpDialog: false,
      instantTask: false,
      url: '/api/v1/ops/jobs/',
      fields: [
        [this.$t('Basic'), ['name', 'type', 'instant']],
        [this.$t('Asset'), ['assets', 'nodes', 'runas', 'runas_policy']],
        [
          this.$t('Task'),
          [
            'module',
            'argsLoadFromTemplate',
            'args',
            'playbook',
            'playbook_entry',
            'variable',
            'chdir',
            'timeout',
            'parameters'
          ]
        ],
        // Ansible options of every run (forks, dry run, tags, host limit); folded by default.
        [this.$t('OpsRunOptions.Title'), RUN_OPTION_FIELD_NAMES, { collapsed: true }],
        [this.$t('Plan'), ['run_after_save', 'is_periodic', 'interval', 'crontab']],
        // Team workspaces choose who scheduled runs run as.
        ...(perms.isTeam ? [[this.$t('OpsWorkspace.RunIdentity'), ['run_as', 'owner']]] : []),
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        type: 'adhoc',
        module: 'shell',
        args: '',
        runas_policy: 'skip',
        runAfterSave: false,
        instant: false,
        parameters_define: '{}',
        is_periodic: false,
        crontab: '0 0 * * *',
        playbook_entry: '',
        ...unpackRunOptions({})
      },
      fieldsMeta: {
        ...runOptionFieldsMeta(this.$t, (form) => form.type),
        runas_policy: {
          helpText: this.$tc('RunasPolicyHelpText')
        },
        name: {
          rules: [Required],
          hidden: (formValue) => {
            return this.instantTask
          }
        },
        comment: {
          hidden: () => {
            return this.instantTask
          }
        },
        type: {
          hidden: () => {
            return true
          }
        },
        module: {
          label: this.$t('Module'),
          hidden: (formValue) => {
            return formValue.type !== 'adhoc'
          },
          on: {
            change: ([event], updateForm) => {
              this.fieldsMeta.args.el.options.mode = event
            }
          }
        },
        playbook: {
          rules: [Required],
          hidden: (formValue) => {
            return formValue.type !== 'playbook'
          },
          el: {
            multiple: false,
            value: [],
            ajax: {
              url: '/api/v1/ops/playbooks/',
              transformOption: (item) => {
                return { label: item.name, value: item.id }
              }
            }
          },
          on: {
            change: ([event], updateForm) => {
              if (!event.pk) {
                return
              }
              this.fieldsMeta.playbook_entry.el.playbook = event.pk
              this.queryParam = `playbook=${event.pk}`
              this.$axios.get(`/api/v1/ops/playbooks/${event.pk}/`).then((data) => {
                data?.variable.map((item) => {
                  delete item.job
                  delete item.playbook
                  delete item.id
                  return item
                })
                updateForm({ variable: data.variable })
              })
            }
          }
        },
        playbook_entry: {
          component: PlaybookEntrySelect,
          label: this.$t('OpsPlaybookEntry.Label'),
          helpText: this.$t('OpsPlaybookEntry.Help'),
          hidden: (formValue) => formValue.type !== 'playbook',
          el: { playbook: '' }
        },
        // Team workspaces run on their asset pool; personal ones on the user's own permissions.
        assets: perms.isTeam
          ? {
              type: 'resourceSelect',
              component: ResourceSelect,
              label: this.$t('Asset'),
              helpText: this.$t('OpsWorkspace.PoolAssetsHelp'),
              el: { value: [], ...poolAssetSelectProps(this.$t) }
            }
          : {
              type: 'assetSelect',
              component: AssetSelect,
              label: this.$t('Asset'),
              el: {
                userAssets: true,
                baseUrl: '/api/v1/perms/users/self/assets/',
                value: []
              }
            },
        nodes: {
          hidden: () => perms.isTeam,
          el: {
            value: [],
            ajax: {
              url: '/api/v1/perms/users/self/nodes/',
              filterOption: (item) => {
                if (item.value !== 'favorite') {
                  return item
                }
              },
              transformOption: (item) => {
                return { label: item.full_value || item.name, value: item.id }
              }
            }
          }
        },
        argsLoadFromTemplate: {
          label: this.$t('Templates'),
          hidden: (formValue) => {
            return formValue.type !== 'adhoc'
          },
          component: LoadTemplateLink,
          on: {
            change: ([event], updateForm) => {
              updateForm({
                args: event.args,
                module: event.module.value,
                variable: event.variable
              })
            }
          }
        },
        args: {
          rules: [Required],
          hidden: (formValue) => {
            return formValue.type !== 'adhoc'
          },
          component: CodeEditor,
          el: {
            options: {
              mode: 'shell'
            },
            toolbar: [
              {
                type: 'button',
                icon: 'fa-question-circle',
                tip: this.$t('SaveCommand'),
                align: 'right',
                callback: () => {
                  this.showHelpDialog = true
                }
              }
            ]
          }
        },
        variable: {
          component: Variable
        },
        timeout: {
          helpText: i18n.t('TimeoutHelpText')
        },
        instant: {
          hidden: () => {
            return true
          }
        },
        chdir: {
          helpText: i18n.t('ChdirHelpText'),
          hidden: (formValue) => {
            return formValue.type !== 'adhoc'
          }
        },
        run_after_save: {
          type: 'checkbox',
          hidden: (formValue) => {
            return true
          }
        },
        is_periodic: {
          type: 'checkbox',
          hidden: () => {
            return this.instantTask
          }
        },
        parameters: {
          hidden: () => {
            return true
          }
        },
        interval,
        crontab,
        run_as: {
          hidden: () => this.instantTask,
          helpText: this.$t('OpsWorkspace.RunAsHelp'),
          // Only workspace owners may make scheduled runs run as System.
          options: [
            { label: this.$t('OpsWorkspace.RunAsOwner'), value: 'owner' },
            { label: this.$t('OpsWorkspace.RunAsSystem'), value: 'system', disabled: !perms.manage }
          ]
        },
        owner: {
          hidden: () => this.instantTask,
          helpText: perms.manage
            ? this.$t('OpsWorkspace.JobOwnerHelp')
            : this.$t('OpsWorkspace.JobOwnerReadonlyHelp'),
          el: {
            multiple: false,
            disabled: !perms.manage,
            placeholder: this.$t('OpsWorkspace.JobOwnerPlaceholder'),
            ajax: {
              url: '/api/v1/users/users/suggestions/',
              transformOption: (item) => ({
                label: `${item.name}(${item.username})`,
                value: item.id
              })
            }
          }
        }
      },
      createSuccessNextRoute: { name: 'JobManagement' },
      updateSuccessNextRoute: { name: 'JobManagement' },
      afterGetFormValue: (value) => {
        const playbook = value.playbook?.id || value.playbook
        if (playbook) this.fieldsMeta.playbook_entry.el.playbook = playbook
        return { ...value, ...unpackRunOptions(value.run_options) }
      },
      cleanFormValue: (data) => {
        Object.assign(data, { periodic_variable: this.periodicVariableValue })
        const runOptions = packRunOptions(data, data.type)
        if (supportsRunOptions(data.type)) data.run_options = runOptions
        if (!perms.isTeam) {
          // Personal jobs always run as their owner, the workspace user.
          delete data.run_as
          delete data.owner
        }
        return data
      },
      moreButtons: [
        {
          title: this.$t('ExecuteAfterSaving'),
          callback: (value, form, btn) => {
            form.value.run_after_save = true
            if (form.value?.variable) {
              form.value['parameters'] = form.value.variable.reduce((acc, item) => {
                acc[item.var_name] = item.default_value || ''
                return acc
              }, {})
            }
            this.submitForm(form, btn)
          }
        }
      ]
    }
  },
  mounted() {
    const type = this.$route.query['_type']
    switch (type) {
      case 'adhoc':
        this.initial.type = 'adhoc'
        if (this.$route.query.id) {
          this.$axios.get(`/api/v1/ops/adhocs/${this.$route.query.id}`).then((data) => {
            this.initial.module = data.module
            this.initial.args = data.args
            this.initial.instant = true
            this.initial.runAfterSave = true
            this.instantTask = true
            this.createSuccessNextRoute = { name: 'Adhoc' }
          })
        }
        break
      case 'playbook':
        this.initial.type = 'playbook'
        if (this.$route.query.id) {
          this.initial.playbook = this.$route.query.id
          this.fieldsMeta.playbook_entry.el.playbook = this.$route.query.id
        }
        break
    }
    this.ready = true
  },
  methods: {
    openExecutionLog({ task_id }) {
      if (task_id) openTaskPage(task_id)
    },
    submitForm(form, btn) {
      form.validate((valid) => {
        if (valid) {
          btn.loading = true
        }
      })
      this.$refs.form.$refs.createUpdateForm.$refs.form.$refs.dataForm.submitForm('form', false)
    }
  }
}
</script>

<style scoped></style>
