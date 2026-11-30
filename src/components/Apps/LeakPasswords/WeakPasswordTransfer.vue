<template>
  <SettingsDialog
    :visible="importVisible"
    :title="$t('Import')"
    width="520px"
    :close-on-click-modal="!busy && !rows.length"
    :close-on-press-escape="!busy && !rows.length"
    :before-close="beforeClose"
    :show-cancel="false"
    :show-confirm="false"
    @update:visible="closeImport"
  >
    <div class="weak-password-transfer">
      <el-alert type="info" :closable="false">{{
        $t('SecurityPasswordLayout.ImportHelp')
      }}</el-alert>
      <p v-if="error" class="weak-password-transfer__error" role="alert">{{ error }}</p>
      <div class="weak-password-transfer__file">
        <input
          ref="file"
          class="weak-password-transfer__file-input"
          type="file"
          accept=".csv,.xlsx"
          :disabled="busy || disabled"
          @change="readFile"
        />
        <div class="weak-password-transfer__file-actions">
          <el-button :disabled="busy || disabled" @click="$refs.file.click()">{{
            $t('SelectFile')
          }}</el-button>
          <div
            class="weak-password-transfer__template"
            role="group"
            :aria-label="$t('SecurityPasswordLayout.DownloadImportTemplate')"
          >
            <span>{{ $t('SecurityPasswordLayout.DownloadImportTemplate') }}</span>
            <span class="weak-password-transfer__template-formats">
              <span aria-hidden="true">(</span>
              <template v-for="(templateFormat, index) in ['csv', 'xlsx']" :key="templateFormat">
                <span
                  v-if="index"
                  class="weak-password-transfer__template-separator"
                  aria-hidden="true"
                  >/</span
                >
                <button
                  type="button"
                  class="settings-dialog-link"
                  :aria-label="`${$t('SecurityPasswordLayout.DownloadImportTemplate')} ${templateFormat.toUpperCase()}`"
                  :disabled="busy || disabled"
                  @click="downloadTemplate(templateFormat)"
                >
                  {{ templateFormat.toUpperCase() }}
                </button>
              </template>
              <span aria-hidden="true">)</span>
            </span>
          </div>
        </div>
        <span v-if="filename" class="weak-password-transfer__filename" :title="filename">{{
          filename
        }}</span>
      </div>
      <p v-if="parsing" role="status">{{ $t('Loading') }}</p>
      <p v-else-if="rows.length && !hasImported" role="status">
        {{ $t('SecurityPasswordLayout.ImportReady', { count: rows.length }) }}
      </p>
      <p v-if="hasImported" class="weak-password-transfer__summary" role="status">
        <span>
          {{
            $t('SecurityPasswordLayout.ImportResult', {
              success: importedCount,
              duplicates: duplicateCount,
              failed: failedRows.length
            })
          }}
        </span>
        <button
          v-if="failedRows.length"
          type="button"
          class="settings-dialog-link settings-dialog-link--danger"
          :disabled="busy || disabled"
          @click="downloadFailures"
        >
          {{ $t('SecurityPasswordLayout.DownloadImportFailures') }}
        </button>
      </p>
      <el-progress
        v-if="importing"
        :percentage="attemptTotal ? Math.round((processed / attemptTotal) * 100) : 0"
        :format="() => `${processed}/${attemptTotal}`"
        :aria-label="$t('Import')"
      />
      <p v-if="!importing && unprocessedCount" role="status">
        {{ $t('SecurityPasswordLayout.ImportRemaining', { count: unprocessedCount }) }}
      </p>
    </div>
    <template #footer>
      <el-button
        :disabled="parsing || exporting || reporting || stopRequested"
        @click="importing ? requestStop() : closeImport(false)"
        >{{ $t(importing ? 'Stop' : 'Cancel') }}</el-button
      >
      <el-button
        type="primary"
        :disabled="disabled || parsing || !rows.length"
        :loading="importing"
        @click="performImport"
        >{{
          $t(hasImported && rows.length ? (unprocessedCount ? 'Continue' : 'Retry') : 'Import')
        }}</el-button
      >
    </template>
  </SettingsDialog>
  <SettingsDialog
    :visible="exportVisible"
    :title="$t('Export')"
    width="440px"
    :close-on-click-modal="!busy"
    :close-on-press-escape="!busy"
    :before-close="beforeClose"
    :show-cancel="false"
    :show-confirm="false"
    @update:visible="closeExport"
  >
    <div class="weak-password-transfer">
      <p class="weak-password-transfer__description">
        {{ $t('SecurityPasswordLayout.ExportHelp') }}
      </p>
      <el-form label-position="top">
        <el-form-item :label="$t('FileType')">
          <el-radio-group v-model="format" :disabled="busy"
            ><el-radio value="csv">CSV</el-radio
            ><el-radio value="xlsx">XLSX</el-radio></el-radio-group
          >
        </el-form-item>
        <el-form-item :label="$t('ExportRange')">
          <el-radio-group v-model="range" :disabled="busy" class="weak-password-transfer__ranges">
            <el-radio value="all">{{ $t('SecurityPasswordLayout.ExportAll') }}</el-radio>
            <el-radio value="filtered" :disabled="!query">{{
              $t('SecurityPasswordLayout.ExportFiltered')
            }}</el-radio>
            <el-radio value="selected" :disabled="!selectedIds.length"
              >{{ $t('SecurityPasswordLayout.ExportSelected')
              }}{{ selectedIds.length ? ` (${selectedIds.length})` : '' }}</el-radio
            >
          </el-radio-group>
        </el-form-item>
      </el-form>
      <p v-if="error" class="weak-password-transfer__error" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="closeExport(false)">{{ $t('Cancel') }}</el-button>
      <el-button type="primary" :disabled="disabled" :loading="exporting" @click="performExport">{{
        $t('Export')
      }}</el-button>
    </template>
  </SettingsDialog>
</template>

<script>
import { SettingsDialog } from '@/components/Settings'
import { createSourceIdCache } from '@/api/common'
import { download, getErrorResponseMsg } from '@/utils/common'
import { withBaseApi } from '@/utils/env'

const IMPORT_BATCH_SIZE = 5000

export default {
  name: 'WeakPasswordTransfer',
  components: { SettingsDialog },
  props: {
    importVisible: Boolean,
    exportVisible: Boolean,
    disabled: Boolean,
    url: { type: String, required: true },
    selectedIds: { type: Array, default: () => [] },
    query: { type: String, default: '' }
  },
  emits: ['update:importVisible', 'update:exportVisible', 'imported', 'busy'],
  data() {
    return {
      filename: '',
      rows: [],
      failedRows: [],
      importedCount: 0,
      duplicateCount: 0,
      hasImported: false,
      stopRequested: false,
      processed: 0,
      attemptTotal: 0,
      unprocessedCount: 0,
      parsing: false,
      importing: false,
      exporting: false,
      reporting: false,
      reportUrl: null,
      reportUrlTimer: null,
      error: '',
      format: 'csv',
      range: 'all',
      active: true,
      version: 0
    }
  },
  computed: {
    importFormat() {
      return /\.xlsx$/i.test(this.filename) ? 'xlsx' : 'csv'
    },
    busy() {
      return this.parsing || this.importing || this.exporting || this.reporting
    }
  },
  watch: {
    busy(value) {
      this.$emit('busy', value)
    },
    importVisible(value) {
      if (value) {
        this.filename = this.error = ''
        this.rows = this.failedRows = []
        this.importedCount = this.duplicateCount = 0
        this.hasImported = false
        this.stopRequested = false
        this.processed = this.attemptTotal = this.unprocessedCount = 0
        if (this.$refs.file) this.$refs.file.value = ''
      }
    },
    exportVisible(value) {
      if (value) {
        this.error = ''
        this.range = this.selectedIds.length ? 'selected' : this.query ? 'filtered' : 'all'
      }
    }
  },
  activated() {
    this.active = true
  },
  deactivated() {
    this.cleanup()
  },
  beforeUnmount() {
    this.cleanup()
  },
  methods: {
    cleanup() {
      this.active = false
      this.version++
      this.parsing = this.importing = this.exporting = this.reporting = this.stopRequested = false
      this.releaseReportUrl()
      this.$emit('busy', false)
    },
    beforeClose(done) {
      if (!this.busy) done()
    },
    closeImport(value) {
      if (!this.busy) this.$emit('update:importVisible', value)
    },
    closeExport(value) {
      if (!this.busy) this.$emit('update:exportVisible', value)
    },
    async readFile(event) {
      if (this.busy || this.disabled) return
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      this.error = ''
      this.rows = this.failedRows = []
      this.filename = file.name
      this.hasImported = false
      this.processed = this.attemptTotal = this.unprocessedCount = 0
      this.importedCount = this.duplicateCount = 0
      if (!/\.(csv|xlsx)$/i.test(file.name)) {
        this.error = this.$t('SecurityPasswordLayout.FileRequired')
        return
      }
      if (file.size >= 10 * 1024 * 1024) {
        this.error = this.$t('FileSizeExceedsLimit')
        return
      }
      const version = ++this.version
      this.parsing = true
      try {
        const response = await this.$axios.post(`${this.url}render-to-json/`, file, {
          headers: { 'Content-Type': `text/${this.importFormat}` },
          disableFlashErrorMsg: true
        })
        if (!this.active || version !== this.version) return
        if (!Array.isArray(response.data) || !response.data.length) {
          throw new Error(this.$t('SecurityPasswordLayout.ImportEmpty'))
        }
        this.rows = response.data.map((item, index) => ({
          index,
          password: item.password,
          error: ''
        }))
      } catch (error) {
        if (version === this.version) {
          this.error = getErrorResponseMsg(error) || error.message || this.$t('SetFailed')
        }
      } finally {
        if (version === this.version) this.parsing = false
      }
    },
    downloadTemplate(format) {
      if (this.busy || this.disabled || !['csv', 'xlsx'].includes(format)) return
      const query = new URLSearchParams({
        format,
        template: 'import',
        action: 'create',
        limit: '1'
      })
      download(`${withBaseApi(this.url)}?${query}`)
    },
    requestStop() {
      // Finish the active atomic batch before preserving its unconfirmed entries.
      if (this.importing) this.stopRequested = true
    },
    batchRowErrors(error, count) {
      const data = error?.response?.data
      if (
        error?.response?.status !== 400 ||
        !Array.isArray(data) ||
        data.length !== count ||
        !data.every((item) => item && typeof item === 'object' && !Array.isArray(item))
      ) {
        return null
      }
      const messages = data.map((item) => {
        if (!Object.keys(item).length) return null
        const { code, ...details } = item
        return {
          message:
            getErrorResponseMsg({ response: { status: 400, data: details } }) ||
            this.$t('SetFailed'),
          duplicate:
            code === 'unique' &&
            Array.isArray(details.password) &&
            details.password.length > 0 &&
            Object.keys(details).length === 1
        }
      })
      // An indexed rejection must identify at least one invalid row. Otherwise
      // resending all entries would loop forever without making progress.
      return messages.some(Boolean) ? messages : null
    },
    async performImport() {
      if (this.busy || this.disabled || !this.rows.length) return
      const version = ++this.version
      const pending = [...this.rows]
      const failed = []
      this.importing = true
      this.stopRequested = false
      this.processed = 0
      this.attemptTotal = pending.length
      this.unprocessedCount = 0
      this.error = ''
      this.failedRows = []
      let succeeded = 0
      let duplicates = 0
      let processed = 0
      try {
        // A batch is atomic: {} beside an invalid row does not mean it was saved.
        // Remove only the rejected rows, then submit the remaining valid subset.
        while (pending.length) {
          if (!this.active || version !== this.version || this.stopRequested) break
          const candidates = pending.splice(0, IMPORT_BATCH_SIZE)
          const batch = []
          const payload = []
          for (const row of candidates) {
            const password =
              typeof row.password === 'string' ||
              (typeof row.password === 'number' && Number.isFinite(row.password))
                ? String(row.password)
                : ''
            let error = ''
            if (!password.trim()) {
              error = this.$t('SecurityPasswordLayout.ImportPasswordRequired')
            } else if (Array.from(password.trim()).length > 1024) {
              error = this.$t('SettingsForm.MaxLength', { max: 1024 })
            }
            if (error) {
              failed.push({ ...row, error })
              processed++
            } else {
              batch.push(row)
              payload.push({ password })
            }
          }
          if (!batch.length) {
            this.processed = processed
            continue
          }
          try {
            const response = await this.$axios.post(this.url, payload, {
              disableFlashErrorMsg: true
            })
            if (!Array.isArray(response) || response.length !== batch.length) {
              throw new Error(this.$t('SetFailed'))
            }
            succeeded += batch.length
            processed += batch.length
          } catch (error) {
            const errors = this.batchRowErrors(error, batch.length)
            if (errors) {
              const retry = []
              batch.forEach((row, index) => {
                if (errors[index]) {
                  if (errors[index].duplicate) duplicates++
                  else failed.push({ ...row, error: errors[index].message })
                  processed++
                } else retry.push(row)
              })
              pending.unshift(...retry)
            } else {
              // Network/server/malformed errors do not confirm any row. Retain
              // the complete batch and require an explicit retry by the user.
              const message = getErrorResponseMsg(error) || error.message || this.$t('SetFailed')
              failed.push(...batch.map((row) => ({ ...row, error: message })))
              processed += batch.length
            }
          }
          if (this.active && version === this.version) this.processed = processed
        }
        if (!this.active || version !== this.version) return
        this.unprocessedCount = pending.length
        this.rows = [...failed, ...pending]
        this.failedRows = failed
        this.importedCount += succeeded
        this.duplicateCount += duplicates
        this.hasImported = true
        if (!failed.length && !pending.length) {
          this.$message.success(this.$t('SecurityPasswordLayout.ImportCompleted'))
        } else if (succeeded) this.$message.success(this.$t('UpdateSuccessMsg'))
      } finally {
        if (version === this.version) {
          this.importing = false
          this.stopRequested = false
          // Propagate busy=false before the parent refreshes the confirmed count/list.
          await this.$nextTick()
          if (succeeded) this.$emit('imported')
        } else if (succeeded && this.active) {
          // A request already sent may finish after reactivation; reconcile its result.
          this.$emit('imported')
        }
      }
    },
    releaseReportUrl() {
      clearTimeout(this.reportUrlTimer)
      this.reportUrlTimer = null
      if (this.reportUrl) URL.revokeObjectURL(this.reportUrl)
      this.reportUrl = null
    },
    async downloadFailures() {
      if (this.busy || this.disabled || !this.failedRows.length) return
      const version = ++this.version
      const format = this.importFormat
      this.reporting = true
      this.error = ''
      try {
        const rows = this.failedRows.map((item) => ({
          row: item.index + 1,
          password:
            item.password == null
              ? ''
              : typeof item.password === 'object'
                ? JSON.stringify(item.password)
                : String(item.password),
          reason: item.error
        }))
        const blob = await this.$axios.post(
          `${this.url}import-errors/`,
          { format, rows },
          { responseType: 'blob', disableFlashErrorMsg: true }
        )
        if (!this.active || version !== this.version) return
        if (!(blob instanceof Blob)) throw new Error(this.$t('SetFailed'))
        this.releaseReportUrl()
        this.reportUrl = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = this.reportUrl
        link.download = `weak-password-import-errors.${format}`
        document.body.appendChild(link)
        link.click()
        link.remove()
        this.reportUrlTimer = setTimeout(() => this.releaseReportUrl(), 1000)
      } catch (error) {
        let responseError = error
        if (error?.response?.data instanceof Blob) {
          try {
            const data = JSON.parse(await error.response.data.text())
            responseError = { response: { ...error.response, data } }
          } catch {
            // Preserve the original transport error if the body is not JSON.
          }
        }
        if (this.active && version === this.version) {
          this.error = getErrorResponseMsg(responseError) || error.message || this.$t('SetFailed')
        }
      } finally {
        if (version === this.version) this.reporting = false
      }
    },
    async performExport() {
      if (this.busy || this.disabled) return
      const version = ++this.version
      this.exporting = true
      this.error = ''
      try {
        const query = new URLSearchParams({ format: this.format })
        if (this.range === 'selected') {
          if (!this.selectedIds.length) return
          const { spm } = await createSourceIdCache(this.selectedIds)
          if (!spm) throw new Error(this.$t('SetFailed'))
          query.set('spm', spm)
        } else if (this.range === 'filtered') query.set('q', this.query)
        if (!this.active || version !== this.version) return
        // Preserve server formats, permissions and export limits.
        download(`${withBaseApi(this.url)}?${query}`)
        this.$emit('update:exportVisible', false)
      } catch (error) {
        this.error = getErrorResponseMsg(error) || this.$t('SetFailed')
      } finally {
        if (version === this.version) this.exporting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.weak-password-transfer {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  font-size: 13px;
  line-height: 1.6;
}
.weak-password-transfer p {
  margin: 0;
}
.weak-password-transfer__file {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}
.weak-password-transfer__file-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.weak-password-transfer__template {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.weak-password-transfer__template-formats {
  display: inline-flex;
  align-items: baseline;
  white-space: nowrap;
}
.weak-password-transfer__template-separator {
  margin-inline: 4px;
}
.weak-password-transfer__file :deep(.el-button) {
  margin: 0;
}
.weak-password-transfer__file-input {
  display: none;
}
.weak-password-transfer__filename {
  display: -webkit-box;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.weak-password-transfer__error {
  color: var(--el-color-danger);
  overflow-wrap: anywhere;
}
.weak-password-transfer__description {
  color: var(--color-text-secondary);
}
.weak-password-transfer__ranges {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.weak-password-transfer__ranges :deep(.el-radio) {
  height: auto;
  min-height: 30px;
  width: 100%;
  margin: 0;
}
.weak-password-transfer__ranges :deep(.el-radio__label) {
  white-space: normal;
  overflow-wrap: anywhere;
}
.weak-password-transfer__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.weak-password-transfer :deep(.el-form-item) {
  margin-bottom: 16px;
}
.weak-password-transfer :deep(.el-form-item__label) {
  font-size: 13px;
}
</style>
