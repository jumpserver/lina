<template>
  <div v-if="ready">
    <GenericCreateUpdatePage
      v-bind="{ ...$data, ...$attrs }"
      ref="form"
      :submit-btn-text="instantTask ? $t('Run') : $t('Save')"
      @submit-success="openExecutionLog"
      @submit-conflict="onSaveConflict"
    >
      <template #form-header>
        <el-skeleton v-if="!metaReady" animated />
        <el-alert
          v-else-if="editConflict"
          ref="conflict"
          class="edit-conflict"
          type="warning"
          :closable="false"
          :title="
            $t(scheduleOnly ? 'OpsJobConsole.ScheduleConflict' : 'OpsJobConsole.DraftConflict')
          "
          show-icon
        />
        <EditPresence
          v-else-if="editing && editJob"
          :key="editJob.id"
          :job-id="editJob.id"
          :workspace-id="editJob.workspaceId"
        />
        <el-alert
          v-if="legacyNotice && !editConflict"
          class="edit-conflict"
          type="warning"
          :closable="false"
          :title="legacyNotice"
          show-icon
        />
      </template>
    </GenericCreateUpdatePage>
  </div>
</template>

<script>
import { h } from 'vue'
import { Clock } from '@element-plus/icons-vue'
import {
  AssetSelect,
  BindingSelect,
  DirectTargets,
  InlineScriptEditor,
  EnvironmentBindings,
  InheritedParameters,
  PlaybookEntrySelect,
  SchedulePreview,
  TargetRanges,
  TargetsEditor,
  TemplateTargetsPreview,
  Variable
} from './asyncComponents'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect/index.vue'
import { Required } from '@/components/Form/DataForm/rules'
import { crontab, interval } from '@/components/const'
import {
  revisionScheduleText,
  scheduleFields,
  schedulePayload,
  scheduleText,
  scheduleTimes
} from './schedule'
import i18n from '@/i18n/i18n'
import GenericCreateUpdatePage from '@/layout/components/GenericCreateUpdatePage'
import { openTaskPage } from '@/utils/jms'
import { rowRequest } from '@/utils/jms/opsWorkspace'
import EditPresence from './EditPresence.vue'
import InventorySelect from './components/InventorySelect.vue'
import { poolAssetSelectProps } from '@/views/ops/Workspace/poolAssets'
import { RUN_OPTION_FIELD_NAMES, runOptionFieldsMeta } from '@/views/ops/Job/runOptionFields'
import { packRunOptions, supportsRunOptions, unpackRunOptions } from '@/utils/jms/runOptions'
import { copyTemplateVariable } from '@/utils/jms/jobParameters'
import RevisionPinSelect from '@/views/ops/Revision/RevisionPinSelect.vue'
import {
  jobCodeLabel,
  jobSourceOf,
  jobSourceOptions,
  jobSourcePayload
} from '@/utils/jms/jobSource'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import {
  variableReferences,
  writeVariableReferences,
  bindingIds,
  providedByVariableSets
} from '@/utils/jms/credentials'
import * as Targets from '@/utils/jms/targets'
import { responseErrorText } from '@/views/ops/Binding/messages'

export default {
  inject: { startSavedJob: { default: null } },
  components: {
    EditPresence,
    GenericCreateUpdatePage
  },
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    // Legacy create URLs pass the script or project as ?id=. The generic form
    // otherwise treats it as an existing job's ID and tries to update that job.
    const createFromResource = this.$route.name === 'JobCreate' && this.$route.query.id
    const overlay = this.$context?.getScope?.('overlay')
    const editing = overlay?.action === 'update' || this.$route.name === 'JobUpdate'
    const scheduleOnly =
      editing && (overlay?.action ? overlay : this.$route.query)?.schedule === '1'
    const scheduleFieldsList = [
      'is_periodic',
      'schedule_mode',
      'interval',
      'crontab',
      'schedule_preview',
      ...(perms.isTeam ? ['run_as', 'owner'] : [])
    ]
    const inputs = { collapsed: true }
    const advanced = { collapsed: true }
    return {
      editing,
      scheduleOnly,
      legacyNotice: '',
      ...(scheduleOnly && { title: this.$t('OpsJobConsole.EditSchedule'), keepTitleCase: true }),
      ...(editing && { submitMethod: 'patch', performSubmit: this.saveJob }),
      editJob: null,
      editConflict: false,
      runSaved: false,
      direct: true,
      hasSaveContinue: false,
      ...(createFromResource && { submitMethod: 'post', getUrl: () => this.url }),
      ready: false,
      metaReady: false,
      inputs,
      moduleChoices: [],
      resourceKind: 'project',
      sourcePins: { script: null, project: null },
      instantTask: false,
      // Only jobs saved with the previous target model need its controls.
      legacyInline: null,
      editingInline: true,
      inventoryId: '',
      inventoryVersion: null,
      inventoryLoad: 0,
      jobVariableSets: [],
      inlineTargets: Targets.emptyDefinition(),
      url: '/api/v1/ops/job-templates/',
      fields: scheduleOnly
        ? ['code_label', ...scheduleFieldsList]
        : [
            [
              this.$t('Basic'),
              ['name', 'type', 'instant', 'run_after_save', ...(editing ? ['is_periodic'] : [])]
            ],
            [
              this.$t('OpsInventory.ExecutionContent'),
              [
                'execution_source',
                'module',
                'resource',
                'script',
                'args',
                'project',
                'script_revision',
                'project_revision',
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
                'inventory_revision',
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
            ...(!editing ? [[this.$t('Plan'), scheduleFieldsList]] : []),
            [
              this.$t('OpsJobParameters.ParametersAndEnvironment'),
              ['input_bindings', 'variable', 'references', 'inventory_credentials'],
              inputs
            ],
            [
              this.$t('Advanced'),
              ['chdir', 'timeout', 'parameters', ...RUN_OPTION_FIELD_NAMES, 'comment'],
              advanced
            ]
          ],
      initial: {
        type: 'adhoc',
        module: 'shell',
        args: '',
        runas_policy: 'skip',
        account_mode: 'inherit',
        account_overrides: [],
        run_after_save: false,
        instant: false,
        is_periodic: false,
        ...scheduleFields({}),
        playbook_entry: '',
        project_module: 'auto',
        detected_module: '',
        resource: '',
        execution_source: 'inline',
        script_revision: null,
        project_revision: null,
        input_bindings: {},
        references: [],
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
          on: {
            change: ([mode]) => {
              if (this.legacyInline) this.legacyInline.account_mode = mode
            }
          },
          hidden: (form) => this.instantTask || form.account_mode === 'inventory' || this.direct,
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
          hidden: (form) => !this.instantTask && (form.account_mode === 'inventory' || this.direct)
        },
        runas_policy: {
          label: this.$t('OpsInventory.Fallback'),
          hidden: (form) => !this.instantTask && (form.account_mode === 'inventory' || this.direct),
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
          hidden: () =>
            this.instantTask ||
            !this.$hasPerm('ops.view_inventory') ||
            (!this.direct && !this.legacyInline),
          on: {
            change: ([value], updateForm) => {
              this.editingInline = value === Targets.TARGET_MODES.inline
              if (this.editingInline) {
                updateForm({ account_mode: 'inherit', target_group: '', ...this.legacyInline })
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
          deferUntilExpanded: true,
          hidden: (form) =>
            this.instantTask ||
            form.target_mode !== Targets.TARGET_MODES.inventory ||
            !Targets.idOf(form.inventory),
          el: { groups: [], credentials: [], loading: false, error: '' }
        },
        targets: {
          component: DirectTargets,
          label: this.$t('OpsInventory.Targets'),
          // Errors of groups and vars are shown beside them.
          passServerErrors: true,
          hidden: (form) => this.instantTask || form.target_mode !== Targets.TARGET_MODES.inline,
          el: { refs: {} },
          rules: [
            {
              validator: (rule, value, callback) => {
                if (this.direct) {
                  if (!value?.ranges?.length) {
                    return callback(new Error(this.$t('OpsInventory.NoTargets')))
                  }
                  if (value.ranges.some((row) => !row.account?.trim())) {
                    return callback(new Error(this.$t('OpsInventory.MissingExecutionAccount')))
                  }
                }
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
            selectedRefs: ([refs]) => {
              this.fieldsMeta.targets.el.refs = refs
            },
            savedInventory: ([id], updateForm) => {
              updateForm({
                inventory: id,
                target_mode: Targets.TARGET_MODES.inventory,
                account_mode: 'inventory',
                inventory_credentials: [],
                inventory_revision: null,
                target_group: ''
              })
              this.setInventory(id)
            },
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
              if (this.legacyInline && this.editingInline) {
                this.legacyInline.target_group = group || ''
              }
            }
          },
          options: [],
          el: { clearable: false, filterable: true, emptyValues: [null, undefined] },
          hidden: (form) => {
            if (this.instantTask) return true
            if (form.target_mode === Targets.TARGET_MODES.inventory) {
              return !Targets.idOf(form.inventory)
            }
            return (
              this.direct ||
              form.type !== 'adhoc' ||
              (!form.target_group && this.fieldsMeta.target_group.options.length <= 1)
            )
          }
        },
        target_preview: {
          component: TemplateTargetsPreview,
          label: '',
          hidden: (form) =>
            this.instantTask ||
            (this.direct && form.target_mode === Targets.TARGET_MODES.inline) ||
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
          label: this.$t('OpsRevision.Fields.script_revision'),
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
          deferUntilExpanded: true,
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
          deferUntilExpanded: true,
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
        args: {
          rules: [Required],
          hidden: (formValue) => {
            return formValue.execution_source !== 'inline'
          },
          component: InlineScriptEditor,
          el: {
            options: {
              mode: 'shell',
              autofocus: false,
              height: 'clamp(150px, 22vh, 260px)'
            }
          },
          on: {
            select: ([script], updateForm) => {
              const module = script.module?.value || script.module
              const variable = (script.variable || []).map(copyTemplateVariable)
              this.fieldsMeta.args.el.options.mode = module
              this.setOverrides(variable)
              updateForm({ args: script.args, module, variable })
            }
          }
        },
        variable: {
          label: this.$t('OpsJobParameters.Parameters'),
          component: Variable,
          deferUntilExpanded: true,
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
        code_label: {
          label: this.$t('OpsInventory.ExecutionContent'),
          el: { readonly: true }
        },
        is_periodic: {
          type: 'checkbox',
          // The parameter editor still needs to know if runtime prompts are allowed.
          hidden: () => this.instantTask || (editing && !scheduleOnly)
        },
        parameters: {
          hidden: () => {
            return true
          }
        },
        schedule_mode: {
          type: 'radio-group',
          label: this.$t('OpsWorkspace.Schedule'),
          options: [
            { value: 'interval', label: this.$t('OpsJobConsole.FixedInterval') },
            { value: 'cron', label: this.$t('OpsJobConsole.CronSchedule') }
          ],
          hidden: (form) => this.instantTask || !form.is_periodic
        },
        interval: {
          ...interval,
          on: {},
          rules: [Required, ...interval.rules],
          hidden: (form) =>
            this.instantTask || !form.is_periodic || form.schedule_mode !== 'interval'
        },
        crontab: {
          component: crontab.component,
          type: crontab.type,
          label: this.$t('CronExpression'),
          rules: [Required],
          hidden: (form) => this.instantTask || !form.is_periodic || form.schedule_mode !== 'cron'
        },
        schedule_preview: {
          component: SchedulePreview,
          label: editing ? this.$t('OpsJobConsole.SchedulePreview') : this.$t('NextExecution'),
          el: {},
          hidden: (form) => this.instantTask || !form.is_periodic
        },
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
      updateSuccessNextRoute: { name: scheduleOnly ? 'WorkspaceSchedules' : 'JobManagement' },
      afterGetRemoteMeta: (meta) => {
        this.metaReady = true
        this.moduleChoices = (meta.module?.choices || []).filter((item) =>
          ['shell', 'python', 'win_shell'].includes(item.value)
        )
        this.setProjectModules('')
      },
      afterGetFormValue: (value) => {
        this.editJob =
          this.editing && value.id && !value.instant
            ? {
                id: value.id,
                workspaceId: value.workspace_id,
                hash: value.edit_hash,
                name: value.name,
                schedule: value.is_periodic ? scheduleText(value, this.$t) : ''
              }
            : null
        this.editConflict = false
        this.fieldsMeta.schedule_preview.el.job = value.id
        if (scheduleOnly) {
          this.title = this.$t('OpsJobConsole.EditSchedule') + ' · ' + value.name
          if (value.schedule_paused_reason) {
            this.fieldsMeta.is_periodic.helpText = this.$t('OpsJobConsole.PausedPlanHelp', {
              schedule: scheduleText(value, this.$t)
            })
          }
          if (value.draft_schedule) {
            this.legacyNotice = this.$t('OpsJobConsole.LegacyPlan', {
              schedule: revisionScheduleText(value.draft_schedule, this.$t, value.owner)
            })
          }
          if (value.code_source?.name && !value.code_source.version) {
            this.fieldsMeta.schedule_preview.helpText = this.$t('OpsJobConsole.SchedulePinHelp')
          }
          const plan = { ...value, ...scheduleFields(value) }
          // The form also seeds an inactive Cron field for interval schedules.
          const saved = { ...value, is_periodic: plan.is_periodic }
          this.editJob.owner = value.owner
          this.editJob.timezone = value.schedule_timezone
          const describe = (plan) =>
            perms.isTeam
              ? revisionScheduleText(plan, this.$t, value.owner)
              : scheduleText(plan, this.$t)
          this.editJob.before = describe(saved)
          if (
            plan.is_periodic &&
            perms.edit &&
            !this.$store.getters.currentOrgIsRoot &&
            this.$hasPerm('ops.change_jobtemplate')
          ) {
            const action = value.schedule_paused_reason ? 'resume' : 'pause'
            const title = this.$t(
              action === 'pause' ? 'OpsJobConsole.PauseSchedule' : 'OpsJobConsole.ResumeSchedule'
            )
            this.editJob.toggle = {
              action,
              title,
              hash: value.schedule_hash,
              crontab: value.crontab,
              period: describe({ ...saved, schedule_timezone: null })
            }
            this.moreButtons = [
              {
                title,
                hidden: () => this.editConflict,
                disabledReason: () =>
                  !this.$hideButtonTooltips && this.$refs.form?.hasUnsavedChanges()
                    ? this.$t('SettingsForm.Unsaved')
                    : '',
                callback: () => {
                  if (this.$refs.form.hasUnsavedChanges()) {
                    return this.$message.warning(this.$t('SettingsForm.Unsaved'))
                  }
                  return this.submitWith({ toggle_schedule: true })
                }
              }
            ]
          }
          return { ...plan, code_label: jobCodeLabel(this.$t, value) }
        }
        if (this.editJob && value.has_unpublished_changes) {
          this.legacyNotice = this.$t('OpsJobConsole.LegacyDraft')
        }
        if (this.editJob && (value.is_periodic || value.schedule_paused_reason)) {
          this.fieldsMeta.script_revision.helpText = this.$t('OpsJobConsole.SchedulePinHelp')
          this.fieldsMeta.project_revision.helpText = this.$t('OpsJobConsole.SchedulePinHelp')
        }
        const source =
          !value.id && ['script', 'project'].includes(value.execution_source)
            ? 'project'
            : jobSourceOf(value)
        const selectedModule = typeof value.module === 'object' ? value.module?.value : value.module
        const module = selectedModule || 'shell'
        this.fieldsMeta.args.el.options.mode = module
        inputs.collapsed =
          source === 'inline' &&
          ![
            value.variable,
            value.variable_sets,
            value.credentials,
            value.inventory_credentials
          ].some((items) => items?.length)
        advanced.collapsed = !(
          value.comment ||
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
        const targetGroup = value.run_options?.prompt_target_group
          ? Targets.RUNTIME_GROUP
          : value.target_group || ''
        const mode = value.account_mode?.value || value.account_mode
        const targetMode = Targets.templateTargetMode(value)
        this.editingInline = targetMode === Targets.TARGET_MODES.inline
        // Older jobs may have dynamic selectors, group filters or independent account policies.
        const legacy = Boolean(
          value.id &&
          mode !== 'inventory' &&
          (Targets.idOf(value.inventory) ||
            mode === 'custom' ||
            mode === 'uniform' ||
            value.target_group ||
            targets.nodes.length ||
            targets.assets.length ||
            targets.groups.length ||
            targets.ranges?.some((row) => row.kind !== 'assets' || !row.account))
        )
        this.direct = !legacy
        this.fieldsMeta.targets.component = this.direct ? DirectTargets : TargetsEditor
        this.legacyInline =
          legacy && targetMode === Targets.TARGET_MODES.inline
            ? { account_mode: mode || 'inherit', target_group: targetGroup }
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
          ...(!editing && scheduleFields(value)),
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
          account_mode: legacy
            ? mode || 'inherit'
            : targetMode === Targets.TARGET_MODES.inline
              ? 'inherit'
              : 'inventory',
          account_overrides: value.account_overrides || [],
          target_mode: targetMode,
          targets,
          inventory: Targets.idOf(value.inventory) || null,
          target_group: targetGroup,
          ...unpackRunOptions(value.run_options)
        }
      },
      cleanFormValue: (form) => {
        if (scheduleOnly) {
          if (form.toggle_schedule) return { toggle_schedule: true }
          const plan = {
            is_periodic: form.is_periodic,
            ...schedulePayload(form),
            edit_hash: this.editJob.hash ?? ''
          }
          if (perms.isTeam && form.is_periodic) {
            plan.run_as = form.run_as?.value ?? form.run_as
            plan.owner = Targets.idOf(form.owner) || null
          }
          return plan
        }
        const data = jobSourcePayload(form)
        if (this.editJob) data.edit_hash = this.editJob.hash ?? ''
        else delete data.edit_hash
        this.runSaved = !!data.confirm_after_save
        delete data.confirm_after_save
        delete data.draft_schedule
        delete data.latest_revision
        delete data.has_unpublished_changes
        delete data.schedule_hash
        delete data.schedule_timezone
        delete data.code_source
        delete data.schedule_paused_reason
        delete data.schedule_mode
        delete data.schedule_preview
        if (this.editing) {
          if (this.legacyNotice) data.publish_after_save = true
          delete data.is_periodic
          delete data.crontab
          delete data.interval
          delete data.periodic_variable
          delete data.run_as
          delete data.owner
        } else {
          Object.assign(data, schedulePayload(form))
        }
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
          if (this.direct && data.target_mode === Targets.TARGET_MODES.inline) {
            data.account_mode = 'inherit'
            data.runas_policy = 'skip'
            data.runas = data.targets?.ranges?.[0]?.account
          }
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
          }
          // An explicit empty string also clears a previously saved group on PATCH.
          data.target_group = data.inventory || data.type === 'adhoc' ? data.target_group || '' : ''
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
        if (data.target_group === Targets.RUNTIME_GROUP) {
          data.target_group = ''
          runOptions.prompt_target_group = true
        }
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
          hidden: () =>
            scheduleOnly ||
            this.instantTask ||
            !this.startSavedJob ||
            !this.$hasPerm('ops.add_jobexecution'),
          callback: () => this.submitWith({ confirm_after_save: true })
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
          this.initial.run_after_save = true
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
    async saveJob(values, config) {
      const { id, name, schedule, before, owner, timezone } = this.editJob
      if (this.scheduleOnly && values.toggle_schedule) {
        const { action, title, hash, crontab, period } = this.editJob.toggle
        const { workspaceId } = this.editJob
        let message = [name, before].join(' · ')
        const resumeCron = action === 'resume' && !!crontab
        if (resumeCron) {
          // The form preview may be stale or reflect edits. Confirm the saved plan at click time.
          const preview = await this.$axios.post(
            this.url + 'preview-schedule/',
            { job: id, crontab, interval: null },
            rowRequest(workspaceId)
          )
          const { planned, local } = scheduleTimes(preview, this.$i18n.locale)
          message = h('div', [
            h('div', { class: 'resume-job' }, [
              h('strong', name),
              h('span', [h(Clock, { 'aria-hidden': true }), period])
            ]),
            h('dl', [
              h('dt', this.$t('NextExecution')),
              h('dd', [h('time', { datetime: preview.next_run }, planned)]),
              ...(local ? [h('dt', this.$t('OpsJobConsole.LocalTime')), h('dd', local)] : [])
            ])
          ])
        }
        await this.$confirm(message, title, {
          customClass: resumeCron ? 'job-resume-confirm' : '',
          confirmButtonText: this.$t(action === 'pause' ? 'Pause' : 'Resume')
        })
        await this.$axios.post(
          this.url + id + '/' + action + '-schedule/',
          { schedule_hash: hash ?? '' },
          { ...config, ...rowRequest(workspaceId) }
        )
        return { id, name }
      }
      let warning
      if (this.scheduleOnly) {
        const after = revisionScheduleText(
          { ...values, schedule_timezone: timezone },
          this.$t,
          owner
        )
        if (before !== after) {
          warning = this.$t('OpsJobConsole.ConfirmScheduleChange', { before, after })
        } else if (this.legacyNotice) {
          warning = this.legacyNotice
        }
      } else if (
        schedule &&
        (this.legacyNotice ||
          this.$refs.form.hasUnsavedChanges(['name', 'comment', 'detected_module']))
      ) {
        warning = this.$t('OpsJobConsole.ConfirmScheduledSave', { name, schedule })
      }
      if (warning) {
        await this.$confirm(warning, this.$t('Save'), {
          type: 'warning',
          confirmButtonText: this.$t('Save')
        })
      }
      return this.$axios.patch(this.url + id + '/', values, config)
    },
    async beforeDrawerClose() {
      // Project entry detection updates the preview after the form is ready.
      if (!this.$refs.form?.hasUnsavedChanges(['detected_module'])) return true
      try {
        await this.$confirm(this.$t('SettingsForm.LeaveMessage'), this.$t('CloseConfirm'), {
          type: 'warning',
          distinguishCancelAndClose: true,
          confirmButtonText: this.$t('SettingsForm.ContinueEditing'),
          cancelButtonText: this.$t('SettingsForm.DiscardChanges')
        })
        return false
      } catch (action) {
        return action === 'cancel'
      }
    },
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
      // The mounted form renderer keeps its reference to this options array.
      this.fieldsMeta.target_group.options.splice(
        0,
        Infinity,
        { label: 'all · ' + this.$t('OpsInventory.AllHosts'), value: '' },
        ...(names?.length
          ? [{ label: this.$t('OpsInventory.GroupAtRun'), value: Targets.RUNTIME_GROUP }]
          : []),
        ...(names || []).map((name) => ({ label: `@${name}`, value: name }))
      )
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
    async onSaveConflict(data) {
      if (!['job_draft_conflict', 'schedule_conflict'].includes(data?.code)) return
      this.editConflict = true
      await this.$nextTick()
      this.$refs.conflict?.$el.scrollIntoView({ block: 'nearest' })
    },
    submitWith(overrides) {
      const dataForm = this.$refs.form.$refs.createUpdateForm.$refs.form.$refs.dataForm
      return dataForm.submitForm('form', false, overrides)
    },
    openExecutionLog({ task_id, id, workspace_id, latest_revision }) {
      if (this.runSaved && id && this.startSavedJob) {
        this.startSavedJob(id, { revision: latest_revision?.version }, undefined, workspace_id)
      }
      if (task_id) openTaskPage(task_id)
    }
  }
}
</script>

<style lang="scss">
.el-message-box.job-resume-confirm {
  --el-messagebox-width: 448px;
  font-variant-numeric: tabular-nums;

  .resume-job {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    margin-bottom: 14px;

    strong {
      font-size: 15px;
      font-weight: 600;
      color: var(--el-text-color-primary);
    }
    span {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    svg {
      width: 14px;
      flex: none;
    }
  }

  dl {
    display: grid;
    grid-template-columns: fit-content(35%) minmax(0, 1fr);
    gap: 8px 16px;
    margin: 0;
    padding: 12px 14px;
    line-height: 21px;
    background: var(--el-fill-color-light);
    border-radius: var(--list-corner-radius, 4px);
  }
  dd {
    margin: 0;
    word-break: normal;
  }
  time {
    color: var(--el-text-color-primary);
    font-weight: 600;
  }
}
</style>

<style scoped>
.edit-conflict {
  margin-block: 12px;
  scroll-margin-top: 16px;
}
</style>
