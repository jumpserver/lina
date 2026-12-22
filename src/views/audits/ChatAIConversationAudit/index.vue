<template>
  <Page
    :go-back="detailId ? goBack : undefined"
    :help-message="auditHelpMessage"
    help-alert-type="warning"
    :title="t('ChatAIConversationAudit')"
  >
    <div class="chat-ai-audit-page">
      <el-space v-if="!detailId && sessionFilter" wrap style="margin-bottom: 12px">
        <el-tag closable @close="clearSessionFilter">
          {{ t('AgentTerminalSession') }} · {{ sessionFilter }}
        </el-tag>
        <el-text type="info">{{ t('ChatAIAuditSessionScope') }}</el-text>
      </el-space>
      <template v-if="detailId">
        <el-skeleton v-if="detailLoading" class="audit-skeleton-card" :rows="8" animated />
        <section v-else-if="detailError" class="audit-load-error" role="alert">
          <strong>{{ t('ChatAILoadFailedTitle') }}</strong>
          <p>{{ detailError }}</p>
          <el-button type="primary" @click="loadDetail">{{ t('ChatAIRetryLoad') }}</el-button>
        </section>
        <section v-else-if="selected" class="audit-detail">
          <header>
            <span class="audit-owner__avatar is-large">
              {{ userInitial(selected.user) }}
            </span>
            <div class="audit-detail__identity">
              <h3>{{ selected.title || t('ChatAIUntitledConversation') }}</h3>
              <p>{{ userDisplay(selected.user) }}</p>
              <div class="audit-detail__metadata">
                <span>{{ formatDate(selected.date_updated) }}</span>
                <router-link v-if="sessionLink" v-bind="sessionLink" class="text-primary">
                  {{ t('AgentTerminalSession') }} · {{ selected.session_id.slice(0, 8) }}
                </router-link>
              </div>
            </div>
            <el-tag class="audit-readonly-tag" effect="plain" size="small" type="info">
              {{ t('ChatAIAuditReadOnly') }}
            </el-tag>
            <span class="audit-access-logged">
              <el-icon><Check /></el-icon>
              {{ t('ChatAIAuditAccessLogged') }}
            </span>
            <el-button
              v-if="canViewCommands"
              :aria-expanded="showCommands"
              :icon="showCommands ? 'ArrowUp' : 'ArrowDown'"
              @click="showCommands = !showCommands"
            >
              {{ t('SessionCommands') }}
            </el-button>
          </header>

          <template v-if="canViewCommands && showCommands">
            <el-alert :title="t('ChatAIAuditSessionScope')" type="info" :closable="false" />
            <SessionCommands :object="{ id: selected.session_id }" ai-only />
          </template>

          <section class="audit-message-panel">
            <header class="audit-message-panel__header">
              <span class="audit-section-icon">
                <el-icon><ChatDotRound /></el-icon>
              </span>
              <div>
                <strong>{{ t('ChatAIAuditConversationList') }}</strong>
                <span>
                  {{ t('ChatAIAuditMessageCount', { count: selected.message_count || 0 }) }}
                </span>
              </div>
            </header>
            <el-empty
              v-if="!selected.messages?.length"
              :description="t('ChatAIAuditNoMessages')"
              :image-size="72"
            />
            <div v-else class="audit-message-list">
              <article
                v-for="item in selected.messages"
                :key="item.id"
                :class="['audit-message', `is-${item.role}`]"
              >
                <div class="audit-message__meta">
                  <strong>{{ roleLabel(item.role) }}</strong>
                  <span>{{ formatDate(item.date_created) }}</span>
                </div>
                <div class="audit-message__content">
                  <MessageText v-if="item.content" :content="item.content" />
                  <span v-else>{{ item.error || '—' }}</span>
                </div>
              </article>
            </div>
          </section>
        </section>
      </template>

      <GenericListTable
        v-else-if="routeActive && route.name === 'ChatAIConversationAudit'"
        :key="sessionFilter"
        :header-actions="headerActions"
        :table-config="tableConfig"
      />
    </div>
  </Page>
</template>

<script setup>
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch
} from 'vue'
import { ChatDotRound, Check } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { getAuditedConversation } from '@/api/chatAi'
import MessageText from '@/components/Apps/ChatAi/components/ChitChat/MessageText.vue'
import { ActionsFormatter, DateFormatter } from '@/components/Table/TableFormatters'
import GenericListTable from '@/layout/components/GenericListTable'
import Page from '@/layout/components/Page'
import { hasPermission } from '@/utils/jms/permission'
import SessionCommands from '@/views/sessions/SessionDetail/SessionCommands.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const selected = ref(null)
const sessionFilter = computed(() => String(route.query.session_id || ''))
const showCommands = ref(false)
const canViewCommands = computed(
  () =>
    !!selected.value?.session_id &&
    hasPermission(['terminal.view_command', 'chat_ai.view_auditconversation'])
)
const sessionLink = computed(() => {
  const id = selected.value?.session_id
  const name = 'SessionDetail'
  if (!id || !hasPermission('terminal.view_session') || !router.hasRoute(name)) return null
  return { title: id, to: { name, params: { id }, query: { oid: route.query.oid } } }
})
const detailLoading = ref(false)
const detailError = ref('')
const routeActive = ref(false)
const detailId = computed(() => String(route.params.id || ''))
const auditHelpMessage = computed(() => t('ChatAIConversationAuditNotice'))
const headerActions = computed(() => ({
  hasLeftActions: false,
  hasImport: false,
  hasExport: false,
  hasDatePicker: false,
  searchConfig: {
    getUrlQuery: true,
    excludeFields: sessionFilter.value ? ['session_id'] : [],
    fieldLabels: { user: t('ChatAIAuditOwner'), session_id: t('AgentTerminalSession') }
  }
}))
const tableConfig = computed(() => ({
  url: '/api/v1/chat-ai/audit/conversations/',
  extraQuery: sessionFilter.value ? { session_id: sessionFilter.value } : {},
  columnsShow: {
    min: ['user', 'title'],
    default: ['user', 'title', 'question_count', 'date_updated', 'actions']
  },
  columnsMeta: {
    session_id: { label: t('AgentTerminalSession') },
    user: {
      label: t('ChatAIAuditOwner'),
      minWidth: '180px',
      formatter: (row) => userDisplay(row.user)
    },
    title: {
      label: t('ChatAIConversationTitle'),
      minWidth: '260px',
      formatter: (row) => row.title || t('ChatAIUntitledConversation')
    },
    question_count: {
      label: t('ChatAIAuditQuestions'),
      width: '100px'
    },
    date_updated: {
      label: t('ChatAIAuditUpdated'),
      width: '180px',
      formatter: DateFormatter
    },
    actions: {
      width: '100px',
      formatter: ActionsFormatter,
      formatterArgs: {
        hasUpdate: false,
        hasDelete: false,
        hasClone: false,
        extraActions: [
          {
            name: 'view',
            title: t('View'),
            type: 'primary',
            can: true,
            callback: ({ row }) => openDetail(row)
          }
        ]
      }
    }
  }
}))
let detailAbortController = null
let detailRequestVersion = 0
let detailSyncVersion = 0
let routeUnmounted = false

function errorDetail(error) {
  return error?.detail || error?.response?.data?.detail || error?.message || t('ServerBusyRetry')
}

function clearSessionFilter() {
  return router.replace({ query: { ...route.query, session_id: undefined } })
}

async function openDetail(conversation) {
  await router.push({
    name: 'ChatAIConversationAuditDetail',
    params: { id: conversation.id },
    query: { ...route.query }
  })
}

function cancelDetailRequest() {
  detailRequestVersion += 1
  detailAbortController?.abort()
  detailAbortController = null
  detailLoading.value = false
}

async function loadDetail() {
  const id = detailId.value
  if (!routeActive.value || !id) return
  cancelDetailRequest()
  const requestVersion = ++detailRequestVersion
  const controller = new AbortController()
  detailAbortController = controller
  selected.value = null
  showCommands.value = false
  detailError.value = ''
  detailLoading.value = true
  try {
    const conversation = await getAuditedConversation(id, { signal: controller.signal })
    if (requestVersion !== detailRequestVersion || !routeActive.value || detailId.value !== id) {
      return
    }
    selected.value = conversation
  } catch (error) {
    if (
      controller.signal.aborted ||
      error?.name === 'AbortError' ||
      error?.code === 'ERR_CANCELED'
    ) {
      return
    }
    if (requestVersion !== detailRequestVersion || !routeActive.value || detailId.value !== id) {
      return
    }
    detailError.value = errorDetail(error)
  } finally {
    if (requestVersion === detailRequestVersion) {
      detailAbortController = null
      detailLoading.value = false
    }
  }
}

function syncDetail() {
  if (!routeActive.value) return
  if (detailId.value) {
    loadDetail()
    return
  }
  cancelDetailRequest()
  selected.value = null
  detailError.value = ''
}

function scheduleDetailSync() {
  const syncVersion = ++detailSyncVersion
  nextTick(() => {
    if (syncVersion === detailSyncVersion && routeActive.value) syncDetail()
  })
}

function deactivateRoute() {
  routeActive.value = false
  detailSyncVersion += 1
  cancelDetailRequest()
}

function goBack() {
  router.push({
    name: 'ChatAIConversationAudit',
    query: { ...route.query }
  })
}

function userDisplay(user) {
  if (!user) return '—'
  if (user.name && user.username) return `${user.name} (${user.username})`
  return user.name || user.username || user.id || '—'
}

function userInitial(user) {
  const value = user?.name || user?.username || user?.id || '?'
  return String(value).trim().charAt(0).toUpperCase() || '?'
}

function roleLabel(value) {
  return value === 'user' ? t('ChatAIAuditUserMessage') : t('ChatAIAuditAssistantMessage')
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date)
}

watch(detailId, () => scheduleDetailSync())

onMounted(() => {
  nextTick(() => {
    if (routeUnmounted || routeActive.value) return
    routeActive.value = true
    syncDetail()
  })
})

onActivated(() => {
  if (routeActive.value) return
  routeActive.value = true
  syncDetail()
})

onDeactivated(deactivateRoute)
onBeforeUnmount(() => {
  routeUnmounted = true
  deactivateRoute()
})
</script>

<style scoped lang="scss">
.chat-ai-audit-page {
  --audit-primary: var(--el-color-primary, #1ab394);
  --audit-primary-dark: var(--el-color-primary-dark-2, #148f76);
  --audit-primary-light: var(--el-color-primary-light-9, #e8f7f3);
  --audit-primary-border: var(--el-color-primary-light-8, #d1efe8);
  --audit-border: var(--color-border, #e9ecef);
  --audit-text: var(--color-text-primary, #292827);
  --audit-text-secondary: var(--color-text-secondary, #7c7c7c);
  --audit-text-tertiary: #78827d;
  --audit-text-message: #303733;
  --audit-text-meta: #8a938e;
  --audit-text-meta-strong: #4e5a54;
  --audit-surface: var(--panel-background-color, #fff);
  --audit-surface-muted: #fbfcfc;
  --audit-surface-raised: #fff;
  --audit-surface-user: #f0faf7;
  --audit-header-start: #f6fcfa;
  --audit-shadow: 0 4px 18px rgb(28 50 43 / 5%);
  --audit-shadow-raised: 0 3px 12px rgb(38 53 48 / 5%);
  --audit-error-border: #e2c5c8;
  --audit-error-text: #8d5d64;
  --audit-error-title: #67484d;
  --audit-error-surface: #fff8f8;
  --ai-primary: var(--audit-primary);
  --ai-primary-dark: var(--audit-primary-dark);
  --ai-primary-light: var(--audit-primary-light);
  --ai-primary-light-2: var(--el-color-primary-light-8, #d1efe8);
  box-sizing: border-box;
}

:global(html.dark .chat-ai-audit-page) {
  --audit-text-tertiary: var(--color-text-secondary, #a3a6ad);
  --audit-text-message: var(--color-text-primary, #e5eaf3);
  --audit-text-meta: var(--el-text-color-placeholder, #8d9095);
  --audit-text-meta-strong: var(--el-text-color-regular, #cfd3dc);
  --audit-surface-muted: color-mix(in srgb, #fff 4%, var(--audit-surface));
  --audit-surface-raised: color-mix(in srgb, #fff 5%, var(--audit-surface));
  --audit-surface-user: color-mix(in srgb, var(--audit-primary) 12%, var(--audit-surface));
  --audit-header-start: color-mix(in srgb, var(--audit-primary) 8%, var(--audit-surface));
  --audit-shadow: 0 4px 18px rgb(0 0 0 / 26%);
  --audit-shadow-raised: 0 3px 12px rgb(0 0 0 / 24%);
  --audit-error-border: color-mix(in srgb, var(--el-color-danger) 38%, var(--audit-surface));
  --audit-error-text: var(--el-color-danger-dark-2, #f78989);
  --audit-error-title: var(--el-color-danger-dark-2, #f78989);
  --audit-error-surface: color-mix(in srgb, var(--el-color-danger) 10%, var(--audit-surface));
}

.audit-message-panel,
.audit-skeleton-card {
  overflow: hidden;
  border: 1px solid var(--audit-border, #e9ecef);
  border-radius: 12px;
  background: var(--audit-surface);
  box-shadow: var(--audit-shadow);
}

.audit-skeleton-card {
  box-sizing: border-box;
  padding: 24px;
}

.audit-section-icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border-radius: 10px;
  color: var(--audit-primary-dark);
  background: var(--audit-primary-light);
  font-size: 16px;
}

.audit-load-error {
  display: flex;
  min-height: 240px;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 24px;
  border: 1px dashed var(--audit-error-border);
  border-radius: 10px;
  color: var(--audit-error-text);
  background: var(--audit-error-surface);
  text-align: center;
  flex-direction: column;

  strong {
    color: var(--audit-error-title);
    font-size: 13px;
  }

  p {
    max-width: 440px;
    margin: 7px 0 14px;
    font-size: 11px;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }
}

.audit-owner__avatar {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border: 1px solid var(--audit-primary-border);
  border-radius: 8px;
  color: var(--audit-primary-dark);
  background: var(--audit-primary-light);
  font-size: 12px;
  font-weight: 700;

  &.is-large {
    width: 46px;
    height: 46px;
    flex-basis: 46px;
    border-radius: 12px;
    font-size: 16px;
  }
}

.audit-access-logged {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 5px;
  color: var(--audit-text-tertiary);
  font-size: 11px;

  .el-icon {
    display: grid;
    width: 18px;
    height: 18px;
    place-items: center;
    border-radius: 50%;
    color: var(--audit-primary-dark);
    background: var(--audit-primary-light);
    font-size: 10px;
  }
}

.audit-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;

  > header {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 14px;
    padding: 18px 20px;
    border: 1px solid var(--audit-border, #e9ecef);
    border-radius: 12px;
    background: linear-gradient(110deg, var(--audit-header-start) 0%, var(--audit-surface) 66%);
    box-shadow: var(--audit-shadow);

    h3 {
      margin: 0;
      overflow: hidden;
      color: var(--audit-text, #292827);
      font-size: 17px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    p {
      margin: 4px 0 0;
      color: var(--audit-text-secondary, #7c7c7c);
      font-size: 12px;
    }
  }
}

.audit-detail__identity {
  min-width: 0;
  flex: 1;
}

.audit-detail__metadata {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 9px;
  color: var(--audit-text-tertiary);
  font-size: 10px;
}

:deep(.audit-readonly-tag) {
  flex: 0 0 auto;
  border-radius: 999px;
}

.audit-message-panel__header {
  display: flex;
  min-height: 68px;
  align-items: center;
  gap: 11px;
  padding: 0 20px;
  border-bottom: 1px solid var(--audit-border, #e9ecef);
  background: var(--audit-surface-muted);

  > div {
    display: grid;
    gap: 3px;
  }

  strong {
    color: var(--audit-text, #292827);
    font-size: 14px;
    font-weight: 600;
  }

  span:not(.audit-section-icon) {
    color: var(--audit-text-secondary, #7c7c7c);
    font-size: 11px;
  }
}

.audit-message-panel > :deep(.el-empty) {
  min-height: 360px;
}

.audit-message-list {
  display: grid;
  align-content: start;
  gap: 16px;
  padding: 20px;
  background: linear-gradient(180deg, var(--audit-surface-muted) 0%, var(--audit-surface) 130px);
}

.audit-message {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: min(92%, 1080px);
  padding: 15px 17px;
  border: 1px solid var(--audit-border, #e9ecef);
  border-radius: 12px 12px 12px 4px;
  background: var(--audit-surface-raised);
  box-shadow: var(--audit-shadow-raised);

  &.is-user {
    width: fit-content;
    max-width: min(78%, 760px);
    margin-left: auto;
    border-color: var(--audit-primary-border);
    border-radius: 12px 12px 4px;
    background: var(--audit-surface-user);
  }
}

.audit-message__meta {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 8px;
  color: var(--audit-text-meta);
  font-size: 11px;

  strong {
    color: var(--audit-text-meta-strong);
    font-size: 12px;
    font-weight: 600;
  }
}

.audit-message__content {
  min-width: 0;
  color: var(--audit-text-message);
  font-size: 13px;
  line-height: 1.7;
  overflow-wrap: anywhere;

  > span {
    font-size: 13px;
    line-height: 1.65;
    white-space: pre-wrap;
  }
}

.audit-message__content :deep(.markdown-body) {
  max-width: 100%;

  h1,
  h2,
  h3,
  h4 {
    color: var(--audit-text);
    border-bottom-color: var(--audit-border);
  }

  hr {
    background-color: var(--audit-border);
  }

  blockquote {
    border-left-color: var(--audit-primary);
    color: var(--audit-text-secondary);
    background: var(--audit-primary-light);
  }

  table th,
  table td {
    border-color: var(--audit-border);
  }

  table th {
    color: var(--audit-text-secondary);
    background: var(--audit-surface-muted);
  }
}

:global(html.dark .chat-ai-audit-page .audit-message__content .markdown-body table tr) {
  border-top-color: var(--audit-border);
  background-color: transparent;
}

.audit-message__content :deep(table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
}

@media (max-width: 720px) {
  .audit-detail > header {
    flex-wrap: wrap;
    align-items: flex-start;
    padding: 16px;
  }

  :deep(.audit-readonly-tag) {
    display: none;
  }

  .audit-access-logged {
    width: 100%;
    padding-left: 60px;
  }

  .audit-message-panel__header {
    min-height: 64px;
    padding: 0 16px;
  }

  .audit-message-list {
    gap: 12px;
    padding: 12px;
  }

  .audit-message {
    max-width: 100%;
    padding: 13px 14px;

    &.is-user {
      max-width: 100%;
    }
  }
}
</style>
