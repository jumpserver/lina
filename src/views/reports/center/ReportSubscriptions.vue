<template>
  <GenericListPage
    ref="list"
    :resource="$t('ReportMail.Subscriptions')"
    :header-actions="headerActions"
    :table-config="tableConfig"
    activation-refresh="always"
  />
  <ReportMail ref="mail" @updated="list.reloadTable()" />
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { GenericListPage } from '@/layout/components'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter,
  TagChoicesFormatter
} from '@/components/Table/TableFormatters'
import ReportMail from './ReportMail.vue'
import { reportApi } from './api'

const { t, locale } = useI18n()
const list = ref(null)
const mail = ref(null)
const headerActions = {
  hasCreate: false,
  canBulkDelete: true,
  hasImport: false,
  hasExport: false,
  hasSearch: true
}
const columns = [
  'subject',
  'recipients',
  'crontab',
  'timezone',
  'next_run',
  'last_run',
  'last_status',
  'actions'
]

function recipients(row) {
  return (
    row.recipient_names?.map((name) => name || t('Unknown')).join(', ') || row.recipients.length
  )
}

function schedule(row) {
  if (row.interval) return t('Interval') + ' ' + row.interval + ' ' + t('Hour')
  const cron = row.crontab?.trim()
  const parts = cron?.match(/^(\d{1,2})\s+(\d{1,2})\s+(\*|\d{1,2})\s+\*\s+(\*|[0-6])$/)
  if (!parts) return cron || '-'
  const [, minute, hour, day, weekday] = parts
  const time = hour.padStart(2, '0') + ':' + minute.padStart(2, '0')
  if (weekday === '*') {
    return day === '*'
      ? t('ReportMail.DailyAt', { time })
      : t('ReportMail.MonthlyAt', { day: Number(day), time })
  }
  if (day !== '*') return cron
  // Cron numbers weekdays from Sunday, January 1, 2023 was a Sunday.
  const date = new Date(Date.UTC(2023, 0, 1 + Number(weekday)))
  return (
    date.toLocaleDateString(locale.value.replace('_', '-'), { weekday: 'long', timeZone: 'UTC' }) +
    ' ' +
    time
  )
}

const tableConfig = computed(() => {
  const statuses = {
    success: { label: t('Success'), type: 'success' },
    failed: { label: t('Failed'), type: 'danger' },
    running: { label: t('Running'), type: 'primary' }
  }
  const status = (row) => statuses[row.last_status] || { label: t('NotExecuted'), type: 'info' }
  return {
    url: reportApi.subscriptionsUrl,
    hasSelection: true,
    columns,
    columnsShow: {
      min: ['subject', 'actions'],
      default: columns.filter((key) => key !== 'timezone')
    },
    columnsMeta: {
      subject: {
        label: t('ReportMail.Subject'),
        minWidth: '205px',
        formatter: DetailFormatter,
        formatterArgs: {
          getRoute: ({ row }) => ({
            name: 'AuditReportEditor',
            query: { subscription: row.id, ...row.preview }
          })
        }
      },
      recipients: {
        label: t('ReportRecipientsLabel'),
        minWidth: '155px',
        sortable: false,
        showOverflowTooltip: true,
        formatter: recipients
      },
      crontab: {
        label: t('ReportMail.Cycle'),
        minWidth: '165px',
        sortable: false,
        formatter: schedule
      },
      timezone: { label: t('AuditReportDocTimezone'), minWidth: '140px', sortable: false },
      next_run: {
        sortable: false,
        label: t('ReportMail.Next'),
        minWidth: '175px',
        formatter: DateFormatter
      },
      last_run: { label: t('ReportMail.Last'), minWidth: '175px', formatter: DateFormatter },
      last_status: {
        label: t('Status'),
        width: '115px',
        formatter: TagChoicesFormatter,
        formatterArgs: { getTag: ({ row }) => status(row) }
      },
      actions: {
        width: '110px',
        formatter: ActionsFormatter,
        formatterArgs: {
          canUpdate: true,
          onUpdate: ({ row }) => mail.value.open(row),
          hasClone: false,
          canDelete: true
        }
      }
    }
  }
})
</script>
