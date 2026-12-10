<template>
  <Page>
    <ConfirmRunAssetsDialog
      v-model:visible="showConfirmRunAssetsDialog"
      :is-running="running"
      :assets="classifiedAssets"
      @submit="onConfirmRunAsset"
    />
    <div class="transfer-workspace">
      <SelectJobAssetDialog
        class="target-picker"
        base-url="/api/v1/perms/users/self/assets/?category__in!=database,web"
        :default-page-size="50"
        :disabled="running"
        sidebar
        @change="handleSelectAssets"
      />
      <section class="transfer-card">
        <h2>
          <el-icon><Setting /></el-icon>{{ $t('Configuration') }}
        </h2>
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
      <section class="transfer-card file-uploader">
        <div class="file-heading">
          <h2>
            <el-icon><FolderOpened /></el-icon>{{ $t('SelectFile')
            }}<span class="count">{{ uploadFileList.length }}</span>
          </h2>
          <el-button v-if="uploadFileList.length && !running" link @click="clearAllFiles">{{
            $t('ClearSelection')
          }}</el-button>
        </div>
        <div class="uploader-body">
          <el-upload
            v-if="ready"
            ref="upload"
            v-model:file-list="uploadFileList"
            :auto-upload="false"
            :disabled="running"
            :on-change="onFileChange"
            action=""
            drag
            multiple
          >
            <el-icon class="uploader-icon"><Upload /></el-icon>
            <div class="el-upload__text">{{ $t('DragUploadFileInfo') }}</div>
            <div class="uploader-limit">
              {{ $t('UploadFileLthHelpText', { limit: sizeLimitMb }) }}
            </div>
            <template #file="{ file }">
              <div class="file-row" :class="{ duplicate: file.isSame }">
                <el-icon><Document /></el-icon
                ><span class="filename" :title="file.name">{{ file.name }}</span>
                <span class="file-size">{{ formatFileSize(file.size) }}</span>
                <el-button
                  v-if="!running"
                  link
                  :aria-label="$t('Remove') + ' ' + file.name"
                  @click="removeFile(file)"
                  ><el-icon><Close /></el-icon
                ></el-button>
              </div>
            </template>
          </el-upload>
        </div>

        <template v-if="showProgress">
          <el-progress :percentage="progressLength" />
          <div class="status-info">
            <span class="left">{{ speedText }}</span>
            <span class="right">{{ loadedSize }} / {{ totalSize }}</span>
          </div>
        </template>
        <div class="transfer-actions">
          <span v-if="transferCancelled" role="status">{{ $t('OperationCanceled') }}</span>
          <el-button
            :type="running ? 'danger' : 'primary'"
            :loading="stopping"
            :disabled="!running && ($store.getters.currentOrgIsRoot || !$hasPerm('ops.add_job'))"
            @click="running ? stopTransfer() : execute()"
          >
            <el-icon v-if="!stopping"
              ><component :is="running ? 'VideoPause' : 'Upload'"
            /></el-icon>
            {{ running ? $t('Stop') : $t('Transfer') }}
          </el-button>
        </div>
      </section>

      <IBox
        v-show="running || executionInfo.status || transferCancelled"
        title="Result"
        class="output-box"
      >
        <template #header>
          <div class="output-header">
            <strong>{{ $t('Result') }}</strong>
            <span v-if="transferCancelled">{{ $t('OperationCanceled') }}</span>
            <span v-else-if="running">{{ $t('Running') }}</span>
            <span v-else-if="executionInfo.status">{{ $t(statusLabel) }}</span>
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

export default {
  name: 'FileTransfer',
  components: {
    ConfirmRunAssetsDialog,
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
    statusLabel() {
      return (
        { failed: 'Failed', timeout: 'Timeout', success: 'Success', running: 'Running' }[
          this.executionInfo.status
        ] || 'Unknown'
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
        { label: 'Failed', tone: 'status_danger', rows: rows(Object.entries(failed)) },
        { label: 'Skip', tone: 'status_warning', rows: rows(skipped) },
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
.transfer-workspace {
  display: grid;
  gap: 16px;
  flex: 1 0 0px;
  min-height: 0;
  grid-template-rows: auto auto minmax(145px, 1fr);
  grid-template-columns: clamp(240px, 25%, 320px) minmax(0, 1fr);
  color: var(--el-text-color-primary);
}
.transfer-card {
  min-width: 0;
  padding: 20px 24px;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
}
h2,
.file-heading,
.file-row,
.transfer-actions,
.status-info {
  display: flex;
  align-items: center;
  gap: 8px;
}
h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
h2 > .el-icon,
.uploader-icon {
  color: var(--el-color-primary);
}
.file-heading,
.status-info {
  justify-content: space-between;
}
.transfer-workspace > .target-picker {
  grid-row: 1 / span 3;
  height: auto;
  min-width: 0;
}
.output-box {
  min-width: 0;
}
@media (max-width: 760px) {
  .transfer-workspace {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto auto minmax(145px, 1fr);
  }
  .transfer-workspace > .target-picker {
    grid-row: auto;
  }
}
.count {
  display: inline-block;
  min-width: 22px;
  text-align: center;
  margin-inline-start: 6px;
  padding: 1px 5px;
  border-radius: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color);
}
.filename {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fields {
  display: grid;
  grid-template-columns: 1fr 1fr 1.4fr;
  gap: 16px;
  margin-top: 14px;
}
.fields > div {
  min-width: 0;
}
.fields label {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  font-weight: 500;
}
.fields label .el-icon,
.file-size,
.uploader-limit {
  color: var(--el-text-color-secondary);
}
.required,
.duplicate,
.status_danger {
  color: var(--el-color-danger);
}
.fields :deep(.el-input) {
  --el-input-height: 30px;
}
.fields :deep(.el-select__wrapper) {
  min-height: 30px;
  padding-block: 0;
}
.fields :deep(.el-autocomplete) {
  width: 100%;
}
.uploader-body {
  margin-top: 16px;
}
.uploader-body :deep(.el-upload),
.uploader-body :deep(.el-upload-dragger) {
  width: 100%;
}
.uploader-body :deep(.el-upload-dragger) {
  padding: 18px;
  background: var(--el-fill-color-lighter);
}
.uploader-icon {
  font-size: 26px;
  margin-bottom: 6px;
}
.uploader-limit {
  font-size: 12px;
  margin-top: 4px;
}
.uploader-body :deep(.el-upload-list:empty) {
  display: none;
}
.uploader-body :deep(.el-upload-list) {
  max-height: 190px;
  overflow: auto;
}
.file-row {
  padding: 4px 8px;
}
.file-size {
  margin-inline-start: auto;
  white-space: nowrap;
}
.transfer-actions {
  justify-content: flex-end;
  margin-top: 16px;
}
.el-button .el-icon {
  margin-inline-end: 4px;
}
.status_success {
  color: var(--el-color-success);
}
.status_warning {
  color: var(--el-color-warning);
}
@media (max-width: 900px) {
  .fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .directory {
    grid-column: 1 / -1;
  }
}
@media (max-width: 600px) {
  .transfer-card {
    padding: 16px;
  }
  .fields {
    grid-template-columns: 1fr;
  }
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
.output-box {
  .output-header {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;

    .output-toolbar {
      margin-inline-start: auto;
    }

    .output-title {
      font-weight: 500;
    }

    .output-summary {
      display: inline-flex;
      gap: 16px;
      font-weight: normal;
    }
  }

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
</style>
