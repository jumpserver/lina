<template>
  <Dialog
    v-model:visible="visible"
    :title="editing ? $t('Edit') + ' · ' + editing.report_type : $t('EMailReport')"
    width="660px"
    top="6vh"
    :destroy-on-close="true"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
  >
    <el-form
      class="report-mail jms-form-controls"
      label-width="auto"
      :disabled="saving"
      @submit.prevent="submit"
    >
      <el-form-item v-if="!editing" :label="$t('ReportMail.Method')">
        <el-radio-group :model-value="scheduled" @change="setScheduled">
          <el-radio :value="false">{{ $t('ReportMail.Now') }}</el-radio>
          <el-radio :value="true">{{ $t('ReportMail.Schedule') }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item :label="$t('ReportRecipientsLabel')" required>
        <ResourceSelect
          v-model="recipients"
          :url="recipientUrl"
          :resource-name="$t('User')"
          :columns-show="{ default: ['name', 'username', 'email', 'source', 'is_active'] }"
          :columns-meta="{ email: { sortable: false }, is_active: { label: $t('IsActive') } }"
          :before-confirm="checkRecipientLimit"
          :disabled="saving"
        />
      </el-form-item>
      <el-form-item :label="$t('ReportMail.Subject')" required>
        <el-input v-model="subject" maxlength="160" />
      </el-form-item>
      <el-form-item :label="$t('ReportMail.Body')">
        <el-input v-model="message" type="textarea" :rows="3" maxlength="4000" />
      </el-form-item>
      <el-form-item v-if="!scheduled" :label="$t('Attachments')">
        <div class="attachment">
          <el-icon><Document /></el-icon><span>{{ reportTitle }}.pdf</span>
        </div>
      </el-form-item>
      <template v-else>
        <el-form-item>
          <span class="period">{{ $t('ReportMail.LinkHint') }}</span>
        </el-form-item>
        <el-divider />
        <el-form-item :label="$t('Interval')">
          <InputWithUnit
            :model-value="interval"
            unit="hour"
            type="number"
            min="1"
            max="65535"
            step="1"
            @update:model-value="setInterval"
          />
        </el-form-item>
        <el-form-item :label="$t('Crontab')">
          <CronTab :value="crontab" @change="setCron" />
        </el-form-item>
        <el-form-item :label="$t('ReportMail.Next')">
          <div v-if="preview" class="next-run">
            <div>{{ nextTime }} · {{ preview.timezone }}</div>
            <div class="period">
              {{ $t('AuditReportDocPeriod') }}　{{ preview.start }} — {{ preview.end }}
            </div>
          </div>
          <span v-else-if="scheduleError" class="schedule-error">{{ scheduleError }}</span>
          <span v-else>{{ $t('Loading') }}</span>
        </el-form-item>
      </template>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    </el-form>
    <template #footer>
      <el-button :disabled="saving" @click="visible = false">{{ $t('Cancel') }}</el-button>
      <el-button type="primary" :loading="saving" :disabled="!canSubmit" @click="submit">
        {{ editing ? $t('Save') : scheduled ? $t('ReportMail.Subscribe') : $t('Send') }}
      </el-button>
    </template>
  </Dialog>
</template>
<script>
import { Document } from '@element-plus/icons-vue'
import Dialog from '@/components/Dialog/index.vue'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect'
import InputWithUnit from '@/components/Form/FormFields/InputWithUnit.vue'
import CronTab from '@/components/Form/FormFields/CronTab/index.vue'
import { reportApi, reportError, reportTemplate } from './api'

const defaultCron = '0 9 1 * *'

export default {
  components: { Dialog, Document, ResourceSelect, InputWithUnit, CronTab },
  emits: ['updated'],
  props: { config: Object, defaultTitle: String, themeTitle: String, makePdf: Function },
  data() {
    return {
      visible: false,
      editing: null,
      saving: false,
      scheduled: false,
      recipients: [],
      recipientUrl: reportApi.recipientUrl,
      subject: '',
      message: '',
      alternateMessage: '',
      interval: '',
      crontab: defaultCron,
      preview: null,
      previewId: 0,
      timer: null,
      scheduleError: '',
      error: ''
    }
  },
  computed: {
    reportTitle() {
      return this.scheduled && this.config.title === this.defaultTitle
        ? this.themeTitle
        : this.config.title
    },
    schedule() {
      if (!this.visible || !this.scheduled) return null
      return {
        interval: this.interval ? Number(this.interval) : null,
        crontab: this.crontab
      }
    },
    nextTime() {
      return new Date(this.preview.next_run).toLocaleString(undefined, {
        timeZone: this.preview.timezone,
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    },
    canSubmit() {
      return (
        !this.saving &&
        this.recipients.length > 0 &&
        !!this.subject.trim() &&
        (!this.scheduled || !!this.preview)
      )
    }
  },
  watch: {
    schedule(value) {
      clearTimeout(this.timer)
      const id = ++this.previewId
      this.preview = null
      this.scheduleError = ''
      if (!value) return
      if (!value.crontab && !value.interval) {
        this.scheduleError = this.$t('CloudScheduleRequired')
        return
      }
      this.timer = setTimeout(async () => {
        try {
          const preview = await reportApi.previewSchedule(value, this.editing?.id)
          if (this.previewId === id) this.preview = preview
        } catch (e) {
          if (this.previewId === id) this.scheduleError = reportError(e, this.$t('Error'))
        }
      }, 250)
    }
  },
  beforeUnmount() {
    this.visible = false
    this.previewId++
    clearTimeout(this.timer)
  },
  methods: {
    checkRecipientLimit(ids) {
      if (ids.length <= 50) return true
      this.$message.warning(this.$t('ReportMail.RecipientLimit', { count: 50 }))
      return false
    },
    open(row = null) {
      this.editing = row
      this.scheduled = !!row
      this.subject = row ? row.subject : this.config.title
      this.message = row ? row.message : this.$t('ReportMail.Message')
      this.alternateMessage = ''
      this.recipients = row ? [...row.recipients] : []
      this.interval = row?.interval ?? ''
      this.crontab = row ? row.crontab : defaultCron
      this.error = ''
      this.visible = true
    },
    setScheduled(value) {
      if (this.scheduled === value) return
      const draft = this.message
      this.message = this.alternateMessage
      this.alternateMessage = draft
      const automatic = this.subject === this.reportTitle
      this.scheduled = value
      if (automatic) this.subject = this.reportTitle
    },
    setInterval(value) {
      this.interval = value
      if (value) this.crontab = ''
    },
    setCron(value) {
      if (value === this.crontab) return
      this.crontab = value
      if (value) this.interval = ''
    },
    async submit() {
      if (!this.canSubmit) return
      this.saving = true
      this.error = ''
      try {
        if (this.scheduled) {
          const data = {
            recipients: this.recipients,
            subject: this.subject,
            message: this.message,
            ...this.schedule
          }
          if (this.editing) {
            await reportApi.updateSubscription(this.editing.id, data)
            this.$emit('updated')
          } else {
            await reportApi.subscribe({
              ...data,
              config: { ...reportTemplate(this.config), title: this.reportTitle }
            })
          }
        } else {
          const pdf = await this.makePdf()
          if (!this.visible) return
          const data = new FormData()
          this.recipients.forEach((id) => data.append('recipients', id))
          data.append('theme', this.config.theme)
          data.append('subject', this.subject)
          data.append('message', this.message)
          data.append('pdf', pdf, this.reportTitle + '.pdf')
          await reportApi.send(data)
        }
        if (this.visible) {
          this.$message.success(
            this.editing
              ? this.$t('UpdateSuccessMsg')
              : this.scheduled
                ? this.$t('CreateSuccessMsg')
                : this.$t('ReportMail.Queued')
          )
        }
        this.visible = false
      } catch (e) {
        this.error = reportError(e, this.$t('Error'))
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
<style scoped lang="scss">
.report-mail {
  max-height: calc(88dvh - 166px);
  overflow-y: auto;
  padding: 2px 6px 2px 0;
  :deep(.el-form-item) {
    margin-bottom: 16px;
    &:last-child {
      margin-bottom: 0;
    }
  }
  :deep(.el-form-item__label) {
    padding-right: 18px;
    font-size: 13px;
    line-height: 30px;
  }
  :deep(.el-form-item__content) {
    min-width: 0;
    min-height: 30px;
  }
  :deep(.el-divider) {
    margin: 18px 0;
  }
}
.attachment {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
  .el-icon {
    flex-shrink: 0;
    color: var(--el-color-primary);
    font-size: 16px;
  }
}
.next-run {
  font-size: 13px;
  line-height: 22px;
}
.period {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.schedule-error {
  color: var(--el-color-danger);
}
</style>
