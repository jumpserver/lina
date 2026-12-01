<template>
  <IBox :title="$t('MCPConnectionGuide')" class="mcp-connection-guide">
    <p class="guide-description">{{ $t('MCPUserConnectionHelp') }}</p>
    <el-alert
      v-if="!canConnect"
      :title="$t('MCPUserUnavailable')"
      :description="!publicURL ? $t('MCPPublicURLMissingHelp') : ''"
      type="info"
      :closable="false"
      show-icon
      class="guide-status"
    />
    <el-alert
      v-else-if="!settings.MCP_DCR_ENABLED"
      :title="$t('MCPUserRegistrationRequired')"
      type="warning"
      :closable="false"
      show-icon
      class="guide-status"
    />
    <div v-if="publicURL" class="connection-url">
      <span>{{ $t('MCPPublicURL') }}</span>
      <code>{{ publicURL }}</code>
      <el-button :disabled="!canConnect" @click="copy(publicURL)">
        {{ $t('Copy') }}
      </el-button>
    </div>
    <p v-if="canConnect && /^https:/i.test(publicURL)" class="guide-description">
      {{ $t('MCPSelfSignedCertificateHelp') }}
    </p>
    <template v-if="publicURL">
      <h3 class="guide-section-title">{{ $t('MCPOneSentenceSetup') }}</h3>
      <p class="guide-description">{{ $t('MCPAgentSetupHelp') }}</p>
      <div class="connection-config agent-setup">
        <div class="config-toolbar">
          <span>{{ $t('MCPAgentSetupInstructions') }}</span>
          <el-button :disabled="!canConnect" @click="copy(agentSetupPrompt)">
            {{ $t('MCPCopyForAgent') }}
          </el-button>
        </div>
        <pre>{{ agentSetupPrompt }}</pre>
      </div>
      <p class="guide-description">{{ $t('MCPAgentSetupBoundary') }}</p>
    </template>
    <h3 class="guide-section-title">Codex</h3>
    <div v-if="publicURL" class="connection-config">
      <div class="config-toolbar">
        <span>{{ $t('MCPConnectionConfig') }}</span>
        <el-button :disabled="!canConnect" @click="copy(codexCommands)">
          {{ $t('Copy') }}
        </el-button>
      </div>
      <pre><code>{{ codexCommands }}</code></pre>
    </div>
    <ol class="connection-steps">
      <li>{{ $t('MCPRunCLICommands') }}</li>
      <li>{{ $t('MCPBrowserAuthorization') }}</li>
      <li>{{ $t('MCPCodexCheckConnection') }}</li>
    </ol>
    <div class="connection-verification">
      <h3 class="guide-section-title">{{ $t('MCPVerifyConnection') }}</h3>
      <p>{{ $t('MCPConnectionVerificationHelp') }}</p>
      <p>{{ $t('MCPConnectionAuthorizationHelp') }}</p>
    </div>
  </IBox>
</template>

<script>
import { IBox } from '@/components'
import { copy } from '@/utils/common/index'

export default {
  name: 'MCPConnectionGuide',
  components: { IBox },
  props: {
    settings: {
      type: Object,
      required: true
    }
  },
  computed: {
    publicURL() {
      return this.settings.MCP_PUBLIC_URL || ''
    },
    canConnect() {
      return Boolean(this.settings.MCP_ENABLED && this.publicURL)
    },
    agentSetupPrompt() {
      return this.$t('MCPAgentSetupPrompt', {
        guide: new URL('/core/auth/agent/install.md', window.location.origin).href,
        url: this.publicURL
      })
    },
    codexCommands() {
      const quotedURL = "'" + this.publicURL.replaceAll("'", "'\"'\"'") + "'"
      return [
        'codex mcp add jumpserver --url ' + quotedURL,
        'codex mcp login jumpserver --scopes agent:access',
        'codex mcp list'
      ].join('\n')
    }
  },
  methods: { copy }
}
</script>

<style scoped>
.mcp-connection-guide {
  margin-bottom: 20px;
}

.mcp-connection-guide :deep(.ibox-title h5) {
  font-size: 18px;
  font-weight: 600;
}

.guide-description {
  margin: 0 0 16px;
  color: var(--el-text-color-secondary);
}

.guide-status {
  margin-bottom: 16px;
}

.guide-section-title {
  margin: 0 0 12px;
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
}

.connection-url {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.connection-url code {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.connection-config {
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-light);
}

.agent-setup {
  margin-bottom: 12px;
}

.config-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color);
}

.connection-config pre {
  margin: 0;
  padding: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.connection-steps {
  padding-left: 20px;
  line-height: 1.8;
}

.connection-verification {
  margin-top: 20px;
  border-top: 1px solid var(--el-border-color);
  padding-top: 16px;
  line-height: 1.8;
}

.connection-verification .guide-section-title {
  margin: 0 0 8px;
}

.connection-verification p {
  margin: 0 0 8px;
}
</style>
