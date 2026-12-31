<template>
  <div class="transfer-main">
    <ConfirmRunAssetsDialog
      v-if="confirmation"
      visible
      :is-running="running"
      :assets="confirmation.classified"
      :initial-selection="confirmation.assets"
      :changes="confirmation.changes"
      @update:visible="confirmation = null"
      @submit="onConfirmRunAsset"
    />
    <section class="transfer-card file-uploader" :class="{ 'has-files': uploadFileList.length }">
      <div class="directory">
        <label for="transfer-path">{{ $t('TicketTransferTargetDirectory') }}</label>
        <el-input
          id="transfer-path"
          v-model="dstPath"
          :disabled="busy"
          :placeholder="$t('EnterUploadPath')"
        >
          <template #prepend>/tmp/</template>
        </el-input>
      </div>
      <div class="file-heading">
        <h2>
          {{ $t('SelectFile') }}<span class="count">{{ uploadFileList.length }}</span>
          <span v-if="uploadFileList.length" class="total-size">{{ totalFileSizeText }}</span>
        </h2>
        <el-button v-if="uploadFileList.length && !busy" link @click="clearAllFiles">{{
          $t('ClearSelection')
        }}</el-button>
      </div>
      <el-upload
        ref="upload"
        v-model:file-list="uploadFileList"
        class="uploader-body"
        :auto-upload="false"
        :disabled="busy"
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
            <el-tag v-else-if="isOversize(file)" type="danger" size="small" disable-transitions>{{
              $t('FileSizeExceedsLimit')
            }}</el-tag>
            <span class="file-size">{{ formatFileSize(file.size) }}</span>
            <el-button
              v-if="!busy"
              link
              class="file-remove"
              :aria-label="$t('Remove') + ' ' + file.name"
              @click="removeFile(file)"
              ><el-icon><Close /></el-icon
            ></el-button>
          </div>
        </template>
      </el-upload>
      <RunActions
        upload
        :running="running"
        :checking="checking"
        :stopping="stopping"
        :disabled="
          matching ||
          !!blockingReason ||
          $store.getters.currentOrgIsRoot ||
          !$hasPerm('ops.add_jobtemplate') ||
          !workspacePerms.quickRun
        "
        @run="execute"
        @stop="stopTransfer"
      >
        <div v-if="showProgress" class="upload-progress">
          <div class="status-info">
            <span>{{ $t('Uploading') }} {{ progressLength }}%</span>
            <span>{{ speedText }} · {{ loadedSize }} / {{ totalSize }}</span>
          </div>
          <el-progress :percentage="progressLength" :show-text="false" :stroke-width="6" />
        </div>
        <div v-else-if="running" class="action-summary">
          {{ $t('Running') }} · {{ executionInfo.timeCost }}s
        </div>
        <div v-else class="action-summary">
          <span v-if="transferCancelled">{{ $t('OperationCanceled') }}</span>
          <span v-else-if="blockingReason">{{ blockingReason }}</span>
          <span v-else :title="transferSummary">{{ transferSummary }}</span>
        </div>
      </RunActions>
    </section>

    <IBox title="FileTransferResults" class="output-box">
      <template #header>
        <div class="output-header">
          <strong>{{ $t('FileTransferResults') }}</strong>
          <span v-if="transferCancelled" class="status-pill">{{ $t('OperationCanceled') }}</span>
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
        <details v-for="group in resultGroups" :key="group.label" :open="group.label === 'Failed'">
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
</template>

<script>
import RunActions from '../QuickRun/RunActions.vue'
import Term from '@/components/Widgets/Term'
import IBox from '@/components/Common/IBox/index.vue'
import { createJobTemplate, getTaskDetail, JobUploadFile, cancelFileUpload } from '@/api/ops'
import { formatFileSize } from '@/utils/common/index'
import store from '@/store'
import { checkTargets, confirmedTargets, quickRequest } from '../QuickRun/targets'
import ConfirmRunAssetsDialog from '@/views/ops/Adhoc/components/ConfirmRunAssetsDialog.vue'
import * as _ from 'lodash-es'

export default {
  name: 'FileTransfer',
  props: {
    targets: { type: Object, required: true },
    requestConfig: { type: Object, required: true },
    matching: Boolean,
    runas: String,
    runasPolicy: String,
    workspacePerms: { type: Object, required: true }
  },
  emits: ['busy'],
  components: {
    RunActions,
    ConfirmRunAssetsDialog,
    IBox,
    Term
  },
  data() {
    return {
      outputToolbar: null,
      running: false,
      stopping: false,
      transferCancelled: false,
      currentJobId: '',
      uploadController: null,
      currentTaskId: '',
      executionInfo: {
        status: '',
        timeCost: 0,
        cancel: 0
      },
      xtermConfig: {},
      checking: false,
      preflight: null,
      disposed: false,
      confirmation: null,
      dstPath: '',
      progressLength: 0,
      showProgress: false,
      uploadFileList: [],
      sizeLimitMb: store.getters.publicSettings['FILE_UPLOAD_SIZE_LIMIT_MB'],
      resultGroups: [],
      resultError: '',
      showLog: false,
      speedText: '',
      loadedSize: '',
      totalSize: ''
    }
  },
  watch: {
    busy(value) {
      this.$emit('busy', value)
    }
  },
  computed: {
    busy() {
      return this.running || this.checking || !!this.confirmation
    },
    targetCount() {
      return new Set([...this.targets.assets, ...this.targets.inheritedIds]).size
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
      if (!this.targetCount) {
        if (this.targets.inventorySubset) return this.$t('SelectAsset')
        if (!('inventoryId' in this.targets)) return this.$t('RequiredAssetOrNode')
        return this.targets.inventoryId
          ? this.$t('OpsInventory.NoHosts')
          : this.$t('ResourceSelectEmpty', { resource: this.$t('OpsInventory.Title') })
      }
      if (!this.uploadFileList.length) return this.$t('RequiredUploadFile').replace(/[!！]$/, '')
      if (this.targets.missingAccounts) return this.$t('OpsInventory.MissingExecutionAccount')
      if (!this.targets.accounts && !this.runas) return this.$t('RequiredRunas')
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
        assets: this.targetCount,
        account: this.targets.accounts ? this.$t('OpsInventory.Inherit') : this.runas,
        path: this.targetPath
      })
    }
  },
  mounted() {
    this.enableWS()
  },
  deactivated() {
    this.preflight?.abort()
    this.confirmation = null
  },
  beforeUnmount() {
    this.disposed = true
    this.preflight?.abort()
    this.currentTaskId = ''
    clearTimeout(this.statusTimer)
    clearInterval(this.executionInfo.cancel)
    if (this.ws) {
      this.ws.onmessage = null
      this.ws.onerror = null
      this.ws.close()
    }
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
        const data = await getTaskDetail(taskId, this.requestConfig)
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
      this.scheduleTaskStatus(5000)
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
    async execute() {
      if (this.busy) return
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
      if (!this.targetCount) {
        this.$message.error(this.$tc('RequiredAssetOrNode'))
        return
      }
      if (this.matching) return
      if (this.targets.missingAccounts) {
        this.$message.error(this.$t('OpsInventory.MissingExecutionAccount'))
        return
      }
      if (!this.targets.accounts && !this.runas) {
        this.$message.error(this.$tc('RequiredRunas'))
        return
      }

      this.checking = true
      const controller = new AbortController()
      this.preflight = controller
      try {
        const request = quickRequest(this.targets, this.runas, this.runasPolicy, 'shell', true)
        const result = await checkTargets(this.$axios, request, this.targets.inheritedIds, {
          ...this.requestConfig,
          signal: controller.signal
        })
        if (controller.signal.aborted) return
        this.preflight = null
        if (result.classified.required_error) {
          this.$message.error(result.classified.required_error)
          return
        }
        if (result.requiresReselection) {
          this.$message.error(this.$t('OpsInventory.ConfirmRequired'))
          return
        }
        if (result.classified.error.length || result.changes) {
          this.confirmation = { ...result, request }
        } else {
          await this.onConfirmRunAsset(result.assets, { ...result, request })
        }
      } catch (error) {
        if (!controller.signal.aborted) throw error
      } finally {
        this.preflight = null
        this.checking = false
      }
    },
    async onConfirmRunAsset(assets, run = this.confirmation) {
      if (!run || this.running || this.disposed) return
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
        ...confirmedTargets(run.request, assets, run.classified),
        args: JSON.stringify({ dst_path: this.dstPath }),
        instant: false,
        is_periodic: false,
        timeout: -1
      }
      let controller
      try {
        const job = await createJobTemplate(data, this.requestConfig)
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
          ...this.requestConfig,
          signal: controller.signal,
          onUploadProgress: (e) => {
            if (
              this.disposed ||
              !e.total ||
              this.stopping ||
              this.uploadController !== controller
            ) {
              return
            }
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
        if (this.disposed || this.stopping || this.uploadController !== controller) return
        this.uploadController = null
        this.showProgress = false
        this.executionInfo.status = 'running'
        this.currentTaskId = res.task_id
        this.xtermConfig = { taskId: this.currentTaskId, type: 'shortcut_cmd' }
        this.setCostTimeInterval()
        this.writeExecutionOutput()
      } catch (error) {
        if (this.disposed) return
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
        const result = await cancelFileUpload(this.currentJobId, this.requestConfig)
        if (this.disposed) return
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
    clearAllFiles() {
      if (this.running) return
      this.$refs.upload.clearFiles()
      this.uploadFileList = []
    }
  }
}
</script>

<style lang="scss" scoped>
.transfer-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}
.transfer-card {
  flex: none;
  min-width: 0;
  padding: 12px 16px;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color);
}
h2,
.file-heading,
.file-row,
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
  padding: 2px 7px;
  line-height: 14px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: normal;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
}
.total-size,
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
.status_danger {
  color: var(--el-color-danger);
}
.status_success {
  color: var(--el-color-success);
}
.status_warning {
  color: var(--el-color-warning);
}

.directory {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  label {
    flex: none;
    font-size: 13px;
    font-weight: 600;
  }
  :deep(.el-input__wrapper) {
    min-height: 30px;
  }
  :deep(.el-input-group__prepend) {
    color: var(--el-text-color-regular);
    padding: 0 12px;
  }
}
/* Files */
.file-uploader {
  flex: 1 1 0;
  min-height: 310px;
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
  padding-block: 12px;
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
  min-height: 48px;
  margin: 0;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--list-corner-radius, 4px);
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

.action-summary > span {
  display: block;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.status-info {
  margin-bottom: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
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

@media (max-width: 767px) {
  .transfer-main {
    flex: none;
    overflow: visible;
  }
  .transfer-card {
    flex-basis: auto;
    .uploader-body {
      min-height: 144px;
    }
  }
  .directory {
    display: grid;
    gap: 6px;
  }
  .dropzone-compact .uploader-limit {
    display: none;
  }
}
</style>
