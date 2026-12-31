<template>
  <div class="ops-quick-run-pane">
    <AdhocOpenDialog
      v-if="showOpenAdhocDialog"
      v-model:visible="showOpenAdhocDialog"
      @select="onSelectAdhoc"
    />
    <ScriptSaveDialog
      v-if="showOpenAdhocSaveDialog"
      :args="command"
      :module="module"
      :variables="variableDefinitions"
      :source="loadedScript"
      @close="showOpenAdhocSaveDialog = false"
      @saved="onScriptSaved"
    />
    <VariableHelpDialog v-model:visible="showHelpDialog" />
    <SetVariableDialog
      :visible="!!pendingRun"
      :form-data="variableFormData"
      :query-param="variableQueryParam"
      @update:visible="pendingRun = null"
      @submit="onSubmitVariable"
    />
    <ConfirmRunAssetsDialog
      v-if="confirmation"
      visible
      :is-running="isRunning"
      :assets="confirmation.classified"
      :initial-selection="confirmation.assets"
      :changes="confirmation.changes"
      @update:visible="confirmation = null"
      @submit="start"
    />
    <section class="command-card">
      <CodeEditor ref="editor" v-model="command" :options="cmOptions" :toolbar="toolbar" />
      <RunActions
        :running="isRunning"
        :checking="checking"
        :stopping="stopping"
        :disabled="disabled || matching || !targetCount || targets.missingAccounts"
        @run="start"
        @stop="stop"
      >
        <span v-if="isRunning">{{ $t('Running') }} · {{ executionInfo.timeCost }}s</span>
        <span v-else-if="!targetCount">{{ targetHint }}</span>
        <span v-else-if="targets.missingAccounts">{{
          $t('OpsInventory.MissingExecutionAccount')
        }}</span>
        <span v-else-if="!command">{{ $t('RequiredContent') }}</span>
        <span v-else
          >{{ targetCount }}{{ $t('AssetsSelected') }} · {{ $t('OpsInventory.Inherit') }}</span
        >
      </RunActions>
    </section>
    <div class="xterm-container">
      <QuickJobTerm
        ref="xterm"
        :show-tool-bar="true"
        :select-assets="lastRun?.assets"
        :xterm-config="xtermConfig"
        :execution-info="executionInfo"
        @view-assets="viewConfirmRunAssets"
      />
    </div>
  </div>
</template>

<script>
import { isEqual, pick } from 'lodash-es'
import QuickJobTerm from '@/views/ops/Adhoc/components/QuickJobTerm.vue'
import CodeEditor from '@/components/Form/FormFields/CodeEditor'
import AdhocOpenDialog from './AdhocOpenDialog.vue'
import ScriptSaveDialog from './ScriptSaveDialog.vue'
import VariableHelpDialog from './VariableHelpDialog.vue'
import ConfirmRunAssetsDialog from './components/ConfirmRunAssetsDialog.vue'
import SetVariableDialog from '@/views/ops/Template/components/SetVariableDialog.vue'
import { createJobTemplate, getJobTemplate, getTaskDetail, stopJob } from '@/api/ops'
import { cleanRunOptions } from '@/utils/jms/runOptions'
import { createWsUrl } from '@/utils/common/index'
import { checkTargets, confirmedTargets, quickRequest } from '../QuickRun/targets'
import RunActions from '../QuickRun/RunActions.vue'
import { copyTemplateVariable } from '@/utils/jms/jobParameters'
import { scriptSource, scriptSaveOptions } from '@/utils/jms/quickScript'
import { copyTargets } from '@/views/ops/Library/library'

export default {
  name: 'CommandExecution',
  props: {
    targets: { type: Object, required: true },
    requestConfig: { type: Object, required: true },
    matching: Boolean,
    workspacePerms: { type: Object, required: true }
  },
  emits: ['busy', 'module'],
  components: {
    RunActions,
    VariableHelpDialog,
    ScriptSaveDialog,
    AdhocOpenDialog,
    SetVariableDialog,
    QuickJobTerm,
    CodeEditor,
    ConfirmRunAssetsDialog
  },
  data() {
    return {
      statusFailures: 0,
      currentTaskId: '',
      executionInfo: {
        status: '',
        summary: null,
        timeCost: 0,
        cancel: 0
      },
      xtermConfig: {},
      showHelpDialog: false,
      showOpenAdhocDialog: false,
      showOpenAdhocSaveDialog: false,
      // The script the command was loaded from or last saved as; "Save" can update its draft.
      loadedScript: null,
      pendingRun: null,
      confirmation: null,
      preflight: null,
      disposed: false,
      checking: false,
      stopping: false,
      chdir: '',
      command: '',
      module: 'shell',
      timeout: -1,
      runOptions: { forks: 0, verbosity: 0 },
      cmOptions: {
        height: 'clamp(150px, 50dvh - 205px, 520px)',
        mode: 'shell'
      },
      toolbar: {
        left: {
          language: {
            type: 'select',
            name: this.$t('Module'),
            align: 'left',
            value: 'shell',
            options: [
              {
                label: 'Shell',
                value: 'shell'
              },
              {
                label: 'Powershell',
                value: 'win_shell'
              },
              {
                label: 'Raw',
                value: 'raw'
              },
              {
                label: 'Python',
                value: 'python'
              },
              {
                label: 'MySQL',
                value: 'mysql'
              },
              {
                label: 'MariaDB',
                value: 'mariadb'
              },
              {
                label: 'PostgreSQL',
                value: 'postgresql'
              },
              {
                label: 'SQLServer',
                value: 'sqlserver'
              },
              {
                label: 'Oracle',
                value: 'oracle'
              },
              {
                label: 'Dameng',
                value: 'dameng'
              },
              {
                label: 'OceanBase',
                value: 'oceanbase'
              },
              {
                label: 'DB2',
                value: 'db2'
              },
              {
                label: 'ClickHouse',
                value: 'clickhouse'
              },
              {
                label: 'CloudEngine',
                value: 'huawei'
              }
            ],
            callback: (option) => {
              const modes = {
                win_shell: 'powershell',
                mariadb: 'mysql',
                oracle: 'sql',
                dameng: 'sql',
                oceanbase: 'sql',
                db2: 'sql',
                clickhouse: 'sql'
              }
              this.cmOptions.mode = modes[option] || option
              this.module = option
            }
          }
        },
        fold: {
          timeout: {
            type: 'select',
            name: this.$t('Timeout(s)'),
            align: 'left',
            value: 60,
            options: [
              { label: '10', value: 10 },
              { label: '30', value: 30 },
              { label: '60', value: 60 }
            ],
            callback: (option) => {
              this.timeout = option
            }
          },
          chdir: {
            type: 'input',
            name: this.$t('RunningPath'),
            align: 'left',
            value: '',
            placeholder: this.$tc('EnterRunningPath'),
            tip: this.$tc('RunningPathHelpText'),
            callback: (val) => {
              this.chdir = val
            }
          },
          // Ansible run options that help ad hoc commands: parallelism and log detail.
          forks: {
            type: 'select',
            name: this.$t('OpsRunOptions.Forks'),
            align: 'left',
            value: 0,
            tip: this.$t('OpsRunOptions.ForksHelp'),
            options: [0, 5, 10, 20, 50, 100].map((value) => ({
              label: value ? String(value) : this.$t('OpsRunOptions.VerbosityDefault'),
              value
            })),
            callback: (option) => {
              this.runOptions.forks = option
            }
          },
          verbosity: {
            type: 'select',
            name: this.$t('OpsRunOptions.Verbosity'),
            align: 'left',
            value: 0,
            tip: this.$t('OpsRunOptions.VerbosityHelp'),
            options: [0, 1, 2, 3, 4].map((value) => ({
              label: value ? `-${'v'.repeat(value)}` : this.$t('OpsRunOptions.VerbosityDefault'),
              value
            })),
            callback: (option) => {
              this.runOptions.verbosity = option
            }
          }
        },
        right: {
          openCommand: {
            type: 'button',
            align: 'right',
            icon: 'open',
            tip: this.$t('OpenCommand'),
            callback: (val, setting) => {
              this.showOpenAdhocDialog = true
            }
          },
          saveCommand: {
            type: 'button',
            align: 'right',
            icon: 'save',
            tip: this.$t('SaveCommand'),
            // Saving needs the edit role in some workspace (chosen in the dialog).
            disabled: true,
            callback: (val, setting) => {
              if (!this.command) {
                return this.$message.error(this.$t('RequiredContent'))
              } else {
                this.showOpenAdhocSaveDialog = true
              }
            }
          },
          help: {
            type: 'button',
            align: 'right',
            icon: 'info',
            tip: this.$t('Help'),
            callback: (val, setting) => {
              this.showHelpDialog = true
            }
          }
        }
      },
      variableFormData: [],
      variableDefinitions: [],
      variableQueryParam: '',
      lastRun: null
    }
  },
  computed: {
    saveEnabled() {
      return this.canSaveScript()
    },
    disabled() {
      return this.$store.getters.currentOrgIsRoot || !this.workspacePerms.quickRun
    },
    targetHint() {
      if (this.targets.inventorySubset) return this.$t('SelectAsset')
      if ('inventoryId' in this.targets) {
        return this.targets.inventoryId
          ? this.$t('OpsInventory.NoHosts')
          : this.$t('ResourceSelectEmpty', { resource: this.$t('OpsInventory.Title') })
      }
      return this.workspacePerms.isTeam ? this.$t('SelectAsset') : this.$t('RequiredAssetOrNode')
    },
    targetCount() {
      return new Set([...this.targets.assets, ...this.targets.inheritedIds]).size
    },
    xterm() {
      return this.$refs.xterm.xterm
    },
    busy() {
      return this.isRunning || this.checking || !!this.confirmation || !!this.pendingRun
    },
    isRunning() {
      return this.executionInfo.status.value === 'running'
    }
  },
  watch: {
    saveEnabled: {
      immediate: true,
      handler(enabled) {
        this.toolbar.right.saveCommand.disabled = !enabled
      }
    },
    module(value) {
      this.$emit('module', value)
    },
    busy(value) {
      this.$emit('busy', value)
    },
    command(value) {
      if (value === '') {
        this.variableFormData = []
        this.variableDefinitions = []
        this.variableQueryParam = ''
        this.loadedScript = null
        this.pendingRun = null
        this.confirmation = null
      }
    }
  },
  mounted() {
    this.enableWS()
    this.recoverStatus()
  },
  deactivated() {
    this.preflight?.abort()
    this.pendingRun = null
    this.confirmation = null
  },
  beforeUnmount() {
    this.disposed = true
    this.preflight?.abort()
    // 离开页面时关闭日志 WebSocket 并停止计时，避免回调访问已销毁的 xterm
    this.currentTaskId = ''
    clearTimeout(this.statusTimer)
    clearInterval(this.executionInfo.cancel)
    if (this.ws) {
      this.ws.onmessage = null
      this.ws.onerror = null
      this.ws.close()
      this.ws = null
    }
  },
  methods: {
    async recoverStatus() {
      const taskId = this.$route.query.taskId
      if (!taskId) return
      this.currentTaskId = taskId
      this.checking = true
      try {
        const data = await getTaskDetail(taskId, this.requestConfig)
        if (taskId !== this.currentTaskId) return
        const res = await getJobTemplate(data.job_id, this.requestConfig)
        if (taskId !== this.currentTaskId) return
        this.setModule(res.module?.value ?? res.module)
        this.toolbar.fold.timeout.value = res.timeout
        this.toolbar.fold.timeout.callback(res.timeout)
        this.executionInfo.timeCost = data.time_cost
        this.executionInfo.status = data.status
        this.executionInfo.summary = data.summary
        this.command = res.args
        if (this.isRunning) this.setCostTimeInterval()
        this.writeExecutionOutput()
      } finally {
        this.checking = false
      }
    },
    setModule(module) {
      if (!module) return
      const language = this.toolbar.left.language
      language.value = module
      language.callback(module)
      this.$refs.editor.formModel[language.name] = module
    },
    onSelectAdhoc(adhoc) {
      const inputs = adhoc?.variable || []
      if (inputs.some((item) => item.rules?.usage === 'credential' && item.required)) {
        this.$message.warning(this.$t('OpsJobParameters.QuickCredential'))
        return
      }
      this.pendingRun = null
      this.confirmation = null
      // The quick job copies the template's definitions so its values are checked and
      // secrets masked like in saved jobs. Secret defaults stay with the template.
      this.variableDefinitions = inputs.map(copyTemplateVariable)
      this.variableFormData = inputs
        .filter((item) => item.rules?.usage !== 'credential')
        .map((data) =>
          data.form_data?.write_only ? { ...data.form_data, has_default: false } : data.form_data
        )
      this.variableQueryParam = (adhoc.projectEntry ? 'project=' : 'script=') + adhoc.id
      this.command = adhoc.args
      // Run it with the script's module too.
      this.setModule(adhoc.module?.value ?? adhoc.module)
      this.loadedScript = scriptSource(adhoc)
    },
    canSaveScript() {
      const workspaces = this.$store.getters['opsWorkspace/workspaces']
      const { canCreate, canUpdate } = scriptSaveOptions(
        this,
        this.loadedScript,
        this.module,
        workspaces
      )
      return (canCreate && copyTargets(workspaces).length > 0) || canUpdate
    },
    onScriptSaved(script) {
      this.showOpenAdhocSaveDialog = false
      if (script?.id) this.loadedScript = scriptSource(script)
    },
    enableWS() {
      const wsURL = createWsUrl('/ws/ops/tasks/log/')
      this.ws = new WebSocket(wsURL)
      this.ws.onerror = (e) => {
        this.xterm.write(this.wrapperError('Connect websocket server error'))
      }
      this.ws.onclose = () => {
        if (this.currentTaskId && this.isRunning) this.scheduleStatus()
      }
      this.setWsCallback()
    },
    setWsCallback() {
      this.ws.onmessage = (e) => {
        const data = JSON.parse(e.data)
        if (Object.prototype.hasOwnProperty.call(data, 'message')) {
          let message = data.message
          message = message.replace(
            /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} Task ops\.tasks\.run_ops_job_execution.*/,
            ''
          )
          this.xterm.write(message)
        }
        if (Object.prototype.hasOwnProperty.call(data, 'event')) {
          const event = data.event
          switch (event) {
            case 'end':
              this.scheduleStatus(500)
              break
          }
        }
      }
    },
    scheduleStatus(delay = 2000) {
      clearTimeout(this.statusTimer)
      this.statusTimer = setTimeout(() => this.getTaskStatus(), delay)
    },
    async getTaskStatus() {
      const taskId = this.currentTaskId
      if (!taskId) return
      try {
        const data = await getTaskDetail(taskId, this.requestConfig)
        if (taskId !== this.currentTaskId) return
        this.statusFailures = 0
        this.executionInfo.status = data.status
        this.executionInfo.summary = data.summary
        if (this.isRunning) this.scheduleStatus(5000)
        else clearInterval(this.executionInfo.cancel)
      } catch (error) {
        if (taskId !== this.currentTaskId || !this.isRunning) return
        if (++this.statusFailures < 3) return this.scheduleStatus(5000)
        clearInterval(this.executionInfo.cancel)
        this.executionInfo.status = { value: 'unknown', label: this.$t('Unknown') }
        this.xterm.write(this.wrapperError(error.message || this.$t('SystemError')))
      }
    },
    wrapperError(msg) {
      return `\r\n${msg}\r\n`
    },
    writeExecutionOutput() {
      let msg = this.$t('CommandOutputWait')
      this.xterm.write(`${msg}\r\n`)
      msg = JSON.stringify({ task: this.currentTaskId })
      if (this.ws.readyState === WebSocket.OPEN) this.ws.send(msg)
      if (this.isRunning) this.scheduleStatus(5000)
    },
    setCostTimeInterval() {
      this.statusFailures = 0
      clearInterval(this.executionInfo.cancel)
      this.executionInfo.cancel = setInterval(() => {
        this.executionInfo.timeCost += 1
      }, 1000)
    },

    prepareRun(targets) {
      return {
        request: quickRequest(targets, '', 'skip', this.module, false),
        job: {
          args: this.command,
          timeout: this.timeout,
          chdir: this.chdir || undefined,
          run_options: cleanRunOptions(this.runOptions, 'adhoc'),
          ...(this.variableDefinitions.length ? { variable: this.variableDefinitions } : {})
        }
      }
    },
    async classify(run, signal) {
      let { request } = run
      const previous = this.lastRun
      if (
        request.inventoryId &&
        request.assets === previous?.request.assets &&
        isEqual(request, previous.request) &&
        !previous.classified.error.length
      ) {
        // A retry must recheck the confirmed subset, not expand it to the sidebar selection.
        request = {
          ...request,
          assets: previous.assets,
          retry: true
        }
      }

      // Clearing or replacing the script invalidates an in-flight target check.
      const definitions = this.variableDefinitions
      const result = await checkTargets(this.$axios, request, this.targets.inheritedIds, {
        ...this.requestConfig,
        signal
      })
      if (signal.aborted || definitions !== this.variableDefinitions) return
      if (result.classified.required_error) {
        this.$message.error(result.classified.required_error)
        return
      }
      if (result.requiresReselection) {
        this.$message.error(this.$t('OpsInventory.ConfirmRequired'))
        return
      }
      run.classified = result.classified
      if (result.classified.error.length || result.changes) {
        this.confirmation = { request, job: run.job, ...result }
        return
      }
      return result.assets
    },
    start(confirmedIds) {
      if (this.disabled || this.checking || this.isRunning || this.pendingRun) return
      if (Boolean(this.confirmation) !== Boolean(confirmedIds)) return
      const run = this.confirmation || this.prepareRun(this.targets)
      if (confirmedIds?.length === 0) return this.$message.error(this.targetHint)
      // Retrying from the output starts a new run, scoped to the selected hosts.
      if (run.recheck) {
        run.request = {
          ...run.request,
          assets: confirmedIds,
          nodes: [],
          ...(run.request.inventoryId && { retry: true })
        }
        confirmedIds = null
      }
      // A confirmation after classification already has this run's inputs.
      if (!confirmedIds && this.variableFormData.length) {
        this.pendingRun = run
        return
      }
      return this.execute(run, confirmedIds)
    },
    onSubmitVariable(parameters) {
      const run = this.pendingRun
      if (!run) return
      this.pendingRun = null
      run.job.parameters = pick(
        parameters,
        this.variableFormData.map((field) => field.var_name)
      )
      return this.execute(run)
    },
    async execute(run, confirmedIds) {
      if (this.disabled || this.checking || this.isRunning) return
      if (!run.request.assets.length && !run.request.nodes.length) {
        return this.$message.error(this.targetHint)
      }
      if (!run.job.args) return this.$message.error(this.$tc('RequiredContent'))
      if (this.matching) return
      if (run.request.assets.some((id) => !run.request.accounts.get(id))) {
        return this.$message.error(this.$t('OpsInventory.MissingExecutionAccount'))
      }

      this.checking = true
      const controller = new AbortController()
      this.preflight = controller
      try {
        const ids = confirmedIds || (await this.classify(run, controller.signal))
        if (controller.signal.aborted || !ids?.length) return
        this.preflight = null
        // Freeze this execution's targets. Core would otherwise expand the nodes again.
        const res = await createJobTemplate(
          {
            ...confirmedTargets(run.request, ids, run.classified),
            ...run.job,
            instant: true,
            is_periodic: false
          },
          this.requestConfig
        )
        if (this.disposed) return
        this.lastRun = { request: run.request, classified: run.classified, assets: ids }
        this.executionInfo.timeCost = 0
        this.executionInfo.summary = null
        this.executionInfo.status = { value: 'running', label: this.$t('Running') }
        this.currentTaskId = res.task_id
        this.xtermConfig = { taskId: this.currentTaskId, type: 'shortcut_cmd' }
        this.setCostTimeInterval()
        this.writeExecutionOutput()
      } catch (error) {
        if (!this.disposed && !controller.signal.aborted && !error.response) {
          this.$message.error(error.message || this.$t('Failed'))
        }
      } finally {
        this.preflight = null
        this.checking = false
      }
    },
    viewConfirmRunAssets() {
      if (!this.lastRun || this.disabled || this.checking) return
      const previous = this.lastRun.request
      const run = this.prepareRun(previous)
      if (previous.inventoryId) {
        run.request.accounts = new Map(
          this.lastRun.classified.runnable.map(({ id, account }) => [id, account])
        )
      }
      this.confirmation = {
        ...this.lastRun,
        ...run,
        recheck: true
      }
    },
    async stop() {
      if (this.stopping || !this.isRunning) return
      this.stopping = true
      const taskId = this.currentTaskId
      try {
        await stopJob({ task_id: taskId }, this.requestConfig)
        if (taskId !== this.currentTaskId) return
        this.xterm.write(
          '\x1b[31m' + this.$t('StopLogOutput').replace('currentTaskId', taskId) + '\x1b[0m\r\n'
        )
        await this.getTaskStatus()
      } finally {
        this.stopping = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-quick-run-pane {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  overflow: auto;
  .command-card {
    min-width: 0;
    padding: 12px 16px;
    background: var(--el-bg-color);
    border: 1px solid var(--panel-border-color, var(--el-border-color));
    border-radius: var(--list-corner-radius, 4px);
    container-type: inline-size;

    :deep(.code-editor .el-form) {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 12px;

      .form-content {
        display: contents;
      }
      .right-side {
        grid-column: 3 / -1;
        grid-row: 1;
      }
      .form-content .el-form-item.toolbar-field {
        max-width: none;
        .el-form-item__label {
          margin: 0 0 4px;
          height: auto;
          min-height: 20px;
          line-height: 1.4;
          overflow-wrap: anywhere;
          font-size: 12px;
          font-weight: 500;
          padding: 0 !important;
        }
        .toolbar-select {
          top: 0;
        }
        &:first-child {
          grid-column: span 2;
          max-width: 200px;
          flex-direction: row;
          gap: 10px;
          align-items: center;
          .el-form-item__label {
            margin: 0;
            color: var(--el-text-color-primary);
            font-size: 13px;
            font-weight: 600;
          }
        }
      }
    }
    @container (max-width: 540px) {
      :deep(.code-editor .el-form) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        .form-content .el-form-item.toolbar-field:first-child {
          grid-column: 1;
        }
        .right-side {
          grid-column: 2;
        }
      }
    }
  }

  .xterm-container {
    flex: 1;
    min-height: 240px;
    overflow: hidden;
    border: 1px solid var(--panel-border-color, var(--el-border-color));
    border-radius: var(--list-corner-radius, 4px);

    & > div {
      height: 100%;

      & :deep(.xterm) {
        height: 100%;
        overflow-y: hidden;
      }
    }
  }
}
@media (max-width: 767px) {
  .ops-quick-run-pane {
    flex: none;
    overflow: visible;
    .xterm-container {
      flex: none;
      height: 280px;
    }
  }
}
</style>
