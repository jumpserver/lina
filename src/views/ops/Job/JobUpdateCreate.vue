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
import InventorySelect from './components/InventorySelect.vue'
import PlaybookEntrySelect from '@/views/ops/Job/components/PlaybookEntrySelect.vue'
import Variable from '@/views/ops/Template/components/Variable'
import { poolAssetSelectProps } from '@/views/ops/Workspace/poolAssets'
import { RUN_OPTION_FIELD_NAMES, runOptionFieldsMeta } from '@/views/ops/Job/runOptionFields'
import { packRunOptions, supportsRunOptions, unpackRunOptions } from '@/utils/jms/runOptions'
import { copyTemplateVariable } from '@/utils/jms/jobParameters'
import InheritedParameters from '@/views/ops/Revision/InheritedParameters.vue'
import RevisionPinSelect from '@/views/ops/Revision/RevisionPinSelect.vue'
import { jobSourceOf, jobSourceOptions, jobSourcePayload } from '@/utils/jms/jobSource'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import {
  variableReferences,
  writeVariableReferences,
  bindingIds,
  providedByVariableSets
} from '@/utils/jms/credentials'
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
    // Legacy create URLs pass the script or project as ?id=. The generic form
    // otherwise treats it as an existing job's ID and tries to update that job.
    const createFromResource = this.$route.name === 'JobCreate' && this.$route.query.id
    const inputs = { collapsed: true }
    const bindings = { collapsed: true }
    const versions = { collapsed: true }
    const advanced = { collapsed: true }
    const other = { collapsed: true }
    return {
      hasSaveContinue: false,
      ...(createFromResource && { submitMethod: 'post', getUrl: () => this.url }),
      ready: false,
      showHelpDialog: false,
      inputs,
      moduleChoices: [],
      resourceKind: 'project',
      sourcePins: { script: null, project: null },
      instantTask: false,
      // Only jobs saved with the previous target model need its controls.
      legacyInline: null,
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
            'execution_source',
            'module',
            'resource',
            'script',
            'args',
            'project',
            'playbook_entry',
            'project_module',
            'detected_module'
          ]
        ],
        [
          this.$t('OpsInventory.Targets'),
          [
            'target_mode',
            'inventory',
            'targets',
            'assets',
            'nodes',
            'target_group',
            'account_mode',
            'account_overrides',
            'runas',
            'runas_policy',
            'target_preview'
          ]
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
        [this.$t('OpsJobParameters.Configuration'), ['input_bindings', 'variable'], inputs],
        [
          this.$t('OpsJobParameters.Environment'),
          ['references', 'inventory_credentials'],
          bindings
        ],
        [
          this.$t('OpsRevision.Versions'),
          ['script_revision', 'project_revision', 'inventory_revision'],
          versions
        ],
        [
          this.$t('Advanced'),
          ['argsLoadFromTemplate', 'chdir', 'timeout', 'parameters', ...RUN_OPTION_FIELD_NAMES],
          advanced
        ],
        [this.$t('Other'), ['comment'], other]
      ],
      initial: {
        type: 'adhoc',
        module: 'shell',
        args: '',
        runas_policy: 'skip',
        account_mode: 'inventory',
        account_overrides: [],
        run_after_save: false,
        instant: false,
        is_periodic: false,
        crontab: '0 0 * * *',
        playbook_entry: '',
        project_module: 'auto',
        detected_module: '',
        resource: '',
        execution_source: 'inline',
        script_revision: null,
        project_revision: null,
        input_bindings: {},
        references: [],
        target_mode: Targets.TARGET_MODES.inventory,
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
          on: {
            change: ([mode]) => {
              if (this.legacyInline) this.legacyInline.account_mode = mode
            }
          },
          hidden: (form) => this.instantTask || form.account_mode === 'inventory',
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
        runas: {
          label: this.$t('OpsInventory.DefaultAccount'),
          hidden: (form) => !this.instantTask && form.account_mode === 'inventory'
        },
        runas_policy: {
          label: this.$t('OpsInventory.Fallback'),
          hidden: (form) => !this.instantTask && form.account_mode === 'inventory',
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
          hidden: () => this.instantTask || !this.legacyInline,
          on: {
            change: ([value], updateForm) => {
              if (value === Targets.TARGET_MODES.inline) {
                updateForm({ ...this.legacyInline })
                this.inventoryLoad++
                this.fieldsMeta.inventory_credentials.el.groups = []
                this.setProvidedBy(this.jobVariableSets)
                this.setGroupOptions(Targets.groupNames(this.inlineTargets))
              } else {
                updateForm({ target_group: '', account_mode: 'inventory' })
                this.setInventory(this.inventoryId, this.inventoryVersion)
              }
            }
          }
        },
        inventory: {
          component: InventorySelect,
          label: this.$t('OpsInventory.Title'),
          rules: [Required],
          helpTextAsTip: false,
          hidden: (form) => this.instantTask || form.target_mode !== Targets.TARGET_MODES.inventory,
          on: {
            change: ([event], updateForm) => {
              const id = Targets.idOf(event)
              if (id !== this.inventoryId) {
                this.fieldsMeta.inventory.helpText = this.$t('OpsInventory.JobInventoryHelp')
                updateForm({
                  target_group: '',
                  account_mode: 'inventory',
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
          hidden: (form) =>
            this.instantTask ||
            form.target_mode !== Targets.TARGET_MODES.inventory ||
            !form.inventory,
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
          label: this.$t('OpsInventory.EnvironmentCredentials'),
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
          on: {
            change: ([group]) => {
              if (this.legacyInline) this.legacyInline.target_group = group || ''
            }
          },
          options: [],
          el: { clearable: true, placeholder: this.$t('OpsInventory.AllHosts') },
          hidden: (form) =>
            this.instantTask ||
            form.account_mode === 'inventory' ||
            form.type !== 'adhoc' ||
            (!form.target_group && !this.fieldsMeta.target_group.options.length)
        },
        target_preview: {
          component: TemplateTargetsPreview,
          label: '',
          hidden: (form) =>
            this.instantTask ||
            (form.target_mode === Targets.TARGET_MODES.inventory && !form.inventory)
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
        execution_source: {
          type: 'radio-group',
          label: this.$t('OpsLibrary.JobType'),
          hidden: () => this.instantTask,
          options: jobSourceOptions(this.$t).map((option) => ({
            ...option,
            disabled:
              option.value === 'project' &&
              !this.$hasPerm('ops.view_script') &&
              !this.$hasPerm('ops.view_project')
          })),
          on: {
            change: ([source], updateForm) => {
              updateForm({
                type:
                  source === 'project' && this.resourceKind === 'project' ? 'playbook' : 'adhoc',
                input_bindings: {}
              })
              if (source === 'inline') {
                this.setSource('', '')
                return
              }
              this.setSource(
                this.resourceKind,
                this.fieldsMeta[this.resourceKind + '_revision'].el.resource,
                this.sourcePins[this.resourceKind]
              )
            }
          }
        },
        module: {
          type: 'select',
          label: this.$t('OpsJobConsole.ExecutionMethod'),
          hidden: (form) => form.execution_source !== 'inline',
          el: { filterable: true, clearable: false },
          on: {
            change: ([module]) => {
              this.fieldsMeta.args.el.options.mode = module
            }
          }
        },
        script: { hidden: () => true },
        project: { hidden: () => true },
        script_revision: {
          component: RevisionPinSelect,
          label: this.$t('OpsRevision.Fields.project_revision'),
          helpText: this.$t('OpsRevision.PinHelp'),
          hidden: (form) => form.execution_source !== 'project' || !Targets.idOf(form.script),
          el: { kind: 'script', resource: '' },
          on: {
            input: ([value]) => {
              this.sourcePins.script = value
              this.fieldsMeta.input_bindings.el.version = value
            }
          }
        },
        project_revision: {
          component: RevisionPinSelect,
          label: this.$t('OpsRevision.Fields.project_revision'),
          helpText: this.$t('OpsRevision.PinHelp'),
          hidden: (form) => form.execution_source !== 'project' || !Targets.idOf(form.project),
          el: { kind: 'project', resource: '' },
          on: {
            input: ([value]) => {
              this.sourcePins.project = value
              this.fieldsMeta.playbook_entry.el.revision = value
              this.fieldsMeta.input_bindings.el.version = value
            }
          }
        },
        input_bindings: {
          component: InheritedParameters,
          label: this.$t('OpsJobParameters.Parameters'),
          helpTip: this.$t('OpsRevision.InheritedParametersHelp'),
          hidden: (formValue) =>
            this.instantTask ||
            (!formValue.variable?.length &&
              (formValue.execution_source !== 'project' ||
                (!formValue.project && !formValue.script))),
          el: { kind: '', resource: '', version: null, overrides: [], providedBy: {} }
        },
        references: {
          component: BindingSelect,
          label: this.$t('OpsVariableSet.Reference'),
          hidden: () => this.instantTask,
          helpText: this.$t('OpsCredential.VariableSetsHelp'),
          on: {
            resolved: ([items]) => {
              this.setProvidedBy(items.filter((item) => item.key.startsWith('v:')))
              this.fieldsMeta.input_bindings.el.credentials = items.filter((item) =>
                item.key.startsWith('c:')
              )
            }
          }
        },
        resource: {
          component: Select2,
          label: this.$t('OpsRevision.Fields.project'),
          rules: [Required],
          hidden: (formValue) => {
            return formValue.execution_source !== 'project'
          },
          el: {
            multiple: false,
            value: [],
            placeholder: this.$t('OpsPlaybookEntry.ChoosePlaybook'),
            ajax: {
              url: '/api/v1/ops/projects/catalog/',
              useIdFilter: true,
              transformOption: (item) => {
                const kind =
                  (item.kind?.value ?? item.kind) === 'script'
                    ? this.$t('Script')
                    : this.$t('Playbook')
                return {
                  label: `${item.name} · ${kind}`,
                  value: item.model === 'script' ? 'script:' + item.id : item.id
                }
              }
            }
          },
          on: {
            change: ([event], updateForm) => {
              const key = Targets.idOf(event)
              const legacy = key.startsWith('script:')
              const kind = legacy ? 'script' : 'project'
              const id = legacy ? key.slice(7) : key
              if (
                this.resourceKind === kind &&
                this.fieldsMeta[kind + '_revision'].el.resource === id
              ) {
                return
              }
              updateForm({
                type: legacy ? 'adhoc' : 'playbook',
                script: legacy ? id : null,
                project: legacy ? null : id,
                script_revision: null,
                project_revision: null,
                playbook_entry: '',
                project_module: 'auto',
                detected_module: '',
                input_bindings: {}
              })
              this.setSource(kind, id)
            }
          }
        },
        playbook_entry: {
          component: PlaybookEntrySelect,
          label: this.$t('OpsPlaybookEntry.Label'),
          helpTip: this.$t('OpsPlaybookEntry.Help'),
          hidden: (form) => form.execution_source !== 'project' || !Targets.idOf(form.project),
          el: { playbook: '', revision: null },
          on: {
            resolved: ([entry], updateForm) => {
              updateForm({
                type: entry.kind === 'script' ? 'adhoc' : 'playbook',
                detected_module: entry.module || ''
              })
              this.setProjectModules(entry.module)
            }
          }
        },
        detected_module: { hidden: () => true },
        project_module: {
          type: 'select',
          label: this.$t('OpsJobConsole.ExecutionMethod'),
          el: { clearable: false },
          options: [],
          hidden: (form) =>
            form.execution_source !== 'project' || form.type !== 'adhoc' || !form.project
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
            return formValue.execution_source !== 'inline'
          },
          component: LoadTemplateLink,
          on: {
            change: ([event], updateForm) => {
              const module = event.module.value || event.module
              this.fieldsMeta.args.el.options.mode = module
              this.setOverrides((event.variable || []).map(copyTemplateVariable))
              updateForm({
                args: event.args,
                module,
                variable: (event.variable || []).map(copyTemplateVariable)
              })
            }
          }
        },
        args: {
          rules: [Required],
          hidden: (formValue) => {
            return formValue.execution_source !== 'inline'
          },
          component: CodeEditor,
          el: {
            options: {
              mode: 'shell',
              autofocus: false,
              height: 'clamp(150px, 22vh, 260px)'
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
          label: this.$t('OpsJobParameters.Parameters'),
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
          hidden: (form) => this.instantTask || !form.is_periodic,
          helpText: this.$t('OpsWorkspace.RunAsHelp'),
          // Only workspace owners may make scheduled runs run as System.
          options: [
            { label: this.$t('OpsWorkspace.RunAsOwner'), value: 'owner' },
            { label: this.$t('OpsWorkspace.RunAsSystem'), value: 'system', disabled: !perms.manage }
          ]
        },
        owner: {
          hidden: (form) => this.instantTask || !form.is_periodic,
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
      afterGetRemoteMeta: (meta) => {
        this.moduleChoices = (meta.module?.choices || []).filter((item) =>
          ['shell', 'python', 'win_shell'].includes(item.value)
        )
        this.setProjectModules('')
      },
      afterGetFormValue: (value) => {
        const source =
          !value.id && ['script', 'project'].includes(value.execution_source)
            ? 'project'
            : jobSourceOf(value)
        const selectedModule = typeof value.module === 'object' ? value.module?.value : value.module
        const module = selectedModule || 'shell'
        this.fieldsMeta.args.el.options.mode = module
        inputs.collapsed = source === 'inline' && !value.variable?.length
        bindings.collapsed = ![
          value.variable_sets,
          value.credentials,
          value.inventory_credentials
        ].some((items) => items?.length)
        versions.collapsed = !(
          value.script_revision ||
          value.project_revision ||
          value.inventory_revision
        )
        other.collapsed = !value.comment
        advanced.collapsed = !(
          value.chdir ||
          value.timeout > 0 ||
          Object.keys(value.run_options || {}).length
        )
        const project = Targets.idOf(value.project || value.playbook)
        const script = Targets.idOf(value.script)
        if (script) this.setSource('script', script, value.script_revision)
        else if (source === 'project') this.setSource('project', project, value.project_revision)
        this.setOverrides(value.variable)
        // Targets: the inventory (and pinned revision) or the inline targets.
        const targets = Targets.templateTargets(value)
        const mode = value.account_mode?.value || value.account_mode
        const legacy = Boolean(
          value.id &&
          mode !== 'inventory' &&
          (Targets.idOf(value.inventory) || !Targets.isEmptyDefinition(targets))
        )
        const targetMode = legacy
          ? Targets.templateTargetMode(value)
          : Targets.TARGET_MODES.inventory
        this.legacyInline =
          targetMode === Targets.TARGET_MODES.inline
            ? { account_mode: mode || 'inherit', target_group: value.target_group || '' }
            : null
        this.fieldsMeta.inventory.helpText =
          legacy && !this.legacyInline ? '' : this.$t('OpsInventory.JobInventoryHelp')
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
          references: variableReferences(value),
          execution_source: source,
          type: (value.type?.value ?? value.type) === 'playbook' ? 'playbook' : 'adhoc',
          project_module:
            source === 'project' && (value.type?.value ?? value.type) === 'adhoc'
              ? selectedModule || 'auto'
              : 'auto',
          module,
          resource: script ? 'script:' + script : project,
          project: project || null,
          script: script || null,
          inventory_credentials: value.inventory_credentials || [],
          account_mode: legacy ? mode || 'inherit' : 'inventory',
          account_overrides: value.account_overrides || [],
          target_mode: targetMode,
          targets,
          inventory: Targets.idOf(value.inventory) || null,
          target_group: value.target_group || '',
          ...unpackRunOptions(value.run_options)
        }
      },
      cleanFormValue: (form) => {
        const data = jobSourcePayload(form)
        data.periodic_variable = this.periodicVariableValue
        writeVariableReferences(data)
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
          if (data.account_mode === 'inventory') {
            delete data.runas
            delete data.runas_policy
            delete data.account_overrides
            delete data.target_group
          } else {
            data.target_group = data.type === 'adhoc' ? data.target_group || '' : ''
          }
        }
        delete data.target_mode
        delete data.target_preview
        delete data.target_refs
        delete data.environment
        delete data.binding_variables
        data.input_bindings =
          this.instantTask || (!data.project && !data.script && !data.variable?.length)
            ? {}
            : data.input_bindings || {}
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
          callback: () => {
            const dataForm = this.$refs.form.$refs.createUpdateForm.$refs.form.$refs.dataForm
            return dataForm.submitForm('form', false, {
              run_after_save: true,
              parameters: undefined
            })
          }
        }
      ]
    }
  },
  async mounted() {
    const query =
      this.$context.get('jobCreate', { scope: 'overlay' }) ||
      (this.$route.name === 'JobCreate' ? this.$route.query : {})
    if (query.scheduled === '1') this.initial.is_periodic = true
    const type = query._type || query.type
    switch (type) {
      case 'script':
        this.initial.execution_source = 'project'
        if (query.id) {
          this.initial.resource = 'script:' + query.id
          this.initial.script = query.id
          this.setSource('script', query.id)
        }
        break
      case 'adhoc':
        this.initial.type = 'adhoc'
        if (query.id) {
          const data = await this.$axios.get(`/api/v1/ops/scripts/${query.id}/`).catch(() => null)
          if (!data) break
          this.initial.module = data.module?.value || data.module
          this.initial.args = data.args
          this.initial.instant = true
          this.instantTask = true
          // Quick commands have no revisions: they just run after saving.
          this.moreButtons[0].title = this.$t('ExecuteAfterSaving')
          this.createSuccessNextRoute = { name: 'QuickAdhoc' }
        }
        break
      case 'project':
      case 'playbook':
        this.initial.type = 'playbook'
        this.initial.execution_source = 'project'
        if (query.id) {
          this.initial.resource = query.id
          this.initial.project = query.id
          this.setSource('project', query.id)
        }
        break
    }
    this.ready = true
  },
  methods: {
    setProjectModules(detected) {
      const label = this.moduleChoices.find((item) => item.value === detected)?.label
      const auto = this.$t('AutoDetect')
      this.fieldsMeta.project_module.options.splice(
        0,
        Infinity,
        { value: 'auto', label: label ? `${auto} (${label})` : auto },
        ...this.moduleChoices
      )
    },
    // The inventory the targets come from: its revisions and groups.
    async setInventory(id, version = null) {
      const request = ++this.inventoryLoad
      this.inventoryId = id || ''
      this.inventoryVersion = version
      this.fieldsMeta.inventory_revision.el.resource = id || ''
      const field = this.fieldsMeta.inventory_credentials.el
      Object.assign(this.fieldsMeta.input_bindings.el, {
        inventoryCredentials: [],
        inventoryNames: []
      })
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
        this.fieldsMeta.input_bindings.el.inventoryCredentials = field.credentials
        this.fieldsMeta.input_bindings.el.inventoryNames = data.variable_names || []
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
      if (kind) {
        this.resourceKind = kind
        if (id) {
          this.inputs.collapsed = false
        }
        this.fieldsMeta[kind + '_revision'].el.resource = id || ''
        this.sourcePins[kind] = pinned
      }
      if (kind === 'project') {
        Object.assign(this.fieldsMeta.playbook_entry.el, { playbook: id || '', revision: pinned })
      }
      this.fieldsMeta.input_bindings.label = this.$t(
        id ? 'OpsRevision.InheritedParameters' : 'OpsJobParameters.Parameters'
      )
      Object.assign(this.fieldsMeta.input_bindings.el, {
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
      this.fieldsMeta.input_bindings.el.providedBy = providedBy
    },
    setOverrides(variables) {
      this.fieldsMeta.input_bindings.el.overrides = variables || []
    },
    openExecutionLog({ task_id }) {
      if (task_id) openTaskPage(task_id)
    }
  }
}
</script>

<style scoped></style>
