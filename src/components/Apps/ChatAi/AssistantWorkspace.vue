<template>
  <section
    :class="[
      'assistant-workspace',
      {
        'is-standalone': standalone,
        'is-expanded': expanded,
        'is-compact': compact,
        'is-windowed': windowed
      }
    ]"
  >
    <header
      class="assistant-header"
      :aria-keyshortcuts="windowed && !expanded ? windowAdjustShortcuts : undefined"
      :aria-label="windowed && !expanded ? t('ChatAIWindowAdjustHint') : undefined"
      :tabindex="windowed && !expanded ? 0 : undefined"
      :title="windowed && !expanded ? t('ChatAIWindowAdjustHint') : undefined"
      @dblclick="handleHeaderDoubleClick"
      @keydown="handleHeaderKeyDown"
      @pointerdown="handleHeaderPointerDown"
    >
      <div class="assistant-header__brand">
        <AssistantMark :active="streaming" size="small" />
        <span class="brand-copy">
          <strong>{{ t('ChatAIName') }}</strong>
          <small v-if="busy || composerRecording">
            <i class="is-busy" />
            {{ activityLabel }}
          </small>
        </span>
      </div>

      <div class="assistant-header__actions" title="">
        <button
          class="header-icon"
          :aria-label="t('NewChat')"
          :disabled="navigationLocked"
          v-button-tooltip="navigationLocked ? t('ChatAIFinishCurrentTask') : t('NewChat')"
          type="button"
          @click="handleNew"
        >
          <el-icon><Plus /></el-icon>
        </button>
        <el-dropdown
          class="header-more-dropdown"
          popper-class="chat-ai-header-actions-dropdown"
          trigger="click"
          @command="handleHeaderAction"
        >
          <button
            ref="headerActionsToggle"
            class="header-icon"
            :aria-label="t('MoreActions')"
            v-button-tooltip="t('MoreActions')"
            type="button"
          >
            <el-icon><More /></el-icon>
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="history">
                <el-icon><Clock /></el-icon>
                <span>{{ t('History') }}</span>
              </el-dropdown-item>
              <el-dropdown-item
                v-if="!standalone && windowed"
                command="toggle-expand"
                :disabled="windowTransitioning"
                divided
              >
                <el-icon>
                  <component :is="expanded ? ScaleToOriginal : FullScreen" />
                </el-icon>
                <span>{{ expanded ? t('ChatAICompress') : t('ChatAIExpand') }}</span>
              </el-dropdown-item>
              <el-dropdown-item
                v-if="!standalone && windowed"
                command="reset-window"
                :disabled="windowTransitioning"
              >
                <el-icon><RefreshLeft /></el-icon>
                <span>{{ t('RestoreDefault') }}</span>
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <button
          v-if="!standalone"
          class="header-icon"
          :aria-label="t('Close')"
          v-button-tooltip="t('Close')"
          type="button"
          @click="emit('close')"
        >
          <el-icon><Close /></el-icon>
        </button>
      </div>
    </header>

    <div class="assistant-body">
      <div v-if="compact && historyOpen" class="mobile-backdrop" @click="historyOpen = false" />
      <ConversationPanel
        :id="historyPanelId"
        ref="conversationPanel"
        :active-id="activeConversationId"
        :conversations="conversations"
        :loading="loadingConversations"
        :navigation-locked="navigationLocked"
        :open="historyOpen"
        @close="historyOpen = false"
        @delete="handleDelete"
        @new="handleNew"
        @rename="handleRename"
        @select="selectConversation"
      />

      <main class="chat-stage" :inert="compact && historyOpen">
        <div ref="scrollArea" class="chat-scroll" @scroll="handleScroll">
          <div
            v-if="loadingMessages || (!initialized && loadingConversations)"
            class="message-loading"
          >
            <div v-for="item in 3" :key="item" class="message-loading__row">
              <span class="message-loading__avatar" />
              <span class="message-loading__lines"><i /><i /><i /></span>
            </div>
          </div>

          <section v-else-if="messageLoadFailed" class="message-load-error" role="alert">
            <span class="message-load-error__icon">
              <el-icon><Warning /></el-icon>
            </span>
            <h2>{{ t('ChatAILoadFailedTitle') }}</h2>
            <p>{{ t('ChatAILoadFailedDescription') }}</p>
            <button type="button" @click="retryLoadingMessages">
              {{ t('ChatAIRetryLoad') }}
            </button>
          </section>

          <div v-else-if="!visibleMessages.length" class="assistant-welcome">
            <h1>{{ t('ChatAIWelcomeTitle') }}</h1>
            <p>{{ t('ChatAIWelcomeDescription') }}</p>
            <div
              v-if="suggestions.length"
              :class="[
                'suggestion-grid',
                { 'is-one': suggestions.length === 1, 'is-two': suggestions.length === 2 }
              ]"
            >
              <button
                v-for="suggestion in suggestions"
                :key="suggestion.text"
                type="button"
                @click="fillSuggestion(suggestion.text)"
              >
                <span :class="['suggestion-icon', `tone-${suggestion.tone}`]">
                  <el-icon><component :is="suggestion.icon" /></el-icon>
                </span>
                <span>
                  <strong>{{ suggestion.title }}</strong>
                  <small>{{ suggestion.text }}</small>
                </span>
                <el-icon class="suggestion-arrow"><ArrowRight /></el-icon>
              </button>
            </div>
          </div>

          <div v-else class="message-list">
            <template
              v-for="item in visibleMessages"
              :key="item.version?.root_id || item._render_key || item.id"
            >
              <ChatMessage
                :approval="approval"
                :approval-processing="approvalProcessing"
                :assistant-name="t('ChatAIName')"
                :can-edit="!busy && features.branch"
                :can-regenerate="features.regenerate && item.id === latestAssistantMessageId"
                :message="item"
                :trace="traces[item.id] || []"
                @cancel-approval="handleCancelApproval"
                @branch="handleBranchMessage"
                @confirm-approval="handleConfirmApproval"
                @retry="handleRegenerateMessage"
                @select-version="selectAnswerVersion(item.version?.root_id, $event)"
              />
              <div
                v-if="conversationDisclaimerVisible && item.id === firstUserMessageId"
                class="conversation-disclaimer"
                role="status"
              >
                <el-icon class="conversation-disclaimer__icon"><Warning /></el-icon>
                <span>{{ t('ChatAIDisclaimer') }}</span>
                <button
                  type="button"
                  :aria-label="t('Close')"
                  v-button-tooltip="t('Close')"
                  @click="dismissConversationDisclaimer"
                >
                  <el-icon><Close /></el-icon>
                </button>
              </div>
            </template>
          </div>
        </div>

        <transition name="scroll-latest">
          <button
            v-if="showScrollToLatest"
            class="scroll-latest-button"
            type="button"
            :aria-label="t('ChatAIScrollToLatest')"
            v-button-tooltip="t('ChatAIScrollToLatest')"
            @click="handleScrollToLatest"
          >
            <el-icon><Bottom /></el-icon>
          </button>
        </transition>

        <footer class="composer-area">
          <div v-if="recoverableRun" class="recovery-banner">
            <span
              ><el-icon><Warning /></el-icon> {{ t('ChatAIRunRecovery') }}</span
            >
            <button type="button" @click="stopGeneration">{{ t('ChatAICancelTask') }}</button>
          </div>
          <ChatInput
            ref="composer"
            :active="active"
            :busy="busy"
            :disabled="awaitingApproval || recoverableRun"
            :draft-key="composerDraftKey"
            :page-context="currentPageContext"
            :page-context-enabled="pageContextEnabled"
            :stopping="stopping"
            :stop-disabled="approvalProcessing"
            @error="handleMicrophoneError"
            @attachment-error="handleAttachmentError"
            @recording-change="composerRecording = $event"
            @toggle-page-context="pageContextEnabled = !pageContextEnabled"
            @send="sendMessage"
            @stop="stopGeneration"
          />
        </footer>
      </main>
    </div>
  </section>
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
import {
  ArrowRight,
  Bottom,
  Close,
  Clock,
  Connection,
  FullScreen,
  Monitor,
  More,
  Plus,
  RefreshLeft,
  ScaleToOriginal,
  Setting,
  Warning
} from '@element-plus/icons-vue'
import { ElMessageBox } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import store from '@/store'
import { message } from '@/utils/vue/message'
import AssistantMark from './components/AssistantMark.vue'
import ConversationPanel from './components/ConversationPanel.vue'
import ChatInput from './components/ChitChat/ChatInput.vue'
import ChatMessage from './components/ChitChat/ChatMessage.vue'
import { useChatAi } from './composables/useChatAi'
import { capturePageContext, pageContextScope } from './utils/pageContext'
import { friendlyChatError } from './utils/failurePresentation'

const props = defineProps({
  active: {
    type: Boolean,
    default: true
  },
  expanded: {
    type: Boolean,
    default: false
  },
  compact: {
    type: Boolean,
    default: false
  },
  standalone: {
    type: Boolean,
    default: false
  },
  windowed: {
    type: Boolean,
    default: false
  },
  windowTransitioning: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'close',
  'expand',
  'compress',
  'reset-window',
  'window-drag-start',
  'window-keyboard-adjust'
])
const { t } = useI18n()
const historyPanelId = 'chat-ai-conversation-panel'
const windowAdjustShortcuts =
  'ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight'
const composer = ref(null)
const scrollArea = ref(null)
const conversationPanel = ref(null)
const headerActionsToggle = ref(null)
const historyOpen = ref(false)
const composerRecording = ref(false)
const route = useRoute()
const pageContextEnabled = ref(false)
const currentPageContext = computed(() => capturePageContext(route, store.getters.currentOrg))

watch(
  () => pageContextScope(route, store.getters.currentOrg),
  () => {
    pageContextEnabled.value = false
  },
  { flush: 'sync' }
)
const stickToBottom = ref(true)
const showScrollToLatest = ref(false)
const conversationDisclaimerVisible = ref(false)
let conversationDisclaimerTimer = null

const {
  conversations,
  activeConversationId,
  visibleMessages,
  latestAssistantMessageId,
  traces,
  approval,
  loadingConversations,
  loadingMessages,
  initialized,
  streaming,
  stopping,
  approvalProcessing,
  preparing,
  awaitingApproval,
  recoverableRun,
  busy,
  lastError,
  features,
  initialize,
  loadConversations,
  loadMessages,
  selectConversation: selectConversationState,
  newConversation,
  selectAnswerVersion,
  removeConversation,
  renameConversation,
  sendMessage: sendMessageState,
  stopGeneration,
  confirmApproval,
  rejectApproval,
  branchMessage,
  regenerateMessage,
  activateLifecycle,
  deactivateLifecycle
} = useChatAi({ onError: handleRequestError })

const firstUserMessageId = computed(() => {
  return visibleMessages.value.find((item) => item.role === 'user')?.id || ''
})
const activityLabel = computed(() => {
  if (stopping.value) return t('ChatAIStopping')
  if (composerRecording.value) return t('ChatAIRecording')
  if (approvalProcessing.value) return t('ChatAIExecuting')
  if (awaitingApproval.value) return t('ChatAIWaitingApproval')
  return t('ChatAIWorking')
})
const composerDraftKey = computed(() => {
  return activeConversationId.value || 'new'
})
const messageLoadFailed = computed(() => {
  const conversationFailed = activeConversationId.value && !visibleMessages.value.length
  const workspaceFailed = !initialized.value && !activeConversationId.value
  return Boolean(
    lastError.value &&
    !loadingConversations.value &&
    !loadingMessages.value &&
    (conversationFailed || workspaceFailed)
  )
})
const navigationLocked = computed(() => {
  return busy.value || composerRecording.value || loadingMessages.value
})

watch(
  () => props.compact,
  (compact) => {
    if (!compact) historyOpen.value = false
  }
)

function isHeaderControl(target) {
  return Boolean(
    target?.closest?.(
      'button, a, input, textarea, select, [role="button"], [contenteditable="true"]'
    )
  )
}

function handleHeaderPointerDown(event) {
  if (
    !props.windowed ||
    props.expanded ||
    props.windowTransitioning ||
    event.button !== 0 ||
    isHeaderControl(event.target)
  ) {
    return
  }
  emit('window-drag-start', event)
}

function handleHeaderDoubleClick(event) {
  if (!props.windowed || props.windowTransitioning || isHeaderControl(event.target)) return
  event.preventDefault()
  emit(props.expanded ? 'compress' : 'expand')
}

function handleHeaderKeyDown(event) {
  if (
    event.target !== event.currentTarget ||
    !props.windowed ||
    props.expanded ||
    props.windowTransitioning ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)
  ) {
    return
  }
  event.preventDefault()
  emit('window-keyboard-adjust', { key: event.key, resize: event.shiftKey })
}

function handleHeaderAction(command) {
  if (command === 'history') {
    historyOpen.value = !historyOpen.value
  } else if (command === 'toggle-expand') {
    emit(props.expanded ? 'compress' : 'expand')
  } else if (command === 'reset-window') {
    emit('reset-window')
  }
}

const suggestions = computed(() => {
  const permissions = new Set(store.getters.currentOrgPerms || [])
  return [
    {
      permission: 'assets.view_asset',
      icon: Monitor,
      tone: 'primary',
      title: t('ChatAISuggestionAssetsTitle'),
      text: t('ChatAISuggestionAssets')
    },
    {
      permission: 'assets.view_node',
      icon: Connection,
      tone: 'info',
      title: t('ChatAISuggestionNodesTitle'),
      text: t('ChatAISuggestionNodes')
    },
    {
      permission: 'assets.add_asset',
      icon: Setting,
      tone: 'warning',
      title: t('ChatAISuggestionCreateTitle'),
      text: t('ChatAISuggestionCreate')
    }
  ].filter((suggestion) => permissions.has(suggestion.permission))
})

function friendlyError(error) {
  return friendlyChatError(error, t)
}

function handleRequestError(error) {
  if (error?.name === 'AbortError') return
  message.error(friendlyError(error))
}

async function init() {
  await initialize()
  await nextTick()
  scrollToBottom(false)
  composer.value?.focus()
}

function focus() {
  composer.value?.focus()
}

async function selectConversation(id) {
  if (navigationLocked.value) {
    message.warning(t('ChatAIFinishCurrentTask'))
    return
  }
  dismissConversationDisclaimer()
  const selected = await selectConversationState(id)
  if (!selected) message.warning(t('ChatAIFinishCurrentTask'))
  await nextTick()
  scrollToBottom(false)
  composer.value?.focus()
}

function handleNew() {
  if (navigationLocked.value) {
    message.warning(t('ChatAIFinishCurrentTask'))
    return
  }
  const alreadyNew = !activeConversationId.value
  if (!newConversation()) {
    message.warning(t('ChatAIFinishCurrentTask'))
    return
  }
  dismissConversationDisclaimer()
  historyOpen.value = false
  nextTick(() => {
    if (alreadyNew) composer.value?.clear()
    composer.value?.focus()
  })
}

async function handleDelete(conversation) {
  if (conversation.id === activeConversationId.value && navigationLocked.value) {
    message.warning(t('ChatAIFinishCurrentTask'))
    return
  }
  try {
    await ElMessageBox.confirm(
      t('ChatAIDeleteConversationDescription', {
        title: conversation.title || t('ChatAIUntitledConversation')
      }),
      t('ChatAIDeleteConversation'),
      {
        confirmButtonText: t('Delete'),
        cancelButtonText: t('Cancel'),
        type: 'warning',
        modalClass: 'chat-ai-message-box-overlay'
      }
    )
    await removeConversation(conversation.id)
    composer.value?.discardDraft(conversation.id)
    await nextTick()
    composer.value?.focus()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    handleRequestError(error)
  }
}

async function handleRename(conversation, title) {
  try {
    await renameConversation(conversation.id, title)
  } catch (error) {
    handleRequestError(error)
  }
}

async function sendMessage(content, images, options) {
  stickToBottom.value = true
  const isFirstQuestion = visibleMessages.value.length === 0
  const onAccepted = options?.onAccepted
  const pageContext = pageContextEnabled.value
    ? capturePageContext(route, store.getters.currentOrg)
    : null
  await sendMessageState(content, images, {
    ...options,
    pageContext,
    onAccepted: () => {
      onAccepted?.()
      if (!isFirstQuestion) return
      showConversationDisclaimer()
    }
  })
  await nextTick()
  stickToBottom.value = true
  scrollToBottom(true, true)
}

function showConversationDisclaimer() {
  dismissConversationDisclaimer()
  conversationDisclaimerVisible.value = true
  conversationDisclaimerTimer = window.setTimeout(dismissConversationDisclaimer, 6000)
}

function dismissConversationDisclaimer() {
  if (conversationDisclaimerTimer) window.clearTimeout(conversationDisclaimerTimer)
  conversationDisclaimerTimer = null
  conversationDisclaimerVisible.value = false
}

async function handleBranchMessage(messageId, content) {
  stickToBottom.value = true
  const branched = await branchMessage(messageId, content)
  if (!branched) return
  await nextTick()
  scrollToBottom(true, true)
}

function handleRegenerateMessage(messageId) {
  return regenerateMessage(messageId)
}

function fillSuggestion(content) {
  composer.value?.setValue(content)
}

async function retryLoadingMessages() {
  if (loadingConversations.value || loadingMessages.value) return
  if (activeConversationId.value) await loadMessages(activeConversationId.value)
  else await initialize()
  await nextTick()
  if (!lastError.value) {
    scrollToBottom(false)
    composer.value?.focus()
  }
}

function handleMicrophoneError() {
  message.warning(t('ChatAIMicrophonePermission'))
}

function handleAttachmentError(detail) {
  message.warning(detail)
}

async function handleConfirmApproval(approvalInputs = {}) {
  try {
    const result = await confirmApproval(approvalInputs)
    if (['approved', 'consumed'].includes(result?.status)) message.success(t('ChatAIExecuting'))
    else if (result?.result?.ok) message.success(t('ChatAIExecutionSucceeded'))
    else message.warning(t('ChatAIExecutionIssue'))
  } catch {
    // The composable already surfaces a precise error.
  }
}

async function handleCancelApproval() {
  try {
    await rejectApproval()
    message.info(t('ChatAIExecutionCancelled'))
  } catch {
    // The composable already surfaces a precise error.
  }
}

function handleScroll() {
  const element = scrollArea.value
  if (!element) return
  stickToBottom.value = element.scrollHeight - element.scrollTop - element.clientHeight < 100
  showScrollToLatest.value = !stickToBottom.value && visibleMessages.value.length > 0
}

function handleScrollToLatest() {
  stickToBottom.value = true
  showScrollToLatest.value = false
  scrollToBottom(true, true)
}

function scrollToBottom(smooth = true, force = false) {
  if (!force && !stickToBottom.value && smooth) return
  const element = scrollArea.value
  if (!element) return
  if (force || !smooth) {
    element.scrollTop = element.scrollHeight
    stickToBottom.value = true
    showScrollToLatest.value = false
    return
  }
  element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' })
}

function handleShortcut(event) {
  if (!props.active || event.defaultPrevented) return
  if (event.key === 'Escape' && historyOpen.value) {
    event.preventDefault()
    historyOpen.value = false
    return
  }
  if (event.key === 'Escape' && !props.standalone) {
    event.preventDefault()
    emit('close')
    return
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    handleNew()
  }
}

let shortcutListening = false
let workspaceSuspended = false

function attachShortcut() {
  if (shortcutListening || !props.active) return
  window.addEventListener('keydown', handleShortcut)
  shortcutListening = true
}

function detachShortcut() {
  if (!shortcutListening) return
  window.removeEventListener('keydown', handleShortcut)
  shortcutListening = false
}

function suspendWorkspace() {
  if (workspaceSuspended) return
  workspaceSuspended = true
  detachShortcut()
  deactivateLifecycle()
}

async function resumeWorkspace() {
  if (!workspaceSuspended) {
    attachShortcut()
    return
  }
  workspaceSuspended = false
  attachShortcut()
  await activateLifecycle()
}

watch(
  () =>
    visibleMessages.value
      .map((item) => {
        const traceState = (traces.value[item.id] || [])
          .map((trace) => `${trace.id}:${trace.status}`)
          .join(',')
        return `${item.id}:${item.content.length}:${item.status}:${item.result_cards?.length || 0}:${traceState}`
      })
      .join('|') + `|approval:${approval.value?.id || ''}:${approval.value?.status || ''}`,
  async () => {
    await nextTick()
    scrollToBottom(streaming.value)
  }
)

watch(
  () => props.expanded,
  async () => {
    await nextTick()
    scrollToBottom(false)
  }
)

watch(
  () => props.active,
  (active) => {
    if (!active) {
      historyOpen.value = false
      detachShortcut()
      return
    }
    if (!workspaceSuspended) attachShortcut()
  }
)

watch(historyOpen, async (open) => {
  await nextTick()
  if (open) conversationPanel.value?.focusSearch()
  else if (props.active) headerActionsToggle.value?.focus()
})

onMounted(() => {
  attachShortcut()
})

onActivated(() => {
  resumeWorkspace()
})

onDeactivated(suspendWorkspace)
onBeforeUnmount(() => {
  dismissConversationDisclaimer()
  suspendWorkspace()
})

defineExpose({ init, focus, newConversation: handleNew })
</script>

<style lang="scss" scoped>
:global(.chat-ai-message-box-overlay) {
  z-index: 3000 !important;
}

.assistant-workspace {
  --ai-header-height: 52px;
  --ai-primary: var(--el-color-primary, #1ab394);
  --ai-primary-dark: var(--el-color-primary-dark-2, #148f76);
  --ai-primary-light: var(--el-color-primary-light-9, #e8f7f3);
  --ai-primary-light-2: var(--el-color-primary-light-8, #d1efe8);
  --ai-text: var(--color-text-primary, #292827);
  --ai-text-secondary: var(--color-text-secondary, #7c7c7c);
  --ai-border: var(--color-border, #e9ecef);
  --ai-surface: #fff;
  --ai-surface-muted: #f7f9f8;
  --ai-surface-hover: #f1f7f5;
  --ai-warning-surface: #fff9ef;
  --ai-warning-surface-hover: #f9ebd3;
  --ai-warning-border: #f0d6aa;
  --ai-warning-text: #7c5b31;
  --ai-warning-icon: #b8792c;
  --ai-skeleton-from: #e9eaf0;
  --ai-skeleton-via: #f5f6f9;
  --ai-radius-xs: 6px;
  --ai-radius-sm: 8px;
  --ai-radius-md: 10px;
  --ai-radius-lg: 12px;
  --ai-focus-ring: 0 0 0 3px rgb(26 179 148 / 16%);
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--ai-text);
  background: var(--ai-surface);
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB',
    'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif;
  font-size: 14px;
  flex-direction: column;
  user-select: text;
}

:global(html.dark .assistant-workspace) {
  --ai-surface: var(--panel-background-color, #1d1e1f);
  --ai-surface-muted: color-mix(in srgb, #fff 6%, var(--ai-surface));
  --ai-surface-hover: color-mix(in srgb, #fff 9%, var(--ai-surface));
  --ai-warning-surface: color-mix(in srgb, var(--color-warning, #f8ac59) 12%, var(--ai-surface));
  --ai-warning-surface-hover: color-mix(
    in srgb,
    var(--color-warning, #f8ac59) 20%,
    var(--ai-surface)
  );
  --ai-warning-border: color-mix(in srgb, var(--color-warning, #f8ac59) 32%, var(--ai-surface));
  --ai-warning-text: var(--color-warning, #f8ac59);
  --ai-warning-icon: var(--color-warning, #f8ac59);
  --ai-skeleton-from: color-mix(in srgb, #fff 5%, var(--ai-surface));
  --ai-skeleton-via: color-mix(in srgb, #fff 12%, var(--ai-surface));
}

.assistant-workspace button:focus-visible {
  outline: 2px solid rgb(26 179 148 / 42%);
  outline-offset: 2px;
}

.assistant-workspace,
.assistant-workspace :deep(*) {
  box-sizing: border-box;
}

.assistant-header {
  position: relative;
  z-index: 20;
  display: flex;
  height: var(--ai-header-height);
  min-height: var(--ai-header-height);
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid var(--ai-border);
  background: var(--ai-surface);

  &__brand,
  &__actions {
    display: flex;
    align-items: center;
  }

  &__brand {
    min-width: 0;
    gap: 8px;
  }

  &__actions {
    gap: 4px;
  }
}

.assistant-workspace.is-windowed:not(.is-expanded) .assistant-header {
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.assistant-workspace.is-windowed:not(.is-expanded) .assistant-header:focus-visible {
  z-index: 41;
  outline: 2px solid rgb(26 179 148 / 42%);
  outline-offset: -2px;
}

.brand-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;

  strong {
    overflow: hidden;
    color: var(--ai-text);
    font-size: 14px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ai-text-secondary);
    font-size: 11px;

    i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--ai-primary);

      &.is-busy {
        background: var(--ai-primary);
        animation: status-pulse 1.5s ease-in-out infinite;
      }
    }
  }
}

.header-icon {
  display: grid;
  width: 30px;
  height: 30px;
  padding: 0;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--ai-text-secondary);
  background: transparent;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.18s ease;

  &:hover:not(:disabled) {
    color: var(--ai-primary-dark);
    border-color: var(--ai-primary-light-2);
    background: var(--ai-primary-light);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
}

.header-more-dropdown {
  display: inline-flex;
}

.assistant-body {
  position: relative;
  display: flex;
  min-height: 0;
  flex: 1;
}

.chat-stage {
  position: relative;
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  background: var(--ai-surface);
}

.chat-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgb(86 92 122 / 17%) transparent;
}

.message-list {
  width: 100%;
  padding: 12px 0 16px;
}

.conversation-disclaimer {
  display: flex;
  width: min(760px, calc(100% - 36px));
  align-items: flex-start;
  gap: 8px;
  margin: -2px auto 10px;
  padding: 8px 10px;
  border: 1px solid var(--ai-warning-border);
  border-radius: var(--ai-radius-sm);
  color: var(--ai-warning-text);
  background: var(--ai-warning-surface);
  font-size: 11px;
  line-height: 1.55;
  text-align: left;

  &__icon {
    flex: 0 0 auto;
    margin-top: 1px;
    color: var(--ai-warning-icon);
    font-size: 14px;
  }

  span {
    min-width: 0;
    flex: 1;
  }

  button {
    display: grid;
    width: 20px;
    height: 20px;
    flex: 0 0 20px;
    padding: 0;
    place-items: center;
    border: 0;
    border-radius: var(--ai-radius-xs);
    color: var(--ai-warning-text);
    background: transparent;
    cursor: pointer;

    &:hover {
      background: var(--ai-warning-surface-hover);
    }
  }
}

.scroll-anchor {
  width: 1px;
  height: 1px;
}

.composer-area {
  position: relative;
  z-index: 10;
  padding: 6px 14px 10px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ai-surface) 72%, transparent),
    var(--ai-surface) 14px
  );
}

.scroll-latest-button {
  position: absolute;
  z-index: 12;
  right: 50%;
  bottom: 108px;
  display: grid;
  width: 32px;
  height: 32px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--ai-border);
  border-radius: 50%;
  color: var(--ai-text-secondary);
  background: var(--ai-surface);
  box-shadow: 0 6px 18px rgb(27 45 39 / 14%);
  cursor: pointer;
  transform: translateX(50%);

  &:hover {
    color: var(--ai-primary-dark);
    border-color: var(--ai-primary);
    background: var(--ai-primary-light);
  }
}

.scroll-latest-enter-active,
.scroll-latest-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.scroll-latest-enter-from,
.scroll-latest-leave-to {
  opacity: 0;
  transform: translate(50%, 6px);
}

.recovery-banner {
  display: flex;
  width: min(100%, 780px);
  min-height: 34px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 auto 7px;
  padding: 6px 9px 6px 11px;
  border: 1px solid var(--ai-warning-border);
  border-radius: 11px;
  color: var(--ai-warning-text);
  background: var(--ai-warning-surface);
  font-size: 11px;

  span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  button {
    padding: 4px 8px;
    border: 1px solid var(--ai-warning-border);
    border-radius: var(--ai-radius-xs);
    color: var(--ai-warning-text);
    background: var(--ai-surface);
    cursor: pointer;
    font-size: 11px;
  }
}

.assistant-welcome {
  display: flex;
  width: min(760px, calc(100% - 38px));
  min-height: 100%;
  align-items: center;
  justify-content: center;
  margin: 0 auto;
  padding: 24px 0;
  text-align: center;
  flex-direction: column;

  h1 {
    margin: 0 0 8px;
    color: var(--ai-text);
    font-size: clamp(20px, 2vw, 24px);
    font-weight: 500;
    line-height: 1.25;
  }

  > p {
    max-width: 560px;
    margin: 0;
    color: var(--ai-text-secondary);
    font-size: 12px;
    line-height: 1.7;
  }
}

.suggestion-grid {
  display: grid;
  width: 100%;
  margin-top: 18px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;

  &.is-one {
    max-width: 280px;
    grid-template-columns: minmax(0, 1fr);
  }

  &.is-two {
    max-width: 540px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  button {
    display: flex;
    min-width: 0;
    min-height: 64px;
    align-items: center;
    gap: 9px;
    padding: 9px 10px;
    border: 1px solid var(--ai-border);
    border-radius: var(--ai-radius-md);
    color: var(--ai-text-secondary);
    background: var(--ai-surface);
    cursor: pointer;
    text-align: left;
    box-shadow: 0 2px 7px rgb(34 52 46 / 4%);
    transition:
      border-color 0.2s ease,
      background 0.2s ease,
      box-shadow 0.2s ease,
      transform 0.2s ease;

    &:hover {
      border-color: var(--ai-primary);
      background: var(--ai-primary-light);
      box-shadow: 0 8px 20px rgb(20 143 118 / 10%);
      transform: translateY(-1px);

      .suggestion-arrow {
        opacity: 1;
        transform: translateX(0);
      }
    }

    > span:nth-child(2) {
      display: flex;
      min-width: 0;
      flex: 1;
      flex-direction: column;
      gap: 4px;
    }

    strong,
    small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    strong {
      color: var(--ai-text);
      font-size: 12px;
      font-weight: 700;
    }

    small {
      display: -webkit-box;
      color: var(--ai-text-secondary);
      font-size: 11px;
      line-height: 1.45;
      white-space: normal;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
  }
}

.suggestion-icon {
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  place-items: center;
  border-radius: var(--ai-radius-sm);
  font-size: 14px;

  &.tone-primary {
    color: var(--ai-primary-dark);
    background: var(--ai-primary-light);
  }

  &.tone-info {
    color: var(--color-primary, #299f98);
    background: var(--ai-primary-light);
  }

  &.tone-warning {
    color: var(--ai-warning-text);
    background: var(--ai-warning-surface);
  }
}

.suggestion-arrow {
  color: var(--ai-primary);
  opacity: 0;
  transform: translateX(-4px);
  transition: all 0.2s ease;
}

.message-loading {
  width: min(100%, 840px);
  margin: 0 auto;
  padding: 35px 24px;

  &__row {
    display: flex;
    gap: 12px;
    margin-bottom: 30px;
  }

  &__avatar {
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
    border-radius: 10px;
    background: var(--ai-skeleton-from);
  }

  &__lines {
    display: flex;
    width: 62%;
    flex-direction: column;
    gap: 8px;

    i {
      height: 8px;
      border-radius: 8px;
      background: linear-gradient(
        90deg,
        var(--ai-skeleton-from),
        var(--ai-skeleton-via),
        var(--ai-skeleton-from)
      );
      background-size: 220% 100%;
      animation: skeleton 1.5s linear infinite;

      &:nth-child(2) {
        width: 85%;
      }

      &:nth-child(3) {
        width: 44%;
      }
    }
  }
}

.message-load-error {
  display: flex;
  width: min(440px, calc(100% - 36px));
  min-height: 100%;
  align-items: center;
  justify-content: center;
  margin: 0 auto;
  padding: 32px 0;
  color: var(--ai-text-secondary);
  text-align: center;
  flex-direction: column;

  &__icon {
    display: grid;
    width: 44px;
    height: 44px;
    margin-bottom: 13px;
    place-items: center;
    border-radius: var(--ai-radius-lg);
    color: var(--ai-warning-text);
    background: var(--ai-warning-surface);
    font-size: 20px;
  }

  h2 {
    margin: 0;
    color: var(--ai-text);
    font-size: 15px;
    font-weight: 600;
  }

  p {
    max-width: 360px;
    margin: 7px 0 16px;
    font-size: 11px;
    line-height: 1.65;
  }

  button {
    height: 34px;
    padding: 0 14px;
    border: 1px solid var(--ai-primary);
    border-radius: var(--ai-radius-sm);
    color: #fff;
    background: var(--ai-primary);
    cursor: pointer;
    font-size: 11px;
    font-weight: 600;

    &:hover {
      border-color: var(--ai-primary-dark);
      background: var(--ai-primary-dark);
    }
  }
}

.mobile-backdrop {
  display: none;
}

.is-compact {
  :deep(.conversation-panel) {
    position: absolute;
    z-index: 31;
    top: 0;
    bottom: 0;
    left: 0;
    width: min(78%, 264px);
    transform: translateX(-105%);
    visibility: hidden;
    box-shadow: 20px 0 50px rgb(29 33 55 / 17%);
    transition:
      transform 0.25s ease,
      visibility 0s linear 0.25s;

    &.is-open {
      transform: translateX(0);
      visibility: visible;
      transition-delay: 0s;
    }
  }

  .mobile-backdrop {
    position: absolute;
    z-index: 30;
    display: block;
    inset: 0;
    background: rgb(27 30 45 / 18%);
    backdrop-filter: blur(2px);
  }

  :deep(.icon-button.mobile-close) {
    display: inline-grid;
  }

  .assistant-welcome {
    padding-top: 25px;
  }

  .suggestion-grid {
    grid-template-columns: 1fr;

    button {
      min-height: 54px;
    }
  }
}

@keyframes status-pulse {
  50% {
    opacity: 0.45;
  }
}

@keyframes skeleton {
  to {
    background-position: -220% 0;
  }
}

@media (max-width: 760px) {
  .mobile-backdrop {
    position: absolute;
    z-index: 29;
    display: block;
    inset: 0;
    background: rgb(27 30 45 / 18%);
    backdrop-filter: blur(2px);
  }

  .assistant-header {
    padding-right: 10px;
    padding-left: 10px;
  }

  .composer-area {
    padding-right: 10px;
    padding-left: 10px;
  }

  .suggestion-grid {
    grid-template-columns: 1fr;

    button {
      min-height: 54px;
    }
  }
}

@media (max-width: 480px) {
  .brand-copy {
    display: none;
  }

  .assistant-header__actions {
    gap: 4px;
  }

  .header-icon {
    width: 32px;
    height: 32px;
  }
}

@media (max-height: 650px) {
  .assistant-welcome {
    padding-top: 20px;
  }

  .suggestion-grid {
    margin-top: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  * {
    scroll-behavior: auto !important;
    animation: none !important;
    transition: none !important;
  }
}
</style>
