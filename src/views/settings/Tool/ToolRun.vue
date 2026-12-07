<template>
  <div v-if="status" class="tool-run">
    <div class="tool-run__actions">
      <button
        type="button"
        class="tool-run__toggle"
        :aria-expanded="expanded"
        :aria-controls="tool.type + '-output'"
        @click="expanded = !expanded"
      >
        {{ $t('Output') }}
        <SettingsExpandIcon :expanded="expanded" />
      </button>
      <span
        role="status"
        class="tool-run__status"
        :class="{ 'is-error': hint || status === 'ToolSettings.Disconnected' }"
      >
        {{ $t(hint ? 'Failed' : status) }}
      </span>
    </div>
    <div v-show="expanded" :id="tool.type + '-output'" class="tool-run__panel">
      <pre v-if="output" ref="output" tabindex="0" :aria-label="$t('Output')" v-text="output" />
      <div v-if="hint" class="tool-run__hint">{{ $t(hint) }}</div>
    </div>
  </div>
</template>

<script>
import { markRaw } from 'vue'
import { SettingsExpandIcon } from '@/components/Settings'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { toolRequest } from './config'

const outputLimit = 128 * 1024

export default {
  name: 'ToolRun',
  expose: ['start', 'stop', 'running', 'validating'],
  components: { SettingsExpandIcon },
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: { tool: { type: Object, required: true } },
  data() {
    return { socket: null, validating: false, output: '', status: '', hint: '', expanded: true }
  },
  computed: {
    running() {
      return !!this.socket
    }
  },
  deactivated() {
    this.stop()
  },
  beforeUnmount() {
    this.stop()
  },
  methods: {
    async start() {
      if (this.socket || this.validating) return
      this.validating = true
      try {
        await this.editor.validateFields(this.tool.fields)
      } catch {
        // The settings form displays each error next to its field.
        this.validating = false
        return
      }
      if (!this.validating) return
      this.validating = false
      const request = toolRequest(this.tool, this.editor.getValues())
      this.hint = ''
      this.output = ''
      this.expanded = true
      this.status = 'ToolSettings.Connecting'
      const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:'
      try {
        const socket = markRaw(new WebSocket(scheme + '//' + location.host + '/ws/setting/tools/'))
        this.socket = socket
        socket.onopen = () => {
          if (this.socket !== socket) return
          this.status = 'ToolSettings.Running'
          socket.send(JSON.stringify(request))
        }
        socket.onmessage = (event) => {
          if (this.socket !== socket) return
          let msg
          try {
            msg = JSON.parse(event.data)?.msg
          } catch {
            this.finish('ToolSettings.Disconnected')
            return
          }
          if (typeof msg !== 'string') return
          if (
            this.tool.type === 'tcpdump' &&
            msg.startsWith('Exception:') &&
            msg.includes('AF_PACKET')
          ) {
            this.hint = 'ToolSettings.CaptureUnsupported'
          } else if (
            ['traceroute', 'tcpdump'].includes(this.tool.type) &&
            /^(Error|Exception): \[Errno (1|13)\]/.test(msg)
          ) {
            this.hint = 'ToolSettings.RawSocketDenied'
          }
          const panel = this.$refs.output
          const follow = !panel || panel.scrollHeight - panel.clientHeight - panel.scrollTop < 4
          this.output = (this.output + msg).slice(-outputLimit)
          if (follow) {
            this.$nextTick(() => {
              const current = this.$refs.output
              if (current) current.scrollTop = current.scrollHeight
            })
          }
        }
        socket.onerror = () => {
          if (this.socket === socket) this.finish('ToolSettings.Disconnected')
        }
        socket.onclose = (event) => {
          if (this.socket !== socket) return
          this.finish(event.code === 1000 ? 'TaskDone' : 'ToolSettings.Disconnected')
        }
      } catch {
        this.finish('ToolSettings.Disconnected')
      }
    },
    finish(status) {
      const socket = this.socket
      this.socket = null
      this.status = status
      socket?.close()
    },
    stop() {
      this.validating = false
      if (this.socket) this.finish('ToolSettings.Stopped')
    }
  }
}
</script>

<style scoped lang="scss">
.tool-run {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.tool-run__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 12px;
}

.tool-run__toggle {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding: 4px 0;
  background: transparent;
  border: 0;
  font: inherit;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  cursor: pointer;
  &:hover {
    color: var(--el-color-primary);
  }
}

.tool-run__panel {
  min-height: 56px;
  padding: 8px 0;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.tool-run__status {
  text-align: right;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.tool-run__status.is-error,
.tool-run__hint {
  color: var(--el-color-danger);
}

.tool-run__hint {
  padding: 4px 12px 0;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

pre {
  max-height: 220px;
  overflow: auto;
  margin: 0;
  padding: 0 12px;
  color: var(--el-text-color-regular);
  font:
    11.5px/1.6 ui-monospace,
    Menlo,
    Consolas,
    monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
