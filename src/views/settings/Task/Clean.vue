<template>
  <SettingsForm
    layout="custom"
    url="/api/v1/settings/setting/?category=clean"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :numeric-fields="numericFields"
    :column-count="4"
    :can-submit="$hasPerm('settings.change_clean')"
    :has-detail-in-msg="false"
    :after-get-remote-meta="setRetentionLimits"
    :clean-form-value="normalizeDays"
  />
</template>

<script>
import { SettingsForm, createSettingsNumberField } from '@/components/Settings'

export default {
  name: 'ScheduledCleanup',
  components: { SettingsForm },
  data() {
    const text = (key) => this.$t(`CleanupSettings.${key}`)
    const field = (key, details = false) => ({
      label: text(key),
      helpText: text(`${key}Help`),
      ...(details ? { helpDetails: text(`${key}Details`) } : {})
    })
    const fieldsMeta = {
      LOGIN_LOG_KEEP_DAYS: field('LoginLog'),
      OPERATE_LOG_KEEP_DAYS: field('Operations'),
      PASSWORD_CHANGE_LOG_KEEP_DAYS: field('PasswordChanges'),
      ACTIVITY_LOG_KEEP_DAYS: field('Activity'),
      TERMINAL_SESSION_KEEP_DURATION: field('SessionLogs', true),
      FTP_LOG_KEEP_DAYS: field('Transfers', true),
      TASK_LOG_KEEP_DAYS: field('TaskLogs', true),
      JOB_EXECUTION_KEEP_DAYS: field('Jobs'),
      CLOUD_SYNC_TASK_EXECUTION_KEEP_DAYS: field('CloudSync', true),
      ACCOUNT_CHANGE_SECRET_RECORD_KEEP_DAYS: field('SecretChanges', true),
      APPLICATION_RECORD_KEEP_DAYS: field('Applications', true)
    }
    const fields = [
      [
        'CleanupSettings.Audit',
        [
          'LOGIN_LOG_KEEP_DAYS',
          'OPERATE_LOG_KEEP_DAYS',
          'PASSWORD_CHANGE_LOG_KEEP_DAYS',
          'ACTIVITY_LOG_KEEP_DAYS'
        ],
        { subgroup: true, description: 'CleanupSettings.AuditHelp' }
      ],
      [
        'CleanupSettings.Tasks',
        ['TASK_LOG_KEEP_DAYS', 'JOB_EXECUTION_KEEP_DAYS', 'CLOUD_SYNC_TASK_EXECUTION_KEEP_DAYS'],
        { subgroup: true, description: 'CleanupSettings.TasksHelp' }
      ],
      [
        'CleanupSettings.Sessions',
        ['TERMINAL_SESSION_KEEP_DURATION', 'FTP_LOG_KEEP_DAYS'],
        { subgroup: true, description: 'CleanupSettings.SessionsHelp' }
      ],
      [
        'CleanupSettings.Accounts',
        ['ACCOUNT_CHANGE_SECRET_RECORD_KEEP_DAYS', 'APPLICATION_RECORD_KEEP_DAYS'],
        { subgroup: true, description: 'CleanupSettings.AccountsHelp' }
      ]
    ]
    return { fieldsMeta, fields, webhookRetention: field('WebhookDeliveries') }
  },
  computed: {
    numericFields() {
      return Object.keys(this.fieldsMeta)
    }
  },
  methods: {
    normalizeDays(values) {
      for (const name of this.numericFields) {
        if (typeof values[name] === 'string' && values[name] !== '') {
          values[name] = Number(values[name])
        }
      }
      return values
    },
    setRetentionLimits(meta) {
      if (meta.WEBHOOK_DELIVERY_KEEP_DAYS && !this.fieldsMeta.WEBHOOK_DELIVERY_KEEP_DAYS) {
        this.fieldsMeta.WEBHOOK_DELIVERY_KEEP_DAYS = this.webhookRetention
        this.fields.push([
          'CleanupSettings.Notifications',
          ['WEBHOOK_DELIVERY_KEEP_DAYS'],
          { subgroup: true, description: 'CleanupSettings.NotificationsHelp' }
        ])
      }
      // The server can enforce a longer minimum retention period for this installation.
      for (const name of this.numericFields) {
        const {
          min_value: min = 1,
          max_value: max = name === 'TERMINAL_SESSION_KEEP_DURATION' ? 99999 : 9999
        } = meta[name] || {}
        Object.assign(this.fieldsMeta[name], {
          ...createSettingsNumberField(
            { min, max, unit: this.$t('CleanupSettings.DayUnit') },
            this.$t('SettingsForm.IntegerRange', { min, max })
          ),
          helpTextAsTip: false,
          helpTextAsPlaceholder: false
        })
      }
    }
  }
}
</script>
