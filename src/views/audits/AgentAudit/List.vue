<template>
  <GenericListTable
    :key="`${kind}:${sessionId}:${organizationId}`"
    :header-actions="headerActions"
    :table-config="tableConfig"
    :table-metadata-provider="tableMetadata"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import TaskStatusFormatter from '@/components/Table/TableFormatters/TaskStatusFormatter.vue'
import GenericListTable from '@/layout/components/GenericListTable'
import {
  ActionsFormatter,
  DateFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'
import { copy, newURL } from '@/utils/common/index'
import request from '@/utils/request'
import { hasPermission } from '@/utils/jms/permission'
import { agentAuditRoute } from './routes'

const props = defineProps({
  kind: { type: String, required: true },
  sessionId: { type: String, default: '' },
  orgId: { type: String, default: '' },
  dateStart: { type: String, default: '' },
  dateEnd: { type: String, default: '' }
})
const store = useStore()
const router = useRouter()
const { t } = useI18n()
const organizationId = computed(() => props.orgId || store.getters.currentOrg?.id)
const orgHeaders = () => ({ 'X-JMS-ORG': organizationId.value })
const isSessionActions = computed(() => props.kind === 'actions' && !!props.sessionId)

function requestSessionActions(url, config) {
  // Saved filters from the global action list can override extraQuery.
  const { pathname, searchParams } = newURL(url)
  for (const key of [...searchParams.keys()]) {
    if (key.startsWith('session_id__') || key === 'session_id!') searchParams.delete(key)
  }
  searchParams.set('session_id', props.sessionId)
  searchParams.set('include_command', '1')
  return request({ ...config, url: `${pathname}?${searchParams}` })
}

const headerActions = computed(() => ({
  hasLeftActions: false,
  hasImport: false,
  hasExport: false,
  hasDatePicker: true,
  hasSearch: true,
  ...(props.sessionId
    ? { datePicker: { dateStart: props.dateStart, dateEnd: props.dateEnd } }
    : {}),
  searchConfig: {
    getUrlQuery: true,
    excludeFields:
      props.kind === 'sessions'
        ? ['account']
        : isSessionActions.value
          ? ['session_id']
          : ['command']
  }
}))
const primaryColumn = computed(() => (props.kind === 'sessions' ? 'operation' : 'kind'))
const canViewActions = computed(() => hasPermission('terminal.view_agentaction'))
const columnsMeta = computed(() => ({
  [primaryColumn.value]: {
    label: t(props.kind === 'sessions' ? 'AgentSessions' : 'Operation'),
    minWidth: isSessionActions.value ? '140px' : '270px',
    formatter: DetailFormatter,
    formatterArgs: {
      can: true,
      getTitle: ({ row }) => row.kind_display || row.kind || row.id,
      getRoute: ({ row }) => agentAuditRoute(props.kind, row.id, row.org_id || organizationId.value)
    }
  },
  ...(isSessionActions.value
    ? {
        command: {
          label: t('Command'),
          minWidth: '300px',
          showOverflowTooltip: true,
          sortable: false
        }
      }
    : {}),
  user_display: { label: t('User'), minWidth: '130px' },
  status: {
    quickFilter: true,
    label: t('Status'),
    minWidth: props.kind === 'sessions' ? '130px' : '180px',
    formatter: TaskStatusFormatter
  },
  ...(props.kind === 'sessions'
    ? {
        asset_id: {
          label: t('AssetName'),
          cellActions: ({ row }) => (row.asset_name ? { copy: true } : false),
          minWidth: '180px',
          sortable: false,
          formatter: (row) => row.asset_name || '-'
        },
        asset_address: { label: t('Address'), minWidth: '180px', sortable: false },
        account: {
          label: t('Account'),
          cellActions: ({ row }) => (row.account_name ? { copy: true } : false),
          minWidth: '140px',
          sortable: false,
          formatter: (row) => row.account_name || '-'
        },
        protocol: { label: t('Protocol'), width: '100px' }
      }
    : {}),
  date_created: { label: t('DateCreated'), minWidth: '180px', formatter: DateFormatter },
  ...(props.kind === 'sessions'
    ? {
        actions: {
          formatter: ActionsFormatter,
          formatterArgs: {
            hasClone: false,
            hasDelete: false,
            hasUpdate: false,
            extraActions: [
              {
                name: 'view',
                has: canViewActions.value,
                title: t('AgentSessionActions'),
                type: 'primary',
                can: true,
                callback: ({ row }) =>
                  router.push(
                    agentAuditRoute(
                      'sessions',
                      row.id,
                      row.org_id || organizationId.value,
                      'AgentActions'
                    )
                  )
              },
              {
                name: 'copy',
                title: `${t('Copy')} ${t('SessionID')}`,
                callback: ({ row }) => copy(row.id)
              }
            ]
          }
        }
      }
    : {})
}))
const tableConfig = computed(() => ({
  url: `/api/v1/terminal/agent/audit/${props.kind}/`,
  axiosConfig: { raw: 1, headers: orgHeaders() },
  extraQuery: props.sessionId ? { session_id: props.sessionId } : {},
  ...(isSessionActions.value
    ? {
        request: requestSessionActions,
        loadErrorMessage: t('LoadFailed'),
        columnOrder: 'configured'
      }
    : {}),
  columnsExclude: props.kind === 'sessions' ? ['id'] : [],
  columns: [
    ...new Set([...Object.keys(columnsMeta.value), 'account', 'client_id', 'asset_id', 'protocol'])
  ],
  columnsShow: {
    min: [
      primaryColumn.value,
      ...(isSessionActions.value ? ['command'] : []),
      ...(columnsMeta.value.actions ? ['actions'] : [])
    ],
    default: Object.keys(columnsMeta.value)
  },
  columnsMeta: { actions: { has: false }, ...columnsMeta.value }
}))
async function tableMetadata(url) {
  const metadata = await request({ url, method: 'options', headers: orgHeaders() })
  if (props.kind === 'sessions') {
    for (const name of ['asset_id', 'protocol']) {
      const field = metadata.filters?.[name]
      if (field) field.operators = ['exact', 'in']
    }
  }
  return metadata
}
</script>
