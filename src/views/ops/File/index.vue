<template>
  <Page>
    <template #headingRightSide>
      <WorkspaceSwitcher :disabled="running" />
    </template>
    <ConfirmRunAssetsDialog
      v-model:visible="showConfirmRunAssetsDialog"
      :is-running="running"
      :assets="classifiedAssets"
      @submit="onConfirmRunAsset"
    />
    <el-alert
      v-if="!workspacePerms.quickRun"
      class="transfer-blocked"
      type="warning"
      :closable="false"
      :title="$t('OpsWorkspace.QuickRunNotAllowed')"
      show-icon
    />
    <div class="transfer-workspace">
      <div v-if="!workspaceLoaded" v-loading="true" class="target-picker" />
      <!-- Team workspaces upload to assets of their pool granted for file upload. -->
      <WorkspacePoolAssetPicker
        v-else-if="workspacePerms.isTeam"
        :key="workspaceVersion"
        class="target-picker"
        action="upload"
        :disabled="running"
        @change="(assets) => handleSelectAssets(assets)"
      />
      <SelectJobAssetDialog
        v-else
        :key="workspaceVersion"
        class="target-picker"
        base-url="/api/v1/perms/users/self/assets/?category__in!=database,web"
        :default-page-size="50"
        :disabled="running"
        sidebar
        @change="handleSelectAssets"
      />
      <div class="transfer-main">
        <section class="transfer-card config-card">
          <div class="fields">
            <div>
              <label for="transfer-account"
                >{{ $t('Account') }} <span class="required">*</span></label
              >
              <el-autocomplete
                id="transfer-account"
                v-model="runas"
                :disabled="running"
                :fetch-suggestions="runAsInput.el.query"
                :placeholder="runAsInput.placeholder"
              />
            </div>
            <div>
              <label for="transfer-policy"
                >{{ $t('RunasPolicy') }}
                <el-tooltip :content="$t('RunasPolicyHelpText')" placement="top">
                  <el-icon tabindex="0" :aria-label="$t('RunasPolicyHelpText')"
                    ><InfoFilled
                  /></el-icon>
                </el-tooltip>
              </label>
              <el-select id="transfer-policy" v-model="runasPolicy" :disabled="running">
                <el-option
                  v-for="option in runasPolicyOptions"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </div>
            <div class="directory">
              <label for="transfer-path">{{ $t('TicketTransferTargetDirectory') }}</label>
              <el-input
                id="transfer-path"
                v-model="dstPath"
                :disabled="running"
                :placeholder="$t('EnterUploadPath')"
              >
                <template #prepend>/tmp/</template>
              </el-input>
            </div>
          </div>
        </section>

        <section
          class="transfer-card file-uploader"
          :class="{ 'has-files': uploadFileList.length }"
        >
          <div class="file-heading">
            <h2>
              {{ $t('SelectFile') }}<span class="count">{{ uploadFileList.length }}</span>
              <span v-if="uploadFileList.length" class="total-size">{{ totalFileSizeText }}</span>
            </h2>
            <el-button v-if="uploadFileList.length && !running" link @click="clearAllFiles">{{
              $t('ClearSelection')
            }}</el-button>
          </div>
          <el-upload
            v-if="ready"
            ref="upload"
            v-model:file-list="uploadFileList"
            class="uploader-body"
            :auto-upload="false"
            :disabled="running"
            :on-change="onFileChange"
            action=""
            drag
            multiple
          >
            <div v-if="uploadFileList.length" class="dropzone-compact">
              <el-icon><Plus /></el-icon>
              <span>{{ $t('DragUploadFileInfo') }}</span>
              <span class="uploader-limit">{{
                $t('UploadFileLthHelpText', { limit: sizeLimitMb })
              }}</span>
            </div>
            <template v-else>
              <el-icon class="uploader-icon"><Upload /></el-icon>
              <div class="el-upload__text">{{ $t('DragUploadFileInfo') }}</div>
              <div class="uploader-limit">
                {{ $t('UploadFileLthHelpText', { limit: sizeLimitMb }) }}
              </div>
            </template>
            <template #file="{ file }">
              <div class="file-row" :class="{ duplicate: file.isSame, oversize: isOversize(file) }">
                <el-icon><Document /></el-icon
                ><span class="filename" :title="file.name">{{ file.name }}</span>
                <el-tag v-if="file.isSame" type="danger" size="small" disable-transitions>{{
                  $t('DuplicateFileExists').split(/[,，]/)[0]
                }}</el-tag>
                <el-tag
                  v-else-if="isOversize(file)"
                  type="danger"
                  size="small"
                  disable-transitions
                  >{{ $t('FileSizeExceedsLimit') }}</el-tag
                >
                <span class="file-size">{{ formatFileSize(file.size) }}</span>
                <el-button
                  v-if="!running"
                  link
                  class="file-remove"
                  :aria-label="$t('Remove') + ' ' + file.name"
                  @click="removeFile(file)"
                  ><el-icon><Close /></el-icon
                ></el-button>
              </div>
            </template>
          </el-upload>
        </section>

        <IBox
          v-show="running || executionInfo.status || transferCancelled"
          title="Result"
          class="output-box"
        >
          <template #header>
            <div class="output-header">
              <strong>{{ $t('Result') }}</strong>
              <span v-if="transferCancelled" class="status-pill">{{
                $t('OperationCanceled')
              }}</span>
              <span v-else-if="running" class="status-pill is-running">{{ $t('Running') }}</span>
              <template v-else-if="executionInfo.status">
                <span
                  v-for="group in resultGroups"
                  :key="group.label"
                  class="status-pill"
                  :class="group.tone"
                  >{{ $t(group.label) }} {{ group.rows.length }}</span
                >
                <span v-if="!resultGroups.length" class="status-pill">{{ $t(statusLabel) }}</span>
              </template>
              <el-button
                v-if="hasFailure"
                link
                type="primary"
                :aria-expanded="showLog"
                @click="showLog = !showLog"
                >{{ $t('Log') }}</el-button
              >
              <div v-show="showLog" :ref="setOutputToolbar" class="output-toolbar" />
            </div>
          </template>
          <div v-if="!showLog" class="result-list">
            <p v-if="resultError" class="status_danger">{{ resultError }}</p>
            <details
              v-for="group in resultGroups"
              :key="group.label"
              :open="group.label === 'Failed'"
            >
              <summary :class="group.tone">{{ $t(group.label) }} ({{ group.rows.length }})</summary>
              <div v-for="row in group.rows" :key="row.host" class="result-row">
                <strong>{{ row.host }}</strong
                ><span v-if="row.reason">{{ row.reason }}</span>
              </div>
            </details>
          </div>
          <div v-show="showLog" class="output">
            <Term
              ref="xterm"
              fit-on-resize
              :toolbar-target="outputToolbar"
              :show-tool-bar="true"
              :xterm-config="xtermConfig"
            />
          </div>
        </IBox>

        <footer class="transfer-card action-bar">
          <div v-if="showProgress" class="upload-progress" role="status">
            <div class="status-info">
              <span>{{ $t('Uploading') }} {{ progressLength }}%</span>
              <span>{{ speedText }} · {{ loadedSize }} / {{ totalSize }}</span>
            </div>
            <el-progress :percentage="progressLength" :show-text="false" :stroke-width="6" />
          </div>
          <div v-else-if="running" class="action-summary" role="status">
            {{ $t('Running') }} · {{ executionInfo.timeCost }}s
          </div>
          <div v-else class="action-summary">
            <span v-if="transferCancelled" role="status">{{ $t('OperationCanceled') }}</span>
            <span v-else-if="blockingReason" class="hint">{{ blockingReason }}</span>
            <span v-else :title="transferSummary">{{ transferSummary }}</span>
          </div>
          <el-button
            :type="running ? 'danger' : 'primary'"
            size="default"
            :loading="stopping"
            :disabled="
              !running &&
              (!!blockingReason ||
                $store.getters.currentOrgIsRoot ||
                !$hasPerm('ops.add_job') ||
                !workspacePerms.quickRun)
            "
            @click="running ? stopTransfer() : execute()"
          >
            <el-icon v-if="!stopping"
              ><component :is="running ? 'VideoPause' : 'Upload'"
            /></el-icon>
            {{ running ? $t('Stop') : $t('Transfer') }}
          </el-button>
        </footer>
      </div>
    </div>
  </Page>
</template>

<script>
import Term from '@/components/Widgets/Term'
import Page from '@/layout/components/Page'
import IBox from '@/components/Common/IBox/index.vue'
import { createJob, getTaskDetail, JobUploadFile, cancelFileUpload } from '@/api/ops'
import { formatFileSize } from '@/utils/common/index'
import store from '@/store'
import SelectJobAssetDialog from '@/views/ops/Adhoc/components/SelectJobAssetDialog.vue'
import ConfirmRunAssetsDialog from '@/views/ops/Adhoc/components/ConfirmRunAssetsDialog.vue'
import WorkspacePoolAssetPicker from '@/views/ops/Workspace/components/WorkspacePoolAssetPicker.vue'
import WorkspaceSwitcher from '@/views/ops/Workspace/components/WorkspaceSwitcher.vue'
import * as _ from 'lodash-es'

export default {
  name: 'FileTransfer',
  components: {
    ConfirmRunAssetsDialog,
    WorkspacePoolAssetPicker,
    WorkspaceSwitcher,
    SelectJobAssetDialog,
    Page,
    IBox,
    Term
  },
  data() {
    return {
      ready: true,
      outputToolbar: null,
      running: false,
      stopping: false,
      transferCancelled: false,
      currentJobId: '',
      uploadController: null,
      currentStatus: '',
      currentTaskId: '',
      executionInfo: {
        status: '',
        timeCost: 0,
        cancel: 0
      },
      xtermConfig: {},
      runas: '',
      runasPolicy: 'skip',
      runasPolicyOptions: [
        { label: this.$tc('Skip'), value: 'skip' },
        { label: this.$tc('PrivilegedFirst'), value: 'privileged_first' },
        { label: this.$tc('PrivilegedOnly'), value: 'privileged_only' }
      ],
      dstPath: '',
      runAsInput: {
        placeholder: this.$tc('EnterRunUser'),
        el: {
          query: (query, cb) => {
            const { hosts, nodes } = this.getSelectedNodesAndHosts()
            cb([]) // 先返回空，避免输入时出现下拉闪烁
            this.$axios
              .post('/api/v1/ops/username-hints/', {
                nodes: nodes,
                assets: hosts,
                query: query,
                action: 'upload'
              })
              .then((data) => {
                const ns = data.map((item) => {
                  return { value: item.username }
                })
                cb(ns)
              })
          }
        }
      },
      progressLength: 0,
      showProgress: false,
      uploadFileList: [],
      sizeLimitMb: store.getters.publicSettings['FILE_UPLOAD_SIZE_LIMIT_MB'],
      resultGroups: [],
      resultError: '',
      showLog: false,
      speedText: '',
      loadedSize: '',
      totalSize: '',
      selectHosts: [],
      showConfirmRunAssetsDialog: false,
      classifiedAssets: {
        error: [],
        runnable: []
      }
    }
  },
  computed: {
    // File transfer creates job center upload jobs in the selected workspace.
    workspacePerms() {
      return this.$store.getters['opsWorkspace/perms']
    },
    workspaceLoaded() {
      return this.$store.getters['opsWorkspace/loaded']
    },
    workspaceVersion() {
      return this.$store.getters['opsWorkspace/version']
    },
    statusLabel() {
      return (
        {
          failed: 'Failed',
          timeout: 'Timeout',
          success: 'Success',
          running: 'Running'
        }[this.executionInfo.status] || 'Unknown'
      )
    },
    hasFailure() {
      return (
        this.resultError ||
        ['failed', 'timeout'].includes(this.executionInfo.status) ||
        this.resultGroups.some((group) => group.label === 'Failed')
      )
    },
    xterm() {
      return this.$refs.xterm.xterm
    },
    totalFileSize() {
      return this.uploadFileList.reduce((sum, file) => sum + (file.size || 0), 0)
    },
    totalFileSizeText() {
      return formatFileSize(this.totalFileSize)
    },
    targetPath() {
      return '/tmp/' + (this.dstPath || '').replace(/^\/+/, '')
    },
    blockingReason() {
      if (!this.selectHosts.length) return this.$t('RequiredAssetOrNode')
      if (!this.uploadFileList.length) return this.$t('RequiredUploadFile').replace(/[!！]$/, '')
      if (!this.runas) return this.$t('RequiredRunas')
      if (this.uploadFileList.some((file) => file.isSame)) return this.$t('DuplicateFileExists')
      if (this.uploadFileList.some((file) => this.isOversize(file))) {
        return this.$t('FileSizeExceedsLimit')
      }
      return ''
    },
    transferSummary() {
      return this.$t('FileTransferSummary', {
        files: this.uploadFileList.length,
        size: this.totalFileSizeText,
        assets: this.selectHosts.length,
        account: this.runas,
        path: this.targetPath
      })
    }
  },
  watch: {
    workspaceVersion() {
      // Targets and accounts of the previous workspace do not apply to the new one.
      this.selectHosts = []
      this.runas = ''
    }
  },
  mounted() {
    this.enableWS()
  },
  beforeUnmount() {
    this.currentTaskId = ''
    clearTimeout(this.statusTimer)
    clearInterval(this.executionInfo.cancel)
    this.ws?.close()
  },
  methods: {
    setOutputToolbar(element) {
      this.outputToolbar = element
    },
    formatFileSize,
    enableWS() {
      const scheme = document.location.protocol === 'https:' ? 'wss' : 'ws'
      const port = document.location.port ? ':' + document.location.port : ''
      const url = '/ws/ops/tasks/log/'
      const wsURL = scheme + '://' + document.location.hostname + port + url
      this.ws = new WebSocket(wsURL)
      this.ws.onerror = (e) => {
        this.xterm.write(this.wrapperError('Connect websocket server error'))
      }
      this.ws.onclose = () => {
        if (this.currentTaskId && this.running && !this.stopping) this.scheduleTaskStatus()
      }
      this.setWsCallback()
    },
    setWsCallback() {
      this.ws.onmessage = (e) => {
        if (this.stopping || this.transferCancelled) return
        const data = JSON.parse(e.data)
        if (Object.prototype.hasOwnProperty.call(data, 'message')) {
          let message = data.message
          message = message.replace(/Task ops\.tasks\.run_ops_job_execution.*/, '')
          this.xterm.write(message)
        }
        if (data?.event === 'end') this.scheduleTaskStatus(500)
      }
    },
    scheduleTaskStatus(delay = 2000) {
      const taskId = this.currentTaskId
      clearTimeout(this.statusTimer)
      this.statusTimer = setTimeout(() => {
        if (taskId && taskId === this.currentTaskId && !this.stopping && !this.transferCancelled) {
          this.getTaskStatus()
        }
      }, delay)
    },
    taskStatusStat(summary) {
      const failed = { ...summary.dark, ...summary.failures }
      const succeeded = new Set(summary.ok || [])
      const skipped = new Map(Object.entries(summary.excludes || {}))
      for (const host of summary.skipped || []) {
        if (!succeeded.has(host) && !skipped.has(host)) skipped.set(host, '')
      }
      for (const host of Object.keys(failed)) {
        succeeded.delete(host)
        skipped.delete(host)
      }
      for (const host of skipped.keys()) succeeded.delete(host)
      const rows = (entries) => Array.from(entries, ([host, reason]) => ({ host, reason }))
      this.resultGroups = [
        {
          label: 'Failed',
          tone: 'status_danger',
          rows: rows(Object.entries(failed))
        },
        { label: 'Skipped', tone: 'status_warning', rows: rows(skipped) },
        {
          label: 'Success',
          tone: 'status_success',
          rows: Array.from(succeeded, (host) => ({ host }))
        }
      ].filter((group) => group.rows.length)
      this.resultError = summary.error || ''
    },
    async getTaskStatus() {
      const taskId = this.currentTaskId
      try {
        const data = await getTaskDetail(taskId)
        if (taskId !== this.currentTaskId || this.stopping || this.transferCancelled) return
        this.executionInfo.status = data.status?.value || data.status
        if (this.executionInfo.status === 'running') {
          this.scheduleTaskStatus()
          return
        }
        this.taskStatusStat(data.summary || {})
        this.execute_stop()
      } catch (error) {
        if (taskId !== this.currentTaskId || this.stopping || this.transferCancelled) return
        this.execute_stop()
        this.executionInfo.status = 'unknown'
        this.resultError = error.message || this.$t('SystemError')
      }
    },
    wrapperError(msg) {
      return `\r\n${msg}\r\n`
    },
    writeExecutionOutput() {
      let msg = this.$t('Pending')
      this.xterm.write(msg)
      msg = JSON.stringify({ task: this.currentTaskId })
      if (this.ws.readyState === WebSocket.OPEN) this.ws.send(msg)
      else this.scheduleTaskStatus()
    },
    setButtonLoading() {
      this.running = true
    },
    resetButtonState() {
      this.running = false
    },
    setCostTimeInterval() {
      this.setButtonLoading()
      this.executionInfo.cancel = setInterval(() => {
        this.executionInfo.timeCost += 1
      }, 1000)
    },
    getSelectedNodesAndHosts() {
      const hosts = this.selectHosts
      const nodes = []
      return { hosts, nodes }
    },
    truncateFileName(fullName) {
      const maxLength = 130 // 显示的最大字符数
      if (fullName.length <= maxLength) {
        return fullName
      }
      const firstPart = fullName.slice(0, maxLength / 2)
      const secondPart = fullName.slice(-maxLength / 2)
      return firstPart + '...' + secondPart
    },
    handleSameFile(fileList) {
      const filenameList = fileList.map((file) => file.name)
      const filenameCount = _.countBy(filenameList)
      for (const file of fileList) {
        file.isSame = filenameCount[file.name] > 1
      }
    },
    isOversize(file) {
      return file.size / 1024 / 1024 > this.sizeLimitMb
    },
    isFileExceedsLimit(file) {
      const isGtLimit = file.size / 1024 / 1024 > this.sizeLimitMb
      if (isGtLimit) {
        this.$message.error(this.$tc('FileSizeExceedsLimit'))
      }
      return isGtLimit
    },
    onFileChange(file, fileList) {
      if (this.running) return
      file.name = this.truncateFileName(file.name)
      this.uploadFileList = fileList
      this.handleSameFile(fileList)
    },
    removeFile(file) {
      if (this.running) return
      this.uploadFileList.splice(this.uploadFileList.indexOf(file), 1)
      this.handleSameFile(this.uploadFileList)
    },
    formatSpeed(bps) {
      return `${this.formatFileSize(bps)}/s`
    },
    execute() {
      if (this.running) return
      const { hosts, nodes } = this.getSelectedNodesAndHosts()
      for (const file of this.uploadFileList) {
        if (file.isSame) {
          this.$message.error(this.$tc('DuplicateFileExists'))
          return
        }
        if (this.isFileExceedsLimit(file)) {
          return
        }
        if (file.name.length > 128) {
          this.$message.error(file.name + ' ' + this.$tc('FileNameTooLong'))
          return
        }
      }
      if (this.uploadFileList.length === 0) {
        this.$message.error(this.$tc('RequiredUploadFile'))
        return
      }
      if (hosts.length === 0 && nodes.length === 0) {
        this.$message.error(this.$tc('RequiredAssetOrNode'))
        return
      }
      if (!this.runas) {
        this.$message.error(this.$tc('RequiredRunas'))
        return
      }

      const payload = {
        assets: hosts,
        nodes: nodes,
        module: 'shell',
        type: 'upload_file',
        runas: this.runas,
        runas_policy: this.runasPolicy
      }
      this.$axios.post('/api/v1/ops/classified-hosts/', payload).then((data) => {
        this.classifiedAssets = data
        if (data.error.length === 0) {
          this.onConfirmRunAsset(hosts)
        } else {
          this.showConfirmRunAssetsDialog = true
        }
      })
    },
    async onConfirmRunAsset(assets) {
      if (this.running) return
      if (assets.length === 0) {
        this.$message.error(this.$tc('RequiredAssetOrNode'))
        return
      }

      this.showLog = false
      this.resultGroups = []
      this.resultError = ''
      this.$refs.xterm?.reset()
      this.setButtonLoading()
      this.stopping = false
      this.transferCancelled = false
      this.currentJobId = ''
      this.currentTaskId = ''
      this.executionInfo.status = ''
      this.showProgress = true
      this.progressLength = 0

      const data = {
        assets: assets,
        nodes: [],
        module: 'shell',
        args: JSON.stringify({ dst_path: this.dstPath }),
        type: 'upload_file',
        runas: this.runas,
        runas_policy: this.runasPolicy,
        instant: false,
        is_periodic: false,
        timeout: -1
      }
      let controller
      try {
        const job = await createJob(data)
        this.currentJobId = job.id
        if (this.stopping) {
          await this.cancelCurrentTransfer()
          return
        }
        this.executionInfo.timeCost = 0
        this.speedText = ''
        const form = new FormData()
        const start = Date.now()
        for (const file of this.uploadFileList) {
          form.append('files', file.raw)
        }
        form.append('job_id', job.id)
        controller = new AbortController()
        this.uploadController = controller
        const res = await JobUploadFile(form, {
          signal: controller.signal,
          onUploadProgress: (e) => {
            if (!e.total || this.stopping || this.uploadController !== controller) return
            const percent = Math.floor((e.loaded / e.total) * 100)
            this.progressLength = Math.min(percent, 100)
            this.loadedSize = formatFileSize(e.loaded)
            this.totalSize = formatFileSize(e.total)
            const elapsedSec = (Date.now() - start) / 1000
            if (elapsedSec > 0) {
              this.speedText = this.formatSpeed(e.loaded / elapsedSec)
            }
          }
        })
        if (this.stopping || this.uploadController !== controller) return
        this.uploadController = null
        this.executionInfo.status = 'running'
        this.currentTaskId = res.task_id
        this.xtermConfig = { taskId: this.currentTaskId, type: 'shortcut_cmd' }
        this.setCostTimeInterval()
        this.writeExecutionOutput()
      } catch (error) {
        if (
          !this.currentJobId ||
          (controller === this.uploadController && error.code !== 'ERR_CANCELED' && !this.stopping)
        ) {
          this.executionInfo.status = 'failed'
          this.resultError = error.message || this.$t('Failed')
          this.xterm.write(this.wrapperError(this.resultError))
          this.execute_stop()
        }
      }
    },
    async stopTransfer() {
      if (!this.running || this.stopping) return
      this.stopping = true
      this.uploadController?.abort()
      // A pending job creation must return its id before the server can confirm cancellation.
      if (this.currentJobId) await this.cancelCurrentTransfer()
    },
    async cancelCurrentTransfer() {
      try {
        const result = await cancelFileUpload(this.currentJobId)
        if (!result.cancelled) {
          this.currentTaskId = result.task_id
          this.execute_stop()
          this.getTaskStatus()
          return
        }
        this.transferCancelled = true
        this.executionInfo.status = ''
        this.xterm.write(this.wrapperError(this.$t('OperationCanceled')))
        this.execute_stop()
      } catch {
        this.stopping = false
      }
    },
    execute_stop() {
      clearTimeout(this.statusTimer)
      this.progressLength = 0
      this.showProgress = false
      this.stopping = false
      this.uploadController = null
      this.resetButtonState()
      clearInterval(this.executionInfo.cancel)
    },
    handleSelectAssets(assets) {
      this.selectHosts = assets
    },
    clearAllFiles() {
      if (this.running) return
      this.$refs.upload.clearFiles()
      this.uploadFileList = []
    }
  }
}
</script>

<style lang="scss" scoped>
.transfer-blocked {
  flex: none;
  margin-bottom: 12px;
}

.transfer-workspace {
  display: grid;
  gap: 16px;
  flex: 1 0 0px;
  min-height: 0;
  grid-template-columns: clamp(240px, 25%, 320px) minmax(0, 1fr);
  color: var(--el-text-color-primary);
}
.transfer-workspace > .target-picker {
  min-width: 0;
  min-height: 0;
}
.transfer-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}
.transfer-card {
  flex: none;
  min-width: 0;
  padding: 16px 20px;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
}
h2,
.file-heading,
.file-row,
.action-bar,
.status-info,
.dropzone-compact,
.output-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.file-heading,
.status-info {
  justify-content: space-between;
}
.count {
  min-width: 22px;
  text-align: center;
  padding: 1px 6px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: normal;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color);
}
.total-size,
.fields label .el-icon,
.file-size,
.uploader-limit,
.action-summary,
.status-info {
  color: var(--el-text-color-secondary);
}
.total-size {
  font-size: 12px;
  font-weight: normal;
  font-variant-numeric: tabular-nums;
}
.required,
.status_danger {
  color: var(--el-color-danger);
}
.status_success {
  color: var(--el-color-success);
}
.status_warning {
  color: var(--el-color-warning);
}

/* Configuration */
.fields {
  display: grid;
  grid-template-columns: 1fr 1fr 1.4fr;
  gap: 16px;
}
.fields > div {
  min-width: 0;
}
.fields label {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 500;
}
.fields :deep(.el-autocomplete) {
  width: 100%;
}
.fields :deep(.el-input) {
  --el-input-height: 32px;
}
.fields :deep(.el-select__wrapper) {
  min-height: 32px;
}

/* Files */
.file-uploader {
  flex: 1 1 0;
  min-height: 200px;
  display: flex;
  flex-direction: column;
}
.uploader-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}
.uploader-body :deep(.el-upload),
.uploader-body :deep(.el-upload-dragger) {
  width: 100%;
}
.uploader-body :deep(.el-upload) {
  flex: 1 1 auto;
  min-height: 40px;
}
.uploader-body :deep(.el-upload-dragger) {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: var(--el-fill-color-lighter);
}
.uploader-icon {
  font-size: 28px;
  margin-bottom: 8px;
  color: var(--el-color-primary);
}
.uploader-limit {
  font-size: 12px;
  margin-top: 4px;
}
.has-files .uploader-body :deep(.el-upload-dragger) {
  padding: 8px 12px;
  background: transparent;
}
.dropzone-compact {
  justify-content: center;
  font-size: 13px;
  color: var(--el-text-color-regular);

  .el-icon {
    color: var(--el-color-primary);
  }
  .uploader-limit {
    margin: 0 0 0 4px;
  }
}
.uploader-body :deep(.el-upload-list) {
  order: -1;
  flex: 0 1 auto;
  min-height: 0;
  margin: 0;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--el-border-radius-base);
}
.uploader-body :deep(.el-upload-list:empty) {
  display: none;
}
.uploader-body :deep(.el-upload-list__item) {
  margin: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}
.file-row {
  width: 100%;
  min-width: 0;
  padding: 6px 8px 6px 12px;
  font-size: 13px;

  > .el-icon {
    flex: none;
    color: var(--el-text-color-secondary);
  }
}
.file-row.duplicate,
.file-row.oversize {
  background: var(--el-color-danger-light-9);
}
.filename {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.file-size {
  margin-inline-start: auto;
  white-space: nowrap;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.file-remove {
  color: var(--el-text-color-secondary);
}
.file-remove:hover {
  color: var(--el-color-danger);
}

/* Action bar */
.action-bar {
  justify-content: space-between;
  gap: 16px;
  padding-block: 12px;
}
.action-summary,
.upload-progress {
  flex: 1;
  min-width: 0;
  font-size: 13px;
}
.action-summary > span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.action-summary .hint {
  color: var(--el-color-warning);
}
.status-info {
  margin-bottom: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.action-bar > .el-button {
  flex: none;
  min-width: 104px;
}
.el-button .el-icon {
  margin-inline-end: 4px;
}

/* Result */
.output-box {
  flex: 1 1 0;
  min-width: 0;
  min-height: 180px;
  display: flex;
  flex-direction: column;

  :deep(.el-card__body),
  .output,
  .output > :deep(div) {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .output :deep(#terminal) {
    min-height: 0;
    flex: 1;
    border: dashed 1px var(--color-border);
  }
}
.output-header {
  width: 100%;
  gap: 10px;

  .output-toolbar {
    margin-inline-start: auto;
  }
}
.status-pill {
  padding: 1px 8px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: normal;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
}
.status-pill.is-running {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.status-pill.status_danger {
  background: var(--el-color-danger-light-9);
}
.status-pill.status_success {
  background: var(--el-color-success-light-9);
}
.status-pill.status_warning {
  background: var(--el-color-warning-light-9);
}
.result-list {
  overflow: auto;
}
.result-list summary {
  cursor: pointer;
  padding: 6px 0;
}
.result-row {
  display: grid;
  gap: 4px;
  padding: 6px 16px;
  overflow-wrap: anywhere;
}
.result-row span {
  white-space: pre-wrap;
}

@media (max-width: 900px) {
  .fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .directory {
    grid-column: 1 / -1;
  }
}
@media (max-width: 760px) {
  .transfer-workspace {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .transfer-main {
    overflow: visible;
  }
}
@media (max-width: 600px) {
  .transfer-card {
    padding: 14px;
  }
  .fields {
    grid-template-columns: 1fr;
  }
  .dropzone-compact .uploader-limit {
    display: none;
  }
}
</style>
