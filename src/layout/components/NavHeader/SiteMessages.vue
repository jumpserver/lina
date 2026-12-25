<template>
  <Teleport v-if="triggerTarget" :to="triggerTarget">
    <button
      ref="trigger"
      v-button-tooltip="!show && messageLabel"
      class="header-menu-trigger message-trigger"
      :class="{ 'focus-restored': focusRestored }"
      type="button"
      :aria-label="messageLabel"
      :aria-expanded="show"
      aria-haspopup="dialog"
      @blur="focusRestored = false"
      @click="toggleDrawer"
    >
      <el-badge
        :hidden="unreadMsgCount === 0"
        :max="99"
        :value="unreadMsgCount"
        size="small"
        type="primary"
      >
        <svg-icon icon-class="nav-bell" />
        <span v-if="reconnecting" class="message-disconnected" aria-hidden="true">!</span>
      </el-badge>
    </button>
    <el-drawer
      v-model="show"
      :append-to-body="true"
      :before-close="handleClose"
      :modal="true"
      :lock-scroll="false"
      :show-close="false"
      :size="width"
      :title="$tc('SiteMessage')"
      class="site-msg-drawer"
      modal-class="site-msg-modal"
      header-class="site-msg-header"
      body-class="site-msg-body"
      @open="getMessages()"
      @close-auto-focus="onCloseAutoFocus"
    >
      <template #header="{ close }">
        <span class="msg-header-title">{{ $t('SiteMessage') }}</span>
        <div class="msg-header-right">
          <button
            type="button"
            v-if="unreadMsgCount !== 0"
            class="msg-list-all-read-btn"
            @click.stop="oneClickRead(messages)"
          >
            {{ $t('AllClickRead') }}
          </button>
          <button
            type="button"
            class="msg-header-close"
            :aria-label="$t('Close')"
            v-button-tooltip="$t('Close')"
            @click="close"
          >
            <el-icon><Close /></el-icon>
          </button>
        </div>
      </template>
      <div v-if="reconnecting" class="message-connection-status" role="status">
        <span>{{ $t('SiteMessageReconnecting') }}</span>
        <el-button text :loading="loading" @click="getMessages(1)">{{ $t('Refresh') }}</el-button>
      </div>
      <div ref="messageList" v-loading="loading" class="msg-content" :aria-busy="loading">
        <div v-if="loadFailed" class="msg-empty" role="alert">
          <span>{{ $t('LoadFailed') }}</span>
          <el-button @click="getMessages()">{{ $t('Retry') }}</el-button>
        </div>
        <div v-else-if="messages.length" class="msg-list">
          <div
            v-for="msg of messages"
            :key="msg.id"
            class="msg-item"
            :class="{ 'is-read': msg['has_read'] }"
          >
            <div class="msg-item__head">
              <span v-if="!msg['has_read']" class="msg-item__dot" />
              <button type="button" class="msg-item__subject" @click="showMsgDetail(msg)">
                {{ msg.content.subject }}
              </button>
              <span class="msg-item__meta">
                <button
                  type="button"
                  v-if="!msg['has_read']"
                  class="msg-item__read"
                  @click.stop="markAsRead([msg])"
                >
                  {{ $t('MarkAsRead') }}
                </button>
                <span>{{ formatDate(msg.date_created) }}</span>
              </span>
            </div>
            <div class="msg-item__preview">{{ stripMarkdown(msg.content.message) }}</div>
          </div>
        </div>
        <div v-else-if="!loading" class="msg-empty">
          <svg-icon icon-class="remind" class="msg-empty__icon" />
          <span>{{ $t('NoUnreadMsg') }}</span>
        </div>
      </div>
      <el-pagination
        v-if="unreadMsgCount > 0"
        class="msg-pagination"
        :current-page="currentPage"
        :page-size="pageSize"
        :total="unreadMsgCount"
        :pager-count="5"
        :disabled="loading"
        size="small"
        layout="total, prev, pager, next"
        @update:current-page="getMessages"
      />
    </el-drawer>

    <Dialog
      v-if="msgDetailVisible"
      v-model:visible="msgDetailVisible"
      :close-on-click-modal="false"
      :confirm-title="$tc('MarkAsRead')"
      :title="currentMsg.content.subject"
      @cancel="cancelRead"
      @close="markAsRead([currentMsg])"
      @confirm="markAsRead([currentMsg])"
    >
      <div class="msg-detail">
        <div class="msg-detail-txt" @click.capture="handleMessageContentClick">
          <span class="msg-detail-time">{{ formatDate(currentMsg.date_created) }}</span>
          <MarkdownRenderer
            class="markdown-body"
            :html="true"
            :source="currentMsg.content.message"
          />
        </div>
      </div>
    </Dialog>
  </Teleport>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import Dialog from '@/components/Dialog'
import 'github-markdown-css/github-markdown-light.css'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { getMomentLocale } from '@/i18n/moment'
import { webSessionLockState, refreshWebSessionLock } from '@/composables/useWebSessionLock'

const MarkdownRenderer = defineAsyncComponent(
  () => import('@/components/Widgets/MarkdownRenderer/index.vue')
)

export default {
  name: 'SiteMessages',
  components: {
    Dialog,
    MarkdownRenderer
  },
  props: {
    triggerTarget: { type: Object, default: null }
  },
  data() {
    return {
      show: false,
      focusRestored: false,
      messages: [],
      currentPage: 1,
      pageSize: 15,
      loading: false,
      loadFailed: false,
      messageRequestId: 0,
      msgDetailVisible: false,
      currentMsg: null,
      unreadMsgCount: 0,
      markingMessageIds: [],
      pendingPopupMessages: [],
      popupMessageIds: new Set(),
      siteMsgSocket: null,
      siteMsgReconnectTimer: null,
      siteMsgRetryDelay: 1000,
      siteMsgRetryCount: 0,
      siteMsgDisposed: false
    }
  },
  computed: {
    reconnecting() {
      return this.siteMsgRetryCount >= 3
    },
    messageLabel() {
      const parts = [this.$t('SiteMessageList')]
      if (this.unreadMsgCount) parts.push(this.unreadMsgCount)
      if (this.reconnecting) parts.push(this.$t('SiteMessageReconnecting'))
      return parts.join(' · ')
    },
    webSessionUsable() {
      return (
        webSessionLockState.ready &&
        Boolean(webSessionLockState.session) &&
        !webSessionLockState.loggingOut &&
        !webSessionLockState.logoutAt
      )
    },
    canSubscribe() {
      return this.webSessionUsable && !webSessionLockState.locked
    },
    width() {
      return this.$store.state.app.device === 'mobile' ? '100%' : '450px'
    }
  },
  watch: {
    webSessionUsable(usable) {
      if (usable) this.enablePullMsgCount()
      else this.disconnectSiteMessages()
    },
    canSubscribe(usable) {
      if (usable) this.subscribeToAnnouncements()
    },
    msgDetailVisible(visible) {
      if (!visible) this.$nextTick(() => this.showNextPopupMessage())
    },
    '$route.fullPath'() {
      this.show = false
      this.msgDetailVisible = false
    }
  },
  mounted() {
    this.enablePullMsgCount()
  },
  beforeUnmount() {
    this.siteMsgDisposed = true
    this.disconnectSiteMessages()
  },
  methods: {
    handleClose() {
      this.show = false
    },
    async onCloseAutoFocus() {
      // Element Plus emits this event just before returning focus to the trigger.
      await this.$nextTick()
      this.focusRestored = document.activeElement === this.$refs.trigger
    },
    toggleDrawer() {
      this.show = !this.show
    },
    showMsgDetail(msg) {
      this.pendingPopupMessages = this.pendingPopupMessages.filter((item) => item.id !== msg.id)
      if (msg.content?.display_mode === 'popup') this.popupMessageIds.add(msg.id)
      this.currentMsg = msg
      this.msgDetailVisible = true
    },
    queuePopupMessage(msg) {
      if (
        typeof msg?.id !== 'string' ||
        !msg.id ||
        msg.has_read ||
        msg.content?.display_mode !== 'popup' ||
        typeof msg.content.subject !== 'string' ||
        typeof msg.content.message !== 'string' ||
        this.popupMessageIds.has(msg.id)
      ) {
        return
      }

      this.popupMessageIds.add(msg.id)
      if (this.msgDetailVisible && this.currentMsg?.id === msg.id) return
      this.pendingPopupMessages.push(msg)
      this.showNextPopupMessage()
    },
    showNextPopupMessage() {
      if (this.msgDetailVisible || !this.pendingPopupMessages.length) return
      this.showMsgDetail(this.pendingPopupMessages.shift())
    },
    // 列表预览：正文是 Markdown（工单类还含 HTML 片段），这里剥离标记语法/标签，
    // 得到干净的纯文本用于 1~2 行预览，避免像详情那样把 # / ** 直接暴露出来。
    stripMarkdown(text) {
      if (!text) return ''
      return String(text)
        .replace(/<[^>]+>/g, ' ') // HTML 标签
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 图片
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // 链接 → 文本
        .replace(/^\s{0,3}#{1,6}\s*/gm, '') // 标题
        .replace(/\*\*([^*]+)\*\*/g, '$1') // 粗体
        .replace(/\*([^*]+)\*/g, '$1') // 斜体
        .replace(/`([^`]+)`/g, '$1') // 行内代码
        .replace(/^\s{0,3}>\s?/gm, '') // 引用
        .replace(/^\s{0,3}[-*+]\s+/gm, '') // 列表符号
        .replace(/\s+/g, ' ') // 折叠空白
        .trim()
    },
    async getMessages(page = this.currentPage) {
      const requestId = ++this.messageRequestId
      const url = '/api/v1/notifications/site-messages/'
      const params = { offset: (page - 1) * this.pageSize, limit: this.pageSize, has_read: false }
      this.currentPage = page
      this.loading = true
      this.loadFailed = false
      try {
        const resp = await this.$axios.get(url, { params })
        if (requestId !== this.messageRequestId) return
        this.unreadMsgCount = resp.count
        const lastPage = Math.max(1, Math.ceil(resp.count / this.pageSize))
        if (page > lastPage) return this.getMessages(lastPage)
        this.messages = resp.results
        this.$refs.messageList?.scrollTo({ top: 0 })
      } catch {
        if (requestId === this.messageRequestId) this.loadFailed = true
      } finally {
        if (requestId === this.messageRequestId) this.loading = false
      }
    },
    formatDate(s) {
      if (!s) {
        return ''
      }
      const d = new Date(s)
      const now = new Date()
      if (now.getTime() - d.getTime() > 3600 * 24 * 7 * 1000) {
        return toSafeLocalDateStr(s)
      } else {
        return this.$moment(d).locale(getMomentLocale(this.$i18n.locale)).fromNow()
      }
    },
    oneClickRead(msgs) {
      this.$confirm(this.$tc('OneClickReadMsg'), this.$tc('Info'), {
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
        beforeClose: async (action, instance, done) => {
          if (action !== 'confirm') return done()
          this.markAsReadAll(msgs)
          done()
        }
      }).catch(() => {
        /* 取消*/
      })
    },
    async handleMessageContentClick(event) {
      const anchor = event.composedPath().find((element) => element?.nodeName === 'A')
      if (!anchor || !this.currentMsg) return

      const href = anchor.getAttribute('href')
      if (!href) return

      let url
      try {
        url = new URL(href, window.location.href)
      } catch {
        return
      }

      const openInNewTab = anchor.target === '_blank' || event.ctrlKey || event.metaKey
      const currentMsg = this.currentMsg

      event.preventDefault()
      this.msgDetailVisible = false
      this.markAsRead([currentMsg])

      if (openInNewTab) {
        window.open(url.href, '_blank', 'noopener,noreferrer')
        return
      }

      // 先让 Dialog 完成卸载，再执行导航，避免 Hash 路由切换与弹窗关闭竞争。
      await this.$nextTick()

      const routerBase = this.$router.options.history.base.replace(/\/$/, '')
      const targetBase = url.pathname.replace(/\/$/, '')
      const isLinaRoute =
        url.origin === window.location.origin &&
        targetBase === routerBase &&
        url.hash.startsWith('#/')

      if (isLinaRoute) {
        try {
          await this.$router.push(url.hash.slice(1))
        } catch {
          window.location.assign(url.href)
        }
        return
      }

      window.location.assign(url.href)
    },
    markAsReadAll(msgs) {
      const url = `/api/v1/notifications/site-messages/mark-as-read-all/`
      return this.$axios
        .patch(url, {})
        .then((res) => {
          this.pendingPopupMessages = []
          this.msgDetailVisible = false
          return this.getMessages()
        })
        .catch((err) => {
          this.$message(err.detail)
        })
    },
    markAsRead(msgs) {
      const url = `/api/v1/notifications/site-messages/mark-as-read/`
      const msgIds = [
        ...new Set(msgs.filter((item) => item && !item.has_read).map((item) => item.id))
      ].filter((id) => !this.markingMessageIds.includes(id))
      if (!msgIds.length) {
        if (msgs.some((msg) => msg?.id === this.currentMsg?.id)) this.msgDetailVisible = false
        return
      }

      this.markingMessageIds.push(...msgIds)
      return this.$axios
        .patch(url, { ids: msgIds })
        .then((res) => {
          this.pendingPopupMessages = this.pendingPopupMessages.filter(
            (msg) => !msgIds.includes(msg.id)
          )
          if (msgIds.includes(this.currentMsg?.id)) this.msgDetailVisible = false
          return this.getMessages()
        })
        .catch((err) => {
          this.$message(err.detail)
        })
        .finally(() => {
          this.markingMessageIds = this.markingMessageIds.filter((id) => !msgIds.includes(id))
        })
    },
    cancelRead() {
      this.msgDetailVisible = false
    },
    disconnectSiteMessages() {
      clearTimeout(this.siteMsgReconnectTimer)
      this.siteMsgReconnectTimer = null
      this.siteMsgRetryDelay = 1000
      this.siteMsgRetryCount = 0
      const ws = this.siteMsgSocket
      this.siteMsgSocket = null
      if (ws) {
        ws.onclose = null
        ws.onerror = null
        ws.onopen = null
        ws.onmessage = null
        ws.close()
      }
    },
    subscribeToAnnouncements() {
      if (this.canSubscribe && this.siteMsgSocket?.readyState === WebSocket.OPEN) {
        this.siteMsgSocket.send(JSON.stringify({ type: 'subscribe_announcement' }))
      }
    },
    enablePullMsgCount() {
      if (this.siteMsgDisposed || !this.webSessionUsable || this.siteMsgSocket) return
      const scheme = document.location.protocol === 'https:' ? 'wss' : 'ws'
      const port = document.location.port ? ':' + document.location.port : ''
      const url = '/ws/notifications/site-msg/'
      const wsURL = scheme + '://' + document.location.hostname + port + url

      const ws = new WebSocket(wsURL)
      this.siteMsgSocket = ws
      ws.onopen = (event) => {
        this.siteMsgRetryDelay = 1000
        this.siteMsgRetryCount = 0
        this.subscribeToAnnouncements()
        this.$log.debug('Websocket connected: ', event)
      }
      ws.onmessage = (event) => {
        if (this.siteMsgSocket !== ws || !this.webSessionUsable) return
        try {
          const data = JSON.parse(event.data)
          if (data.type === 'announcement') {
            this.$store.commit('settings/SET_ANNOUNCEMENT', data)
            return
          }
          this.$log.debug('Data: ', data)
          const unreadCount = data['unread_count']
          if (unreadCount !== undefined) {
            this.unreadMsgCount = unreadCount
          }
          if (data.type === 'display') this.queuePopupMessage(data.site_msg)
        } catch (e) {
          this.$log.debug('Recv site message error')
        }
      }
      ws.onerror = (error) => {
        this.$log.debug('site message ws error: ', error)
      }
      ws.onclose = (event) => {
        if (this.siteMsgSocket !== ws) return
        this.siteMsgSocket = null
        if (this.siteMsgDisposed || !this.webSessionUsable) return
        if (event.code === 1008) void refreshWebSessionLock().catch(() => {})
        this.siteMsgRetryCount++
        this.siteMsgReconnectTimer = setTimeout(() => {
          this.siteMsgReconnectTimer = null
          this.enablePullMsgCount()
        }, this.siteMsgRetryDelay)
        this.siteMsgRetryDelay = Math.min(this.siteMsgRetryDelay * 2, 30000)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.message-trigger,
.msg-header-right button,
.msg-item button {
  border: 0;
  background: transparent;
  padding: 0;
  text-align: start;
  cursor: pointer;
  font-family: inherit;
}

.message-trigger:focus-visible {
  outline: 2px solid white;
  outline-offset: -3px;
}

.message-trigger.focus-restored:focus {
  outline: none;
}

.message-disconnected {
  position: absolute;
  bottom: 6px;
  left: -4px;
  border-radius: 50%;
  width: 11px;
  height: 11px;
  background: #ffd58a;
  box-shadow: 0 0 0 1px var(--banner-bg);
  color: #553408;
  font-size: 10px;
  line-height: 11px;
  text-align: center;
  font-weight: 700;
}

.message-connection-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 16px 8px 20px;
  background: var(--el-color-warning-light-9);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.6;

  .el-button {
    flex: none;
  }
}

.msg-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.msg-pagination {
  flex: 0 0 auto;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.msg-list {
  padding: 4px 0 12px;
}

// 通知列表项：未读圆点 + 标题 + 时间/悬停操作 + 纯文本预览
.msg-item {
  position: relative;
  padding: 12px 24px;
  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
  transition: background-color 0.2s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover,
  &:focus-within {
    background-color: var(--el-fill-color-light, #f5f7fa);
  }
}

.msg-item__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 20px;
}

.msg-item__dot {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-primary);
}

.msg-item__subject {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-primary, #1f2329);
}

// Stretch the subject button over the row, leaving the read action independent.
.msg-item__subject::after {
  content: '';
  position: absolute;
  inset: 0;
}

.msg-item__meta {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--el-text-color-secondary, #909399);
  white-space: nowrap;
}

.msg-item__read {
  position: relative;
  display: none;
  font-size: inherit;
  color: var(--color-primary);
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.msg-item:is(:hover, :focus-within) .msg-item__read {
  display: inline-block;

  + span {
    display: none;
  }
}

.msg-item__preview {
  // 预览与标题左对齐（让开圆点占位），限制两行
  margin-top: 4px;
  padding-left: 14px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary, #909399);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

// 已读项（一般刷新后即从未读列表移除，此处兜底弱化展示）
.msg-item.is-read {
  .msg-item__subject {
    font-weight: 400;
    color: var(--el-text-color-regular, #606266);
  }
}

.msg-detail {
  .msg-detail-txt {
    max-height: 70vh;
    overflow-y: auto;
    font-size: 13px;
    line-height: 22px;
    color: var(--N900, #1f2329);

    // 时间浮到正文右上角，与首行标题同行，不再单独占一行
    .msg-detail-time {
      float: right;
      margin: 0 0 4px 12px;
      color: var(--el-text-color-secondary, #909399);
      font-size: 12px;
      line-height: 24px;
    }

    // 正文为 Markdown 渲染结果（标题 / 字段列表 / 链接），下面按渲染出的标签排版。
    :deep(.markdown-body) {
      padding: 6px;
      font-size: inherit;
    }

    // 段落分节标题（# / ##）
    :deep(h1),
    :deep(h2),
    :deep(h3) {
      margin: 16px 0 4px;
      padding: 0;
      border: 0;
      color: var(--neutral-900, #1f2329);
      font-weight: 600;
      line-height: 1.4;
    }

    :deep(h1) {
      margin-top: 0;
      font-size: 15px;
    }

    :deep(h2) {
      font-size: 14px;
    }

    :deep(h3) {
      font-size: 13px;
    }

    :deep(p) {
      margin: 6px 0;
    }

    // 只把“粗体字段名开头”的列表排成信息表，普通 Markdown 列表仍保留项目符号。
    :deep(ul:has(> li > strong:first-child)) {
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }

    :deep(ul:has(> li > strong:first-child) > li) {
      // 为字段值预留固定起始列，长文本换行后继续与值对齐，而不是退回字段名左侧。
      padding: 9px 2px 9px 90px;
      border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
      line-height: 20px;

      &:last-child {
        border-bottom: none;
      }

      strong {
        display: inline-block;
        min-width: 72px;
        margin-left: -88px;
        margin-right: 16px;
        color: var(--el-text-color-secondary, #8a9099);
        font-weight: 400;
        vertical-align: top;
      }
    }

    // 消息内容里的链接（资产地址、查看详情等）用统一的链接色，而非 --color-success
    // （在 Deep black 等主题下是绿色，语义也不对）。--color-link 各主题都是蓝色，稳定一致。
    :deep(a) {
      color: var(--color-link) !important;
      word-break: break-all;
    }
  }
}

.msg-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 80px 20px;
  color: var(--el-text-color-secondary, #909399);
  font-size: 13px;

  .msg-empty__icon {
    width: 40px;
    height: 40px;
    font-size: 40px;
    opacity: 0.3;
  }
}

:deep(:focus-visible) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}
</style>

<style lang="scss">
/*
 * el-drawer 通过 append-to-body 脱离导航栏样式，且 EP 2.14 无 customClass 且 inheritAttrs:false，
 * 故用 header-class/body-class/modal-class 注入真实类名，并用非 scoped 全局样式命中。
 * modal-class 设为透明遮罩：保留遮罩以支持点击外部关闭，但视觉上不变暗。
 */
.site-msg-modal {
  background-color: transparent !important;
}

/*
 * 站内信不是通用 Drawer 组件，避免复用 `.drawer` 后误命中全局抽屉的
 * `overflow: hidden` 规则。抽屉根节点锁定视口高度，消息列表作为滚动容器，分页保持可见。
 */
.site-msg-drawer {
  height: 100%;
  max-height: 100vh;
  overflow: hidden;
}

.site-msg-header.el-drawer__header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  margin-bottom: 0;
  padding: 10px 20px;
  box-sizing: border-box;
  font-size: 16px;

  .msg-header-title {
    font-size: 16px;
    color: var(--color-text-primary);
  }

  .msg-header-right {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .msg-list-all-read-btn {
    display: inline-flex;
    align-items: center;
    font-size: 12px;
    line-height: 1.4;
    color: var(--el-text-color-regular);
    cursor: pointer;

    &:hover {
      color: var(--color-primary);
    }
  }

  .msg-header-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 32px;
    height: 32px;
    font-size: 16px;
    color: var(--el-text-color-secondary);
    cursor: pointer;

    svg {
      width: 16px;
      height: 16px;
    }

    &:hover {
      color: var(--color-primary) !important;
    }
  }
}

.site-msg-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}
</style>
