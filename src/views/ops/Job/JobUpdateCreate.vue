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
import * as Targets from '@/utils/jms/targets'
import TargetRanges from '@/views/ops/Inventory/components/TargetRanges.vue'
import EnvironmentBindings from '@/views/ops/Inventory/components/EnvironmentBindings.vue'
import { responseErrorText } from '@/views/ops/Binding/messages'
import TargetsEditor from '@/views/ops/Inventory/components/TargetsEditor.vue'
import TemplateTargetsPreview from '@/views/ops/Inventory/components/TemplateTargetsPreview.vue'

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
      // The inventory picked and the inline targets edited, for the target group options.
      inventoryId: '',
      inventoryVersion: null,
      inventoryLoad: 0,
      jobVariableSets: [],
      inlineTargets: Targets.emptyDefinition(),
      url: '/api/v1/ops/job-templates/',
      fields: [
        [this.$t('Basic'), ['name', 'type', 'instant']],
        [
          this.$t('OpsInventory.ExecutionContent'),
          [
            'script_source',
            'script',
            'script_revision',
            'module',
            'argsLoadFromTemplate',
            'args',
            'playbook',
            'playbook_entry',
            'project_revision'
          ]
        ],
        [
          this.$t('OpsInventory.Targets'),
          [
            'target_mode',
            'inventory',
            'inventory_revision',
            'inventory_credentials',
            'targets',
            'assets',
            'nodes',
            'target_group'
          ]
        ],
        [
          this.$t('OpsInventory.ExecutionAccount'),
          ['account_mode', 'account_overrides', 'runas', 'runas_policy', 'target_preview']
        ],
        [
          this.$t('Plan'),
          [
            'run_after_save',
            'is_periodic',
            'interval',
            'crontab',
            ...(perms.isTeam ? ['run_as', 'owner'] : [])
          ]
        ],
        [
          this.$t('Advanced'),
          [
            'inherited_parameters',
            'variable',
            'variable_sets',
            'credentials',
            'chdir',
            'timeout',
            'parameters',
            ...RUN_OPTION_FIELD_NAMES
          ],
          { collapsed: true }
        ],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        type: 'adhoc',
        module: 'shell',
        args: '',
        runas_policy: 'skip',
        account_mode: 'inherit',
        account_overrides: [],
        runAfterSave: false,
        instant: false,
        is_periodic: false,
        crontab: '0 0 * * *',
        playbook_entry: '',
        script_source: 'inline',
        script_revision: null,
        project_revision: null,
        variable_sets: [],
        credentials: [],
        target_mode: Targets.TARGET_MODES.inline,
        inventory: null,
        inventory_revision: null,
        inventory_credentials: [],
        targets: Targets.emptyDefinition(),
        target_group: '',
        ...unpackRunOptions({})
      },
      fieldsMeta: {
        ...runOptionFieldsMeta(this.$t, (form) => form.type),
        account_mode: {
          type: 'radio-group',
          label: this.$t('OpsInventory.AccountMode'),
          hidden: () => this.instantTask,
          options: [
            { label: this.$t('OpsInventory.Inherit'), value: 'inherit' },
            { label: this.$t('OpsInventory.Uniform'), value: 'uniform' },
            { label: this.$t('OpsInventory.Custom'), value: 'custom' }
          ]
        },
        account_overrides: {
          component: TargetRanges,
          label: this.$t('OpsInventory.Custom'),
          el: { refs: {}, overrides: true },
          hidden: (form) => this.instantTask || form.account_mode !== 'custom',
          rules: [
            {
              validator: (rule, value, callback) => {
                callback(
                  !value?.length || Targets.invalidRanges(value, true)
                    ? new Error(this.$t('OpsInventory.RuleRequired'))
                    : undefined
                )
              },
              trigger: 'change'
            }
          ]
        },
        runas: { label: this.$t('OpsInventory.DefaultAccount') },
        runas_policy: {
          label: this.$t('OpsInventory.Fallback'),
          helpText: this.$t('OpsInventory.FallbackHelp')
        },
        target_mode: {
          type: 'radio-group',
          label: this.$t('OpsInventory.TargetSource'),
          helpText: this.$t('OpsInventory.TargetSourceHelp'),
          options: [
            { label: this.$t('OpsInventory.InlineTargets'), value: Targets.TARGET_MODES.inline },
            { label: this.$t('OpsInventory.UseInventory'), value: Targets.TARGET_MODES.inventory }
          ],
          hidden: () => this.instantTask,
          on: {
            change: ([value], updateForm) => {
              // Groups differ between the inventory and the inline targets.
              updateForm({ target_group: '' })
              if (value === Targets.TARGET_MODES.inline) {
                this.inventoryLoad++
                this.fieldsMeta.inventory_credentials.el.groups = []
                this.setProvidedBy(this.jobVariableSets)
                this.setGroupOptions(Targets.groupNames(this.inlineTargets))
              } else {
                this.setInventory(this.inventoryId, this.inventoryVersion)
              }
            }
          }
        },
        inventory: {
          label: this.$t('OpsInventory.Title'),
          rules: [Required],
          hidden: (form) => this.instantTask || form.target_mode !== Targets.TARGET_MODES.inventory,
          el: {
            multiple: false,
            value: [],
            ajax: {
              url: Targets.INVENTORIES_URL,
              transformOption: (item) => ({ label: item.name, value: item.id })
            }
          },
          on: {
            change: ([event], updateForm) => {
              const id = Targets.idOf(event)
              if (id !== this.inventoryId) {
                updateForm({
                  target_group: '',
                  inventory_credentials: [],
                  inventory_revision: null
                })
                this.setInventory(id)
              }
            }
          }
        },
        inventory_revision: {
          component: RevisionPinSelect,
          label: this.$t('OpsInventory.InventoryRevision'),
          helpText: this.$t('OpsInventory.InventoryPinHelp'),
          hidden: (form) => this.instantTask || form.target_mode !== Targets.TARGET_MODES.inventory,
          el: { kind: 'inventory', resource: '' },
          on: {
            input: ([version], updateForm) => {
              if (version === this.inventoryVersion) return
              updateForm({ target_group: '' })
              this.setInventory(this.inventoryId, version)
            }
          }
        },
        inventory_credentials: {
          label: this.$t('OpsInventory.Environment'),
          component: EnvironmentBindings,
          hidden: (form) =>
            this.instantTask ||
            form.target_mode !== Targets.TARGET_MODES.inventory ||
            !Targets.idOf(form.inventory),
          el: { groups: [], credentials: [], loading: false, error: '' }
        },
        targets: {
          component: TargetsEditor,
          label: this.$t('OpsInventory.Targets'),
          // Errors of groups and vars are shown beside them.
          passServerErrors: true,
          hidden: (form) => this.instantTask || form.target_mode !== Targets.TARGET_MODES.inline,
          el: { refs: {} },
          rules: [
            {
              validator: (rule, value, callback) => {
                const errors = Targets.definitionErrors(value)
                callback(
                  Object.keys(errors).length
                    ? new Error(
                        errors.ranges
                          ? this.$t('OpsInventory.InvalidRange')
                          : this.$t('OpsInventory.FixTargets')
                      )
                    : undefined
                )
              },
              trigger: 'change'
            }
          ],
          on: {
            change: ([value]) => {
              this.inlineTargets = value
              this.setGroupOptions(Targets.groupNames(value))
            }
          }
        },
        target_group: {
          type: 'select',
          label: this.$t('OpsInventory.TargetGroup'),
          helpText: this.$t('OpsInventory.TargetGroupHelp'),
          options: [],
          el: { clearable: true, placeholder: this.$t('OpsInventory.AllHosts') },
          hidden: (form) =>
            this.instantTask ||
            form.type !== 'adhoc' ||
            (!form.target_group && !this.fieldsMeta.target_group.options.length)
        },
        target_preview: {
          component: TemplateTargetsPreview,
          label: '',
          hidden: () => this.instantTask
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
        // Quick commands run on plain assets and nodes; templates use `targets`.
        assets: perms.isTeam
          ? {
              type: 'resourceSelect',
              component: ResourceSelect,
              label: this.$t('Asset'),
              helpText: this.$t('OpsWorkspace.PoolAssetsHelp'),
              hidden: () => !this.instantTask,
              el: { value: [], ...poolAssetSelectProps(this.$t) }
            }
          : {
              type: 'assetSelect',
              component: AssetSelect,
              label: this.$t('Asset'),
              hidden: () => !this.instantTask,
              el: {
                userAssets: true,
                baseUrl: '/api/v1/perms/users/self/assets/',
                value: []
              }
            },
        nodes: {
          hidden: () => perms.isTeam || !this.instantTask,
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
          label: this.$t('Script'),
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
        // Targets: the inventory (and pinned revision) or the inline targets.
        const targetMode = Targets.templateTargetMode(value)
        const targets = Targets.templateTargets(value)
        this.fieldsMeta.targets.el.refs = value.target_refs || {}
        this.fieldsMeta.account_overrides.el.refs = value.target_refs || {}
        this.inlineTargets = targets
        if (targetMode === Targets.TARGET_MODES.inventory) {
          this.setInventory(Targets.idOf(value.inventory), value.inventory_revision)
        } else {
          this.setGroupOptions(Targets.groupNames(targets))
        }
        return {
          ...value,
          script_source: script ? 'script' : 'inline',
          inventory_credentials: value.inventory_credentials || [],
          account_mode: value.account_mode?.value || value.account_mode || 'inherit',
          account_overrides: value.account_overrides || [],
          target_mode: targetMode,
          targets,
          inventory: Targets.idOf(value.inventory) || null,
          target_group: value.target_group || '',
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
        if (this.instantTask) {
          // Quick commands run on assets and nodes only.
          delete data.targets
          delete data.inventory
          delete data.inventory_revision
          delete data.inventory_credentials
          delete data.target_group
          delete data.account_mode
          delete data.account_overrides
        } else {
          data.account_overrides =
            data.account_mode === 'custom' ? Targets.normalizeRanges(data.account_overrides) : []
          Object.assign(
            data,
            Targets.templateTargetsPayload({
              mode: data.target_mode,
              inventory: data.inventory,
              inventoryRevision: data.inventory_revision,
              targets: data.targets
            })
          )
          data.inventory_credentials = data.inventory ? bindingIds(data.inventory_credentials) : []
          // `targets` carries the assets and nodes too.
          delete data.assets
          delete data.nodes
          data.target_group = data.type === 'adhoc' ? data.target_group || '' : ''
        }
        delete data.target_mode
        delete data.target_preview
        delete data.target_refs
        delete data.environment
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
    // The inventory the targets come from: its revisions and groups.
    async setInventory(id, version = null) {
      const request = ++this.inventoryLoad
      this.inventoryId = id || ''
      this.inventoryVersion = version
      this.fieldsMeta.inventory_revision.el.resource = id || ''
      const field = this.fieldsMeta.inventory_credentials.el
      Object.assign(field, { groups: [], credentials: [], loading: !!id, error: '' })
      this.setGroupOptions([])
      this.setProvidedBy(this.jobVariableSets)
      if (!id) return
      try {
        const data = await this.$axios.get(`${Targets.INVENTORIES_URL}${id}/bindings/`, {
          params: { revision: version || 'latest' },
          disableFlashErrorMsg: true
        })
        if (request !== this.inventoryLoad) return
        this.setGroupOptions(data.groups || [])
        field.groups = data.variable_sets || []
        field.credentials = data.credentials || []
        this.setProvidedBy(this.jobVariableSets)
      } catch (error) {
        if (request === this.inventoryLoad) {
          field.error =
            responseErrorText(error.response?.data) || this.$t('OpsCredential.CannotList')
        }
      } finally {
        if (request === this.inventoryLoad) field.loading = false
      }
    },
    setGroupOptions(names) {
      this.fieldsMeta.target_group.options = (names || []).map((name) => ({
        label: `@${name}`,
        value: name
      }))
    },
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
      this.jobVariableSets = items
      const providedBy = providedByVariableSets([
        ...this.fieldsMeta.inventory_credentials.el.groups,
        ...items
      ])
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
