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
      v-model:visible="showSetVariableDialog"
      :form-data="variableFormData"
      :query-param="variableQueryParam"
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
      @submit="execute"
    />
    <el-alert
      v-if="!perms.quickRun"
      class="quick-run-blocked"
      type="warning"
      :closable="false"
      :title="$t('OpsWorkspace.QuickRunNotAllowed')"
      show-icon
    />
    <div class="job-container">
      <div class="select-assets">
        <!-- Team workspaces run on their asset pool, not on the user's asset permissions. -->
        <WorkspacePoolAssetPicker
          v-if="perms.isTeam"
          action="execute"
          @change="(assets) => handleSelectAssets(assets)"
        />
        <SelectJobAssetDialog v-else allow-nodes @change="handleSelectAssets" />
      </div>
      <div class="transition-box">
        <CodeEditor v-if="ready" v-model="command" :options="cmOptions" :toolbar="toolbar" />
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
    </div>
  </div>
</template>

<script>
import { cloneDeep, isEqual } from 'lodash-es'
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
import SelectJobAssetDialog from './components/SelectJobAssetDialog.vue'
import WorkspacePoolAssetPicker from '@/views/ops/Workspace/components/WorkspacePoolAssetPicker.vue'
import { mapGetters } from 'vuex'
import { copyTemplateVariable } from '@/utils/jms/jobParameters'
import { scriptSource } from '@/utils/jms/quickScript'
import { copyTargets } from '@/views/ops/Library/library'

export default {
  name: 'CommandExecution',
  components: {
    SelectJobAssetDialog,
    WorkspacePoolAssetPicker,
    VariableHelpDialog,
    ScriptSaveDialog,
    AdhocOpenDialog,
    SetVariableDialog,
    QuickJobTerm,
    CodeEditor,
    ConfirmRunAssetsDialog
  },
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    return {
      ready: true,
      currentStatus: '',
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
      showSetVariableDialog: false,
      confirmation: null,
      runas: '',
      runasPolicy: 'skip',
      chdir: '',
      command: '',
      module: 'shell',
      timeout: -1,
      runOptions: { forks: 0, verbosity: 0 },
      cmOptions: {
        mode: 'shell'
      },
      toolbar: {
        left: {
          run: {
            type: 'button',
            name: this.$t('Execute'),
            align: 'left',
            icon: 'fa fa-solid fa-play',
            tip: this.$t('RunCommand'),
            disabled: this.$store.getters.currentOrgIsRoot || !perms.quickRun,
            el: {
              type: 'primary'
            },
            callback: () => {
              if (this.variableFormData.length !== 0) {
                this.showSetVariableDialog = true
                return
              }
              this.execute()
            }
          },
          stop: {
            type: 'button',
            name: this.$t('Stop'),
            align: 'left',
            icon: 'fa fa-solid fa-stop',
            tip: this.$t('StopJob'),
            isVisible: true,
            el: {
              type: 'danger'
            },
            callback: () => {
              this.stop()
            }
          },
          runas: {
            type: 'input',
            name: this.$t('RunAs'),
            align: 'left',
            value: '',
            placeholder: this.$tc('EnterRunUser'),
            tip: this.$tc('RunasHelpText'),
            el: {
              autoComplete: true,
              query: (query, cb) => {
                const { assets, nodes } = this.targets

                if (!assets.length && !nodes.length) {
                  this.$message.warning(`${this.$t('RequiredAssetOrNode')}`)
                  return cb([])
                }
                cb([]) // 先返回空，避免输入时出现下拉闪烁
                this.$axios
                  .post('/api/v1/ops/username-hints/', { assets, nodes, query })
                  .then((data) => {
                    const ns = data.map((item) => {
                      return { value: item.username }
                    })
                    cb(ns)
                  })
              }
            },
            options: [],
            callback: (option) => {
              this.runas = option
            }
          },
          runasPolicy: {
            type: 'select',
            name: this.$t('RunasPolicy'),
            align: 'left',
            value: 'skip',
            tip: this.$tc('RunasPolicyHelpText'),
            options: [
              {
                label: this.$tc('Skip'),
                value: 'skip'
              },
              {
                label: this.$tc('PrivilegedFirst'),
                value: 'privileged_first'
              },
              {
                label: this.$tc('PrivilegedOnly'),
                value: 'privileged_only'
              }
            ],
            callback: (option) => {
              this.runasPolicy = option
            }
          },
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
            disabled: !this.canSaveScript(),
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
      codeMirrorOptions: {
        lineNumbers: true,
        lineWrapping: true,
        mode: 'shell'
      },
      variableFormData: [],
      variableDefinitions: [],
      variableQueryParam: '',
      targets: { assets: [], nodes: [] },
      inheritedIds: new Set(),
      lastRun: null
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['perms']),
    xterm() {
      return this.$refs.xterm.xterm
    },
    isRunning() {
      return this.executionInfo.status.value === 'running'
    }
  },
  watch: {
    command(iNew, iOld) {
      if (iNew === '') {
        this.variableFormData = []
        this.variableDefinitions = []
      }
    }
  },
  mounted() {
    this.enableWS()
    this.initData()
  },
  beforeUnmount() {
    // 离开页面时关闭日志 WebSocket 并停止计时，避免回调访问已销毁的 xterm
    clearInterval(this.executionInfo.cancel)
    if (this.ws) {
      this.ws.onmessage = null
      this.ws.onerror = null
      this.ws.close()
      this.ws = null
    }
  },
  methods: {
    async initData() {
      this.recoverStatus()
    },
    handleSelectAssets(assets, nodes = [], inheritedIds = new Set()) {
      this.targets = { assets: [...assets], nodes }
      this.inheritedIds = inheritedIds
    },
    recoverStatus() {
      if (this.$route.query.taskId) {
        this.currentTaskId = this.$route.query.taskId
        getTaskDetail(this.currentTaskId).then((data) => {
          getJobTemplate(data.job_id).then((res) => {
            this.toolbar.left.runas.value = res.runas
            this.toolbar.left.runas.callback(res.runas)
            this.toolbar.left.runasPolicy.value = res.runas_policy.value
            this.toolbar.left.runasPolicy.callback(res.runas_policy.value)
            this.toolbar.left.language.value = res.module.value
            this.toolbar.left.language.callback(res.module.value)
            this.toolbar.fold.timeout.value = res.timeout
            this.toolbar.fold.timeout.callback(res.timeout)
            this.command = res.args
            this.executionInfo.status = data['status']
            this.executionInfo.summary = data['summary']
            this.executionInfo.timeCost = data['time_cost']
            this.setCostTimeInterval()
            this.writeExecutionOutput()
          })
        })
      }
    },
    onSelectAdhoc(adhoc) {
      // The quick job copies the template's definitions so its values are checked and
      // secrets masked like in saved jobs. Secret defaults stay with the template.
      this.variableDefinitions = (adhoc?.variable || []).map(copyTemplateVariable)
      this.variableFormData = (adhoc?.variable || []).map((data) =>
        data.form_data?.write_only ? { ...data.form_data, has_default: false } : data.form_data
      )
      this.variableQueryParam = 'script=' + adhoc.id
      this.command = adhoc.args
      // Run it with the script's module too.
      const module = adhoc.module?.value ?? adhoc.module
      if (module) {
        this.toolbar.left.language.value = module
        this.toolbar.left.language.callback(module)
      }
      this.loadedScript = scriptSource(adhoc)
    },
    canSaveScript() {
      const workspaces = this.$store.getters['opsWorkspace/workspaces']
      return (
        (this.$hasPerm('ops.add_script') && copyTargets(workspaces).length > 0) ||
        this.$hasPerm('ops.change_script')
      )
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
              setTimeout(() => {
                this.getTaskStatus()
              }, 500)
              break
          }
        }
      }
    },
    getTaskStatus() {
      getTaskDetail(this.currentTaskId).then((data) => {
        this.executionInfo.status = data['status']
        this.executionInfo.summary = data['summary']
        this.setBtn()
      })
    },
    wrapperError(msg) {
      return `\r\n${msg}\r\n`
    },
    writeExecutionOutput() {
      let msg = this.$t('CommandOutputWait')
      this.xterm.write(`${msg}\r\n`)
      msg = JSON.stringify({ task: this.currentTaskId })
      this.ws.send(msg)
    },
    setCostTimeInterval() {
      this.toolbar.left.run.icon = 'fa fa-spinner fa-spin'
      this.toolbar.left.run.isVisible = true
      this.executionInfo.cancel = setInterval(() => {
        this.executionInfo.timeCost += 1
      }, 1000)
    },

    prepareRun({ assets, nodes }) {
      return {
        request: {
          assets,
          nodes,
          module: this.module,
          runas: this.runas,
          runas_policy: this.runasPolicy
        },
        job: {
          args: this.command,
          timeout: this.timeout,
          chdir: this.chdir || undefined,
          run_options: cleanRunOptions(this.runOptions, 'adhoc'),
          parameters: cloneDeep(this.parameters),
          ...(this.variableDefinitions.length ? { variable: this.variableDefinitions } : {})
        }
      }
    },
    async classify(run) {
      let { request } = run
      const previous = this.lastRun
      if (
        !request.nodes.length &&
        request.assets === previous?.request.assets &&
        isEqual(request, previous.request) &&
        !previous.classified.error.length
      ) {
        if (!previous.recheck) {
          run.classified = previous.classified
          return previous.assets
        }
        // A retry must recheck the confirmed subset, not expand it to the sidebar selection.
        request = { ...request, assets: previous.assets }
      }

      // Compare membership, including manual picks, even if the count hasn't changed.
      const expected = new Set(request.nodes.length ? this.inheritedIds : [])
      for (const id of request.assets) expected.add(id)
      const data = await this.$axios.post('/api/v1/ops/classified-hosts/', request)
      run.classified = data
      const selected = []
      let added = 0
      for (const { id } of data.runnable) {
        if (expected.delete(id)) selected.push(id)
        else added++
      }
      for (const { id } of data.error) {
        if (!expected.delete(id)) added++
      }
      const removed = expected.size
      if (data.error.length || added || removed) {
        const changes = added || removed ? { added, removed } : null
        this.confirmation = { request, job: run.job, classified: data, assets: selected, changes }
        return
      }
      return selected
    },
    async execute(confirmedIds) {
      const button = this.toolbar.left.run
      if (button.disabled || this.isRunning) return
      if (Boolean(this.confirmation) !== Boolean(confirmedIds)) return
      const run = this.confirmation || this.prepareRun(this.targets)
      if (confirmedIds?.length === 0 || (!run.request.assets.length && !run.request.nodes.length)) {
        return this.$message.error(this.$tc('RequiredAssetOrNode'))
      }
      if (!run.job.args) return this.$message.error(this.$tc('RequiredContent'))
      if (!run.request.runas) return this.$message.error(this.$tc('RequiredRunas'))

      button.disabled = true
      try {
        if (run.recheck) {
          run.request = { ...run.request, assets: confirmedIds, nodes: [] }
          confirmedIds = null
        }
        const ids = confirmedIds || (await this.classify(run))
        if (!ids) return
        // Freeze this execution's targets. Core would otherwise expand the nodes again.
        const res = await createJobTemplate({
          ...run.request,
          ...run.job,
          assets: ids,
          nodes: [],
          instant: true,
          is_periodic: false
        })
        this.lastRun = { request: run.request, classified: run.classified, assets: ids }
        this.executionInfo.timeCost = 0
        this.executionInfo.summary = null
        this.executionInfo.status = { value: 'running', label: this.$t('Running') }
        this.currentTaskId = res.task_id
        this.xtermConfig = { taskId: this.currentTaskId, type: 'shortcut_cmd' }
        this.setCostTimeInterval()
        this.writeExecutionOutput()
        this.setBtn()
      } catch (error) {
        if (this.lastRun && run.classified === this.lastRun.classified) this.lastRun.recheck = true
        if (!error.response) this.$message.error(error.message || this.$t('Failed'))
      } finally {
        button.disabled = this.$store.getters.currentOrgIsRoot || !this.perms.quickRun
      }
    },
    viewConfirmRunAssets() {
      if (!this.lastRun || this.toolbar.left.run.disabled) return
      const run = this.prepareRun(this.lastRun.request)
      this.confirmation = {
        ...this.lastRun,
        ...run,
        recheck: this.lastRun.recheck || !isEqual(run.request, this.lastRun.request)
      }
    },
    stop() {
      stopJob({ task_id: this.currentTaskId })
        .then(() => {
          this.xterm.write(
            '\x1b[31m' +
              this.$tc('StopLogOutput').replace('currentTaskId', this.currentTaskId) +
              '\x1b[0m'
          )
          this.xterm.write(this.wrapperError(''))
          this.getTaskStatus()
        })
        .catch((e) => {
          this.$log.error(e)
        })
        .finally(() => {
          this.setBtn()
        })
    },
    setBtn() {
      if (!this.isRunning) {
        clearInterval(this.executionInfo.cancel)
        this.toolbar.left.run.icon = 'fa fa-solid fa-play'
      }
      this.toolbar.left.run.isVisible = this.isRunning
      this.toolbar.left.stop.isVisible = !this.isRunning
    },
    onSubmitVariable(parameters) {
      this.parameters = parameters
      this.showSetVariableDialog = false
      this.execute()
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-quick-run-pane {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  gap: var(--page-section-gap, 8px);
  min-height: 100%;
}

.quick-run-blocked {
  flex: none;
  margin-bottom: 12px;
}

.job-container {
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 16px;

  .select-assets {
    flex: 0 0 24%;
    min-width: 240px;
  }

  .transition-box {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    gap: 16px;

    // 编辑器区套一层白色面板，避免直接露出内容区灰底（AppMain #f3f3f4）
    :deep(.code-editor) {
      padding: 14px 16px;
      background: var(--panel-background-color);
      border: 1px solid var(--color-border);
      border-radius: 4px;
    }

    .xterm-container {
      flex: 1;
      min-height: 240px;
      overflow: hidden;
      border: 1px solid var(--color-border);
      border-radius: 4px;

      & > div {
        height: 100%;

        & :deep(.xterm) {
          height: 100%;
          overflow-y: hidden;
        }
      }
    }
  }
}

@media (max-width: 767px) {
  .job-container {
    flex: none;
    flex-direction: column;
    gap: 12px;

    .select-assets {
      flex: none;
      min-width: 0;
      height: 170px;
    }

    .transition-box {
      flex: none;
      gap: 12px;
    }

    .xterm-container {
      flex: none;
      height: 280px;
    }
  }
}
</style>
