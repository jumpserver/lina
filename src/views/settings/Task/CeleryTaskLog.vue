<template>
  <div id="terminal" ref="terminal" class="xterm" />
</template>

<script>
import 'xterm/css/xterm.css'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import { WS_PORT } from '@/utils/env'
export default {
  name: 'CeleryTaskLog',
  props: {},
  data() {
    return {
      taskId: this.$route.params.id,
      type: this.$route.params.type || this.$route.query.type || 'celery',
      url: '/ws/ops/tasks/log/',
      failOverPort: WS_PORT
    }
  },
  computed: {},
  created() {
    // xterm、fitAddon、ws 不放进 data，避免被 Vue 3 包装成响应式 Proxy
    this.xterm = null
    this.fitAddon = null
    this.ws = null
  },
  mounted() {
    this.initTermAndWs()
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.handleResize)
    if (this.ws) {
      this.ws.onmessage = null
      this.ws.onerror = null
      this.ws.onopen = null
      this.ws.close()
      this.ws = null
    }
    this.xterm?.dispose()
    this.xterm = null
    this.fitAddon = null
  },
  methods: {
    handleResize() {
      this.fitAddon?.fit()
    },
    reset() {
      this.xterm?.reset()
    },
    write(val) {
      this.xterm?.write(val)
    },
    initTermAndWs() {
      const terminalContainer = this.$refs.terminal
      this.xterm = new Terminal({
        fontFamily: 'monaco, Consolas, "Lucida Console", monospace',
        lineHeight: 1.2,
        fontSize: 13,
        rightClickSelectsWord: true,
        theme: {
          background: '#1f1b1b'
        }
      })
      this.fitAddon = new FitAddon()
      this.xterm.loadAddon(this.fitAddon)
      this.xterm.open(terminalContainer)
      this.fitAddon.fit()
      // 不覆盖全局 window.onresize，卸载时可以移除监听
      window.addEventListener('resize', this.handleResize)
      this.xterm.scrollToBottom()
      this.enableWS()
    },
    enableWS() {
      const scheme = document.location.protocol === 'https:' ? 'wss' : 'ws'
      const port = document.location.port ? ':' + document.location.port : ''
      const url = '/ws/ops/tasks/log/'
      const wsURL = scheme + '://' + document.location.hostname + port + url
      // const failOverPort = '8070'
      // const failOverWsURL = scheme + '://' + document.location.hostname + ':' + failOverPort + url
      this.ws = new WebSocket(wsURL)
      this.ws.onerror = (e) => {
        this.xterm?.write(this.wrapperError('Connect websocket server error'))
      }
      this.setWsCallback()
    },
    setWsCallback() {
      this.ws.onmessage = (e) => {
        const data = JSON.parse(e.data)
        this.xterm?.write(data.message)
      }
      this.ws.onopen = (e) => {
        const msg = { task: this.taskId, type: this.type }
        this.ws?.send(JSON.stringify(msg))
      }
    },
    wrapperError(msg) {
      return `\r\n${msg}\r\n`
    }
  }
}
</script>

<style scoped>
#terminal {
  --terminal-scrollbar-track: rgba(255, 255, 255, 0.08);
  --terminal-scrollbar-thumb: rgba(49, 184, 157, 0.72);
  --terminal-scrollbar-thumb-hover: rgba(66, 211, 181, 0.9);
  --terminal-scrollbar-thumb-active: #24a88e;

  height: 100%;
  width: 100%;
  background-color: #1f1b1b;
  padding: 10px;
}
#terminal.xterm {
  height: 100vh;
}

#terminal :deep(.xterm-viewport) {
  scrollbar-color: var(--terminal-scrollbar-thumb) var(--terminal-scrollbar-track);
  scrollbar-width: thin;
}

#terminal :deep(.xterm-viewport::-webkit-scrollbar) {
  width: 10px;
  height: 10px;
}

#terminal :deep(.xterm-viewport::-webkit-scrollbar-track) {
  background: var(--terminal-scrollbar-track);
}

#terminal :deep(.xterm-viewport::-webkit-scrollbar-thumb) {
  background-color: var(--terminal-scrollbar-thumb);
  border: 2px solid transparent;
  border-radius: 999px;
  background-clip: padding-box;
}

#terminal :deep(.xterm-viewport::-webkit-scrollbar-thumb:hover) {
  background-color: var(--terminal-scrollbar-thumb-hover);
}

#terminal :deep(.xterm-viewport::-webkit-scrollbar-thumb:active) {
  background-color: var(--terminal-scrollbar-thumb-active);
}
</style>
