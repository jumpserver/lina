<template>
  <el-alert
    v-if="notice"
    class="edit-presence"
    type="warning"
    :title="notice"
    :closable="false"
    show-icon
  />
</template>

<script>
import { rowRequest } from '@/utils/jms/opsWorkspace'

function sessionId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // randomUUID is unavailable on HTTP deployments.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
}

export default {
  props: {
    jobId: { type: String, required: true },
    workspaceId: { type: String, default: null }
  },
  data() {
    return { session: null, timer: null, editors: [] }
  },
  computed: {
    notice() {
      if (!this.editors.length) return ''
      const me = this.$store.getters.currentUser.id
      const others = this.editors.filter((editor) => editor.id !== me)
      if (!others.length) return this.$t('OpsJobConsole.EditingAnotherTab')
      const names = [...new Set(others.map((editor) => editor.name))].join(', ')
      return this.$t('OpsJobConsole.EditingOthers', { names })
    }
  },
  mounted() {
    this.activate()
  },
  activated() {
    this.activate()
  },
  deactivated() {
    this.deactivate()
  },
  beforeUnmount() {
    this.deactivate()
  },
  methods: {
    activate() {
      window.addEventListener('pagehide', this.stop)
      window.addEventListener('pageshow', this.start)
      this.start()
    },
    deactivate() {
      window.removeEventListener('pagehide', this.stop)
      window.removeEventListener('pageshow', this.start)
      this.stop()
    },
    start() {
      if (this.session) return
      const id = sessionId()
      this.session = id
      this.refresh(id)
    },
    stop() {
      if (!this.session) return
      clearTimeout(this.timer)
      this.send(this.session, true)
      this.session = null
      this.editors = []
    },
    async refresh(id) {
      const result = await this.send(id)
      if (this.session !== id) {
        // A delayed heartbeat may have reached Redis after the leave request.
        if (result) this.send(id, true)
        return
      }
      this.editors = result?.editors || []
      this.timer = setTimeout(() => this.refresh(id), 30000)
    },
    send(id, leaving = false) {
      return this.$axios
        .post(
          `/api/v1/ops/job-templates/${this.jobId}/edit-presence/`,
          { session_id: id, leaving },
          {
            ...rowRequest(this.workspaceId),
            disableFlashErrorMsg: true,
            skipUserConfirmation: true,
            timeout: 10000,
            ...(leaving && { adapter: 'fetch', fetchOptions: { keepalive: true } })
          }
        )
        .catch(() => null)
    }
  }
}
</script>

<style scoped>
.edit-presence {
  margin-block: 12px;
}
</style>
