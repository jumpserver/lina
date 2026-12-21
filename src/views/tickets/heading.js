import {
  choiceBadge,
  dateMeta,
  recordHeading,
  translator
} from '@/layout/components/GenericDetailPage/heading'

export function buildTicketHeading(vm, ticket) {
  const t = translator(vm)
  const applicant = ticket.applicant?.name || ticket.applicant?.username
  return recordHeading(
    [
      { key: 'number', text: ticket.serial_num },
      { key: 'type', text: ticket.type?.label },
      applicant && { key: 'applicant', text: `${t('Applicant')}: ${applicant}` },
      dateMeta('created', ticket.date_created)
    ],
    [
      choiceBadge(ticket.state || ticket.status, {
        approved: 'ok',
        pending: 'warn',
        open: 'warn',
        rejected: 'err',
        error: 'err',
        expired: 'warn'
      })
    ]
  )
}
