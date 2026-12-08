<template>
  <section class="live-logs">
    <header class="live-logs__header">
      <h1>{{ $t('ComponentLogs.Live') }}</h1>
      <span class="live-logs__source" :title="source">{{ source }}</span>
      <span v-if="search" class="live-logs__keyword" :title="search">
        <el-icon><Search /></el-icon>
        <span>{{ search }}</span>
      </span>
      <span
        class="live-logs__status"
        :class="{ 'is-connected': status === 'Connected' }"
        role="status"
      >
        {{ $t('ComponentLogs.' + status) }}
      </span>
      <el-button v-if="status === 'Disconnected'" @click="connect">
        {{ $t('Reconnect') }}
      </el-button>
    </header>
    <div ref="terminal" class="live-logs__terminal" />
  </section>
</template>

<script>
import 'xterm/css/xterm.css'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import { createWsUrl } from '@/utils/common/index'

export default {
  name: 'ComponentLogTail',
  data() {
    return { status: 'Connecting' }
  },
  computed: {
    search() {
      return this.$route.query.search || ''
    },
    source() {
      const names = this.$route.query.components
      if (!names) return this.$t('ComponentLogs.All')
      const sources = names.split('|').map((name) => name.replace(/^jms_/, ''))
      return [...new Set(sources)].join(', ')
    }
  },
  mounted() {
    this.term = new Terminal({
      disableStdin: true,
      convertEol: true,
      fontFamily: 'Menlo, Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.4,
      rightClickSelectsWord: true,
      theme: { background: '#1e232b', foreground: '#e5e9ef' }
    })
    const fit = new FitAddon()
    this.term.loadAddon(fit)
    this.term.open(this.$refs.terminal)
    this.resizeObserver = new ResizeObserver(() => fit.fit())
    this.resizeObserver.observe(this.$refs.terminal)
    this.connect()
  },
  beforeUnmount() {
    this.resizeObserver.disconnect()
    this.socket?.close()
    this.socket = null
    this.term.dispose()
  },
  methods: {
    connect() {
      this.status = 'Connecting'
      const socket = new WebSocket(createWsUrl('/ws/component-log-tail/'))
      this.socket = socket
      socket.onopen = () => {
        if (this.socket !== socket) return
        this.status = 'Connected'
        socket.send(
          JSON.stringify({ components: this.$route.query.components, search: this.search })
        )
      }
      socket.onclose = () => {
        if (this.socket === socket) this.status = 'Disconnected'
      }
      socket.onmessage = (event) => {
        if (this.socket !== socket) return
        const { streams = [] } = JSON.parse(event.data)
        for (const { stream, values } of streams) {
          for (const [ns, message] of values) {
            const time = this.$moment(Number(ns.slice(0, -6))).format('HH:mm:ss')
            this.term.writeln(
              `\x1b[90m${time}\x1b[0m \x1b[36m${stream.component}\x1b[0m  ${message}`
            )
          }
        }
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.live-logs {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  background: #1e232b;
}

.live-logs__header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 12px 16px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  font-size: 12px;

  h1 {
    margin: 0;
    color: var(--color-text-primary);
    font-size: 15px;
    font-weight: 600;
  }

  .el-button {
    border-radius: var(--list-corner-radius, 4px);
  }
}

.live-logs__source {
  padding: 3px 8px;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
}

.live-logs__keyword {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 6px;
}

.live-logs__keyword span,
.live-logs__source {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.live-logs__status {
  margin-inline-start: auto;
  color: var(--el-text-color-secondary);

  &.is-connected {
    color: var(--el-color-primary);
  }
}

.live-logs__terminal {
  flex: 1;
  min-height: 0;
  margin: 14px 0 12px 16px;
}
</style>
