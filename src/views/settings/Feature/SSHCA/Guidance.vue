<template>
  <aside class="ssh-ca-aside">
    <SettingsCard :title="t('SSHCAQuickGuide')" compact>
      <ol>
        <li v-for="step in guide" :key="step">
          <p>{{ t(step) }}</p>
        </li>
      </ol>
    </SettingsCard>
    <SettingsCard :title="t('CAPublicKey')" :description="t('CAPublicKeyHint')" compact>
      <div v-if="result?.key" class="public-key">
        <span v-if="result.preview" class="key-source key-source--preview">{{
          t('SSHCAForm.PreviewKey')
        }}</span>
        <span v-else class="key-source">{{
          t(result.tested ? 'SSHCAForm.TestKey' : 'SSHCAForm.SavedKey')
        }}</span>
        <code>{{ result.key }}</code>
        <div class="key-actions">
          <el-button class="settings-manage-button" size="small" @click="copy(result.key)">
            <el-icon><CopyDocument /></el-icon><span>{{ t('Copy') }}</span>
          </el-button>
          <el-button class="settings-manage-button" size="small" @click="download">
            <el-icon><Download /></el-icon><span>{{ t('DownloadCAPublicKey') }}</span>
          </el-button>
          <el-button
            size="small"
            text
            :title="t('SSHCAForm.ReloadKey')"
            :aria-label="t('Refresh')"
            :disabled="disabled"
            :loading="loading"
            @click="emit('load')"
          >
            <el-icon v-if="!loading"><Refresh /></el-icon>
          </el-button>
        </div>
      </div>
      <div v-else class="key-empty">
        <p>{{ t('SSHCAForm.KeyHelp') }}</p>
        <el-button
          class="settings-manage-button"
          size="small"
          :loading="loading"
          :disabled="disabled"
          @click="emit('load')"
        >
          <el-icon v-if="!loading"><Key /></el-icon><span>{{ t('LoadCAPublicKey') }}</span>
        </el-button>
      </div>
    </SettingsCard>
    <SettingsCard
      class="linux-setup"
      :title="t('SSHCALinuxSetup')"
      :description="t('SSHCALinuxSetupHint')"
      compact
    >
      <ol>
        <li v-for="step in linuxSteps" :key="step.title">
          <p>{{ t(step.title) }}</p>
          <div v-for="command in step.commands" :key="command.value" class="command-line">
            <small v-if="command.note">{{ t(command.note) }}</small>
            <code v-else>{{ command.value }}</code>
            <button
              type="button"
              class="command-copy"
              :title="t('Copy')"
              :aria-label="t('Copy') + ' ' + command.value"
              @click="copy(command.value)"
            >
              <el-icon><CopyDocument /></el-icon>
            </button>
          </div>
        </li>
      </ol>
      <p class="key-tip">
        <el-icon><InfoFilled /></el-icon>{{ t('SSHCALinuxAuthorizedKeys') }}
      </p>
    </SettingsCard>
  </aside>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { SettingsCard } from '@/components/Settings'
import { copy, downloadText } from '@/utils/common/index'

const props = defineProps({
  result: { type: Object, default: null },
  loading: Boolean,
  disabled: Boolean
})
const emit = defineEmits(['load'])
const { t } = useI18n()
const guide = ['SSHCAQuickGuideConnection', 'SSHCAQuickGuideTrust', 'SSHCAQuickGuideAccount']
const linuxSteps = [
  {
    title: 'SSHCALinuxInstallCA',
    commands: [
      {
        value:
          'install -o root -g root -m 0644 jumpserver-openbao-ssh-ca.pub /etc/ssh/jumpserver_user_ca.pub'
      }
    ]
  },
  {
    title: 'SSHCALinuxTrustCA',
    commands: [{ value: 'TrustedUserCAKeys /etc/ssh/jumpserver_user_ca.pub' }]
  },
  {
    title: 'SSHCALinuxReload',
    commands: [
      { value: 'sshd -t' },
      { value: 'systemctl reload sshd' },
      { value: 'systemctl reload ssh', note: 'SSHCALinuxReloadDebian' }
    ]
  },
  { title: 'SSHCALinuxAccount' }
]

function download() {
  const filename = props.result.preview
    ? 'jumpserver-preview-only.pub'
    : 'jumpserver-openbao-ssh-ca.pub'
  downloadText(props.result.key.trim() + '\n', filename)
}
</script>

<style scoped lang="scss">
.ssh-ca-aside {
  display: grid;
  gap: 16px;
  min-width: 0;
  align-items: start;
  color: var(--color-text-primary);
  font-size: 13px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
p,
ol {
  margin: 0;
  padding: 0;
}
ol {
  display: grid;
  gap: 14px;
  counter-reset: step;
  list-style: none;
}
li {
  position: relative;
  padding-inline-start: 30px;
  counter-increment: step;
}
li::before {
  content: counter(step);
  position: absolute;
  inset-inline-start: 0;
  top: 1px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  text-align: center;
}
.public-key code,
.command-line {
  display: block;
  margin-top: 6px;
  padding: 8px 10px;
  background: var(--el-fill-color-light);
  border-radius: 5px;
}
code {
  min-width: 0;
  color: var(--el-text-color-regular);
  font: 12px/1.6 var(--el-font-family-monospace, monospace);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.command-line {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 6px 6px 10px;
}
.command-copy {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 14px;
  cursor: pointer;
  &:hover {
    background: var(--el-fill-color);
  }
  &:active {
    background: var(--el-fill-color-darker);
  }
}
.key-source,
small,
.key-tip,
.key-empty p {
  display: block;
  color: var(--color-text-secondary);
  font-size: 12px;
}
.key-source--preview {
  color: var(--el-color-warning-dark-2);
}
.key-tip {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px dashed var(--el-border-color-light);
}
.key-actions,
.key-empty {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.key-actions {
  margin-top: 12px;
}
.el-button {
  height: 28px;
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--list-corner-radius, 4px);
  --el-button-hover-text-color: var(--el-text-color-regular);
  --el-button-hover-border-color: var(--el-border-color);
  --el-button-hover-bg-color: var(--el-fill-color);
  --el-button-active-bg-color: var(--el-fill-color-darker);
  --el-button-active-border-color: var(--el-border-color);
  --el-button-active-text-color: var(--el-text-color-regular);
  &:not(.is-text) {
    --el-button-bg-color: var(--el-fill-color-light);
    font-weight: var(--settings-action-font-weight, 600);
  }
  .el-icon {
    font-size: 14px;
  }
}
@container ssh-ca (min-width: 681px) and (max-width: 980px) {
  .ssh-ca-aside {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: stretch;
  }
  .linux-setup {
    grid-column: 1 / -1;
  }
}
</style>
