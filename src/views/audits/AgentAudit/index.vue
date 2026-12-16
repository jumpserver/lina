<template>
  <template v-if="active && ownsRoute()">
    <TabPage
      :key="pageKey"
      v-model:active-menu="activeMenu"
      :title="item?.id || t('AgentAuditDetail')"
      :submenu="detailTabs"
      :go-back="() => router.push(backRoute)"
    >
      <template v-if="canOpenSessionActions || canRefreshAction" #headingRightSide>
        <el-button v-if="canOpenSessionActions" @click="router.push(backRoute)">
          {{ t('AgentSessionActions') }}
        </el-button>
        <el-button v-if="canRefreshAction" icon="refresh" :loading="loading" @click="load()">
          {{ item ? t('Refresh') : t('Retry') }}
        </el-button>
      </template>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <el-skeleton v-if="loading && !item" :rows="8" animated />
      <template v-else-if="item">
        <TwoCol v-if="activeMenu === 'Basic'">
          <DetailCard :items="detailItems" />
          <template v-if="kind === 'actions'" #right>
            <IBox title="AgentRequest">
              <pre>{{ json(item.request) }}</pre>
              <h4>{{ t('Result') }}</h4>
              <pre>{{ json(item.result) }}</pre>
              <p v-if="item.approval_url">
                <el-link :href="item.approval_url" target="_blank" rel="noopener noreferrer">{{
                  t('AgentApproval')
                }}</el-link>
              </p>
            </IBox>
          </template>
        </TwoCol>
        <AgentList
          v-else-if="kind === 'sessions' && activeMenu === 'AgentActions' && canViewActions"
          kind="actions"
          :session-id="detailId"
          :org-id="route.query.oid || store.getters.currentOrg?.id"
          :date-start="item.date_created"
          :date-end="item.date_expires"
        />
        <template
          v-else-if="kind === 'sessions' && activeMenu === 'FileTransfer' && canViewFTPLogs"
        >
          <SessionFTPLogs
            v-if="item.terminal_session_id"
            :key="`${item.terminal_session_id}:${item.org_id}`"
            :object="{ id: item.terminal_session_id, org_id: item.org_id }"
          />
          <el-empty v-else :description="t('NoData')" :image-size="60" />
        </template>
        <IBox v-else-if="kind === 'actions' && activeMenu === 'Output'" title="Output">
          <el-empty v-if="!outputs.length" :description="t('NoData')" :image-size="60" />
          <section v-for="stream in outputs" :key="stream.name">
            <h4>{{ stream.name }}</h4>
            <pre>{{ stream.text }}</pre>
          </section>
          <el-collapse>
            <el-collapse-item :title="t('AgentEvents')">
              <article v-for="event in events" :key="event.event_id">
                <p>
                  #{{ event.sequence }} · {{ event.state }} ·
                  {{ date(event.occurred_at || event.date_received) }}
                </p>
                <pre>{{ json(event.payload) }}</pre>
              </article>
            </el-collapse-item>
          </el-collapse>
          <el-button v-if="nextOffset !== null" :loading="loading" @click="loadEvents">{{
            t('AgentMoreEvents')
          }}</el-button>
        </IBox>
      </template>
    </TabPage>
  </template>
</template>

<script setup>
import {
  computed,
  h,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch
} from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import AgentList from './List.vue'
import SessionFTPLogs from '@/views/sessions/SessionDetail/SessionFTPLogs.vue'
import TabPage from '@/layout/components/TabPage'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import DetailCard from '@/components/Cards/DetailCard'
import IBox from '@/components/Common/IBox'
import request from '@/utils/request'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { evidenceOutput } from './output'
import { agentAuditRoute } from './routes'
import { hasPermission } from '@/utils/jms/permission'

const props = defineProps({ kind: { type: String, required: true } })
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const detailId = computed(() => route.params.id)
const item = ref(null)
const canViewSessions = computed(() => hasPermission('terminal.view_agentsession'))
const canViewActions = computed(() => hasPermission('terminal.view_agentaction'))
const canViewFTPLogs = computed(() => hasPermission('audits.view_ftplog'))
const events = ref([])
const nextOffset = ref(null)
const loading = ref(false)
const error = ref('')
const active = ref(false)
const activeMenu = ref('Basic')
// Keep in sync with terminal.agent_service.FINAL_STATES in Core.
const finalActionStates = new Set([
  'succeeded',
  'failed',
  'rejected',
  'expired',
  'cancelled',
  'unknown'
])
const canRefreshAction = computed(
  () =>
    props.kind === 'actions' &&
    (item.value ? !finalActionStates.has(item.value.status) : !!error.value)
)
const canOpenSessionActions = computed(
  () => props.kind === 'actions' && item.value?.session_id && canViewSessions.value
)
const backRoute = computed(() =>
  canOpenSessionActions.value
    ? routeTo('sessions', item.value.session_id, 'AgentActions')
    : routeTo(props.kind)
)
const outputs = computed(() => evidenceOutput(events.value, nextOffset.value === null))
const pageKey = computed(
  () => `${props.kind}:${detailId.value || ''}:${route.query.oid || store.getters.currentOrg?.id}`
)
const detailTabs = computed(() => [
  { title: t('Basic'), name: 'Basic' },
  ...(props.kind === 'sessions'
    ? canViewActions.value
      ? [{ title: t('AgentActions'), name: 'AgentActions' }]
      : []
    : [{ title: t('Output'), name: 'Output' }]),
  ...(props.kind === 'sessions' && canViewFTPLogs.value
    ? [{ title: t('FileTransfer'), name: 'FileTransfer' }]
    : [])
])
const detailItems = computed(() => {
  if (!item.value) return []
  const data = item.value
  const linkedItem = (key, value, to) => ({
    key: t(key),
    value,
    formatter: () => h(RouterLink, { to }, () => value)
  })
  return [
    { key: 'ID', value: data.id },
    { key: t('Status'), value: data.status_display || data.status },
    { key: t('Operation'), value: data.kind_display || data.kind, has: !!data.kind },
    { key: t('User'), value: data.user_display || data.user_id },
    { key: t('DateCreated'), value: date(data.date_created) },
    { key: t('AssetName'), value: data.asset_name || '-' },
    { key: t('Address'), value: data.asset_address },
    { key: t('Account'), value: data.account_name || '-' },
    { key: t('Protocol'), value: data.protocol },
    { key: t('MCPClientID'), value: data.client_id },
    ...(data.session_id
      ? [
          canViewSessions.value
            ? linkedItem('AgentSessions', data.session_id, routeTo('sessions', data.session_id))
            : { key: t('AgentSessions'), value: data.session_id }
        ]
      : []),
    data.terminal_session_id &&
    hasPermission('terminal.view_session') &&
    router.hasRoute('SessionDetail')
      ? linkedItem(
          'AgentTerminalSession',
          data.terminal_session_id,
          terminalRoute(data.terminal_session_id)
        )
      : { key: t('AgentTerminalSession'), value: data.terminal_session_id },
    { key: t('DateStart'), value: date(data.date_started), has: !!data.date_started },
    { key: t('DateEnd'), value: date(data.date_finished), has: !!data.date_finished }
  ]
})
let controller
const json = (value) => JSON.stringify(value, null, 2)
const date = (value) => (value ? toSafeLocalDateStr(value) : '—')
const endpoint = () =>
  `/api/v1/terminal/agent/audit/${props.kind}/${detailId.value ? `${detailId.value}/` : ''}`
const ownsRoute = () =>
  route.name ===
  `${props.kind === 'sessions' ? 'AgentSession' : 'AgentAction'}${detailId.value ? 'Detail' : 'List'}`
const orgHeaders = () => ({ 'X-JMS-ORG': route.query.oid || store.getters.currentOrg?.id })

function routeTo(kind, id, tab) {
  return agentAuditRoute(kind, id, item.value?.org_id || route.query.oid, tab)
}

function terminalRoute(id) {
  return {
    name: 'SessionDetail',
    params: { id },
    query: item.value?.org_id ? { oid: item.value.org_id } : {}
  }
}

async function load() {
  if (!active.value || !ownsRoute() || !detailId.value) return
  controller?.abort()
  const current = new AbortController()
  controller = current
  loading.value = true
  error.value = ''
  item.value = null
  events.value = []
  nextOffset.value = null
  const headers = orgHeaders()
  try {
    const data = await request({
      url: endpoint(),
      headers,
      signal: current.signal
    })
    if (current.signal.aborted) return
    item.value = data
    events.value = data.events || []
    nextOffset.value = data.next_offset ?? null
  } catch (e) {
    if (!current.signal.aborted) error.value = e.response?.data?.detail || e.message || t('Error')
  } finally {
    if (controller === current) loading.value = false
  }
}

async function loadEvents() {
  const current = controller
  const after = nextOffset.value
  if (!current || current.signal.aborted || after === null || loading.value) return
  loading.value = true
  error.value = ''
  try {
    const data = await request({
      url: endpoint(),
      params: { after },
      headers: orgHeaders(),
      signal: current.signal
    })
    if (current.signal.aborted) return
    const seen = new Set(events.value.map((event) => event.sequence))
    events.value.push(...(data.events || []).filter((event) => !seen.has(event.sequence)))
    item.value = data
    nextOffset.value = data.next_offset ?? null
  } catch (e) {
    if (!current.signal.aborted) error.value = e.message || t('Error')
  } finally {
    if (controller === current) loading.value = false
  }
}

watch(
  () => store.getters.currentOrg?.id,
  (next, previous) => {
    if (active.value && ownsRoute() && previous && next && next !== previous && route.query.oid) {
      router.replace({ query: { ...route.query, oid: next } })
    }
  }
)
watch(
  () => [props.kind, route.params.id, route.query.oid, store.getters.currentOrg?.id],
  () => {
    if (!active.value || !ownsRoute()) return
    load()
  }
)
function activate() {
  if (active.value) return
  active.value = true
  load()
}
function deactivate() {
  active.value = false
  controller?.abort()
  item.value = null
  events.value = []
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 480px;
  overflow: auto;
}
</style>
