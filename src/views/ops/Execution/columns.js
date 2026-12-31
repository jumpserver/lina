import { h } from 'vue'
import DetailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import { executionStatus, formatSeconds } from '@/utils/jms/executionHosts'
import { isDryRun } from '@/utils/jms/runOptions'

const statusTypes = { warn: 'warning', ok: 'success', err: 'danger' }

function executionMark(type, icon, text, title) {
  const color = `color-mix(in srgb, var(--color-${type}) 65%, var(--color-text-primary))`
  return h('span', { style: { color }, title }, [
    h('i', { class: 'fa ' + icon, 'aria-hidden': 'true' }),
    ' ' + text
  ])
}

export function executionStatusMark(type, text) {
  return executionMark(type, 'fa-circle fa-2xs', text)
}

export function executionLinkColumns(t, getRoute) {
  const link = {
    formatter: DetailFormatter,
    width: '100px',
    fitWidth: true,
    shrinkToFit: true,
    showOverflowTooltip: true
  }
  return {
    job: {
      ...link,
      label: t('Job'),
      sortable: false,
      formatterArgs: {
        drawer: false,
        getRoute,
        can: ({ row }) => Boolean(row.job?.name),
        getTitle: ({ row }) => row.job?.name || '—'
      }
    },
    material: {
      ...link,
      label: t('Command'),
      formatterArgs: { drawer: false, getRoute, getTitle: ({ row }) => row.material || row.id }
    }
  }
}

export function executionStatusColumns(t) {
  return {
    run_options: {
      label: t('OpsRevision.RunMode'),
      width: '76px',
      sortable: false,
      showOverflowTooltip: true,
      formatter: (row) =>
        isDryRun(row)
          ? executionMark(
              'warning',
              'fa-flask',
              t('OpsRunOptions.ModeCheck'),
              t('OpsRunOptions.DryRun')
            )
          : h(
              'span',
              { style: { color: 'var(--color-text-secondary)' } },
              t('OpsRunOptions.ModeNormal')
            )
    },
    is_success: {
      label: t('Status'),
      width: '84px',
      showOverflowTooltip: true,
      formatter: (row) => {
        const status = executionStatus(t, row)
        return status ? executionStatusMark(statusTypes[status.level], status.text) : '-'
      }
    }
  }
}

export function executionHistoryColumns(t) {
  return {
    ...executionStatusColumns(t),
    retry_scope: {
      label: t('OpsExecutionHosts.RetryScope'),
      width: '80px',
      sortable: false,
      showOverflowTooltip: true,
      formatter: (row) => {
        if (row.retry_scope?.value === 'failed') {
          return h(
            'span',
            { title: t('OpsExecutionHosts.RetryFailedScopeHelp') },
            t('OpsExecutionHosts.RetryFailedScope')
          )
        }
        return row.retry_scope?.label || (row.retry_of ? t('OpsExecutionHosts.RerunButton') : '—')
      }
    },
    trigger: {
      width: '96px',
      formatter: (row) => row.trigger?.label || '-'
    },
    creator_display: {
      label: t('OpsWorkspace.RunBy'),
      width: '100px',
      fitWidth: true,
      shrinkToFit: true,
      showOverflowTooltip: true,
      // Scheduled jobs running as System have no creator.
      formatter: (row) => row.creator_display || '-'
    },
    queue_time: {
      label: t('OpsJobConsole.QueueTime'),
      width: '92px',
      formatter: (row) => formatSeconds(row.queue_time)
    },
    time_cost: {
      label: t('OpsJobConsole.RunTime'),
      width: '76px',
      showOverflowTooltip: true,
      formatter: (row) => (row.date_start ? formatSeconds(row.time_cost) : '-')
    }
  }
}
