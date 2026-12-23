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
import { copyTemplateVariable } from '@/utils/jms/jobParameters'
import InheritedParameters from '@/views/ops/Revision/InheritedParameters.vue'
import RevisionPinSelect from '@/views/ops/Revision/RevisionPinSelect.vue'
import { usesScript } from '@/utils/jms/resourceRevisions'
import { bindingIds, providedByVariableSets } from '@/utils/jms/credentials'
import BindingSelect from '@/views/ops/Binding/BindingSelect.vue'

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
      scriptId: '',
      instantTask: false,
      url: '/api/v1/ops/job-templates/',
      fields: [
        [this.$t('Basic'), ['name', 'type', 'instant']],
        [this.$t('Asset'), ['assets', 'nodes', 'runas', 'runas_policy']],
        [
          this.$t('Task'),
          [
            'script_source',
            'script',
            'script_revision',
            'module',
            'argsLoadFromTemplate',
            'args',
            'playbook',
            'playbook_entry',
            'project_revision',
            'inherited_parameters',
            'variable',
            'chdir',
            'timeout',
            'parameters'
          ]
        ],
        // Variable sets and credentials of the workspace the runs use.
        [this.$t('OpsCredential.Bindings'), ['variable_sets', 'credentials']],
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
        script_source: 'inline',
        script_revision: null,
        project_revision: null,
        variable_sets: [],
        credentials: [],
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
        // Commands either run their own module and args, or a script of the workspace.
        script_source: {
          type: 'radio-group',
          label: this.$t('OpsRevision.ScriptSource'),
          helpText: this.$t('OpsRevision.ScriptSourceHelp'),
          options: [
            { label: this.$t('OpsRevision.ScriptInline'), value: 'inline' },
            { label: this.$t('OpsRevision.ScriptReference'), value: 'script' }
          ],
          hidden: (formValue) => formValue.type !== 'adhoc' || this.instantTask,
          on: {
            change: ([value]) => {
              this.setSource('script', value === 'script' ? this.scriptId : '')
            }
          }
        },
        script: {
          label: this.$t('OpsRevision.Fields.script'),
          rules: [Required],
          hidden: (formValue) => !usesScript(formValue),
          el: {
            multiple: false,
            value: [],
            ajax: {
              url: '/api/v1/ops/scripts/',
              transformOption: (item) => ({ label: item.name, value: item.id })
            }
          },
          on: {
            change: ([event]) => {
              this.scriptId = event?.pk || event?.id || (typeof event === 'string' ? event : '')
              this.setSource('script', this.scriptId)
            }
          }
        },
        script_revision: {
          component: RevisionPinSelect,
          label: this.$t('OpsRevision.Fields.script_revision'),
          helpText: this.$t('OpsRevision.PinHelp'),
          hidden: (formValue) => !usesScript(formValue),
          el: { kind: 'script', resource: '' },
          on: {
            change: ([value]) => {
              this.fieldsMeta.inherited_parameters.el.version = value
            }
          }
        },
        project_revision: {
          component: RevisionPinSelect,
          label: this.$t('OpsRevision.Fields.project_revision'),
          helpText: this.$t('OpsRevision.PinHelp'),
          hidden: (formValue) => formValue.type !== 'playbook',
          el: { kind: 'project', resource: '' },
          on: {
            change: ([value]) => {
              this.fieldsMeta.inherited_parameters.el.version = value
            }
          }
        },
        inherited_parameters: {
          component: InheritedParameters,
          label: this.$t('OpsRevision.InheritedParameters'),
          helpText: this.$t('OpsRevision.InheritedParametersHelp'),
          hidden: (formValue) =>
            formValue.type === 'playbook' ? !formValue.playbook : !usesScript(formValue),
          el: { kind: '', resource: '', version: null, overrides: [], providedBy: {} }
        },
        variable_sets: {
          component: BindingSelect,
          label: this.$t('OpsVariableSet.Title'),
          helpText: this.$t('OpsCredential.VariableSetsHelp'),
          hidden: () => this.instantTask,
          el: { url: '/api/v1/ops/variable-sets/', ordered: true },
          on: {
            // Parameters show which variable set provides them, as bound right now.
            resolved: ([items]) => this.setProvidedBy(items)
          }
        },
        credentials: {
          component: BindingSelect,
          label: this.$t('OpsCredential.Title'),
          helpText: this.$t('OpsCredential.CredentialsHelp'),
          hidden: () => this.instantTask,
          el: { url: '/api/v1/ops/credentials/' }
        },
        module: {
          label: this.$t('Module'),
          hidden: (formValue) => {
            return formValue.type !== 'adhoc' || usesScript(formValue)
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
              url: '/api/v1/ops/projects/',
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
              // The project's parameters are inherited (shown read only), not copied.
              this.setSource('project', event.pk)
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
            return formValue.type !== 'adhoc' || usesScript(formValue)
          },
          component: LoadTemplateLink,
          on: {
            change: ([event], updateForm) => {
              updateForm({
                args: event.args,
                module: event.module.value,
                variable: (event.variable || []).map(copyTemplateVariable)
              })
            }
          }
        },
        args: {
          rules: [Required],
          hidden: (formValue) => {
            return formValue.type !== 'adhoc' || usesScript(formValue)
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
          component: Variable,
          el: { providedBy: {} },
          on: {
            change: ([variables]) => this.setOverrides(variables)
          }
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
        const script = value.script?.id || value.script || ''
        this.scriptId = script
        const type = value.type?.value ?? value.type
        if (type === 'playbook' && playbook) {
          this.setSource('project', playbook, value.project_revision)
        }
        if (type === 'adhoc' && script) this.setSource('script', script, value.script_revision)
        this.setOverrides(value.variable)
        return {
          ...value,
          script_source: script ? 'script' : 'inline',
          ...unpackRunOptions(value.run_options)
        }
      },
      cleanFormValue: (data) => {
        Object.assign(data, { periodic_variable: this.periodicVariableValue })
        // A referenced script replaces the module and args of commands.
        if (data.type === 'adhoc' && data.script_source === 'script') {
          data.args = ''
        } else {
          data.script = null
          data.script_revision = null
        }
        if (data.type !== 'playbook') data.project_revision = null
        data.variable_sets = bindingIds(data.variable_sets)
        data.credentials = bindingIds(data.credentials)
        delete data.binding_variables
        delete data.script_source
        delete data.inherited_parameters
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
          // Saving changes the draft; running it right away is a draft run (needs edit).
          title: this.$t('OpsRevision.SaveAndRunDraft'),
          callback: (value, form, btn) => {
            form.value.run_after_save = true
            // The server runs it with the saved defaults and checks them like any other run.
            delete form.value.parameters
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
          this.$axios.get(`/api/v1/ops/scripts/${this.$route.query.id}`).then((data) => {
            this.initial.module = data.module
            this.initial.args = data.args
            this.initial.instant = true
            this.initial.runAfterSave = true
            this.instantTask = true
            // Quick commands have no revisions: they just run after saving.
            this.moreButtons[0].title = this.$t('ExecuteAfterSaving')
            this.createSuccessNextRoute = { name: 'Adhoc' }
          })
        }
        break
      case 'playbook':
        this.initial.type = 'playbook'
        if (this.$route.query.id) {
          this.initial.playbook = this.$route.query.id
          this.fieldsMeta.playbook_entry.el.playbook = this.$route.query.id
          this.setSource('project', this.$route.query.id)
        }
        break
    }
    this.ready = true
  },
  methods: {
    // Show the revisions and parameters of the referenced script or project.
    setSource(kind, id, pinned = null) {
      if (kind === 'script') this.fieldsMeta.script_revision.el.resource = id || ''
      if (kind === 'project') this.fieldsMeta.project_revision.el.resource = id || ''
      Object.assign(this.fieldsMeta.inherited_parameters.el, {
        kind: id ? kind : '',
        resource: id || '',
        version: pinned
      })
    },
    setProvidedBy(items) {
      const providedBy = providedByVariableSets(items)
      this.fieldsMeta.variable.el.providedBy = providedBy
      this.fieldsMeta.inherited_parameters.el.providedBy = providedBy
    },
    setOverrides(variables) {
      this.fieldsMeta.inherited_parameters.el.overrides = (variables || []).map(
        (item) => item.var_name
      )
    },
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
