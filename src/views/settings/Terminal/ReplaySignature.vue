<template>
  <SettingsLoadState v-if="!current" :failed="failed" @retry="load" />
  <div v-else class="replay-signing">
    <SettingsCard :title="t('SettingsCertificate.Current')">
      <div class="identity">
        <strong>{{ current.organization }}</strong>
        <el-tag :type="current.status === 'valid' ? 'success' : 'warning'">
          {{ sourceLabel(current) }}
        </el-tag>
      </div>
      <el-alert v-if="warning" type="warning" :closable="false" show-icon :title="warning" />
      <SettingsCertificateSummary :summary="current.summary" />
      <div class="actions">
        <el-button @click="downloadText(current.certificate, 'replay-signing.pem')">
          {{ t('ReplaySigning.DownloadCertificate') }}
        </el-button>
        <el-button @click="downloadRoot(current)">{{ t('ReplaySigning.DownloadRoot') }}</el-button>
      </div>
    </SettingsCard>
    <aside>
      <SettingsCard :title="t('ReplaySigning.Manage')" compact>
        <p>{{ t('ReplaySigning.SignerHint') }}</p>
        <div class="actions">
          <el-button
            v-for="item in actions"
            :key="item.name"
            :type="item.primary ? 'primary' : 'default'"
            @click="action = item"
          >
            {{ item.title }}
          </el-button>
        </div>
      </SettingsCard>
      <SettingsCard v-if="current.history.length" :title="t('ReplaySigning.History')" compact>
        <details v-for="old in current.history" :key="old.fingerprint + old.retired_at">
          <summary>
            {{ old.organization }} ·
            {{ new Date(old.retired_at).toLocaleDateString(locale.replace('_', '-')) }}
          </summary>
          <p>{{ sourceLabel(old) }} · {{ old.issuer }}</p>
          <p>{{ t('ReplaySigning.SignerFingerprint') }}</p>
          <code>{{ old.fingerprint }}</code>
          <p>{{ t('ReplaySigning.RootFingerprint') }}</p>
          <code>{{ old.root_fingerprint }}</code>
          <div>
            <el-button text @click="downloadRoot(old)">{{
              t('ReplaySigning.DownloadRoot')
            }}</el-button>
          </div>
        </details>
      </SettingsCard>
    </aside>
    <ReplayCertificateDialog
      v-if="action"
      :action="action"
      :current="current"
      :url="url"
      @saved="current = $event"
      @close="action = null"
    />
  </div>
</template>

<script setup>
import { computed, onActivated, onDeactivated, shallowRef, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { SettingsCard, SettingsCertificateSummary } from '@/components/Settings'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'
import { downloadText } from '@/utils/common/index'
import request from '@/utils/request'
import ReplayCertificateDialog from './ReplayCertificateDialog.vue'

const { t, locale } = useI18n()
const url = '/api/v1/settings/replay-certificate/'
const current = shallowRef(null)
const failed = ref(false)
const action = shallowRef(null)
const sourceLabel = (cert) =>
  cert.source === 'enterprise' ? t('ReplaySigning.Enterprise') : t('ReplaySigning.Builtin')
const downloadRoot = (cert) =>
  downloadText(cert.root, `replay-root-${cert.root_fingerprint.slice(0, 12)}.pem`)
const actions = computed(() => {
  const builtin = current.value.source === 'builtin'
  return [
    {
      name: 'issue',
      title: builtin ? t('ReplaySigning.Reissue') : t('ReplaySigning.Restore'),
      primary: builtin
    },
    { name: 'csr', title: t('ReplaySigning.DownloadCSR') },
    { name: 'import', title: t('ReplaySigning.Import'), primary: !builtin }
  ]
})
const warning = computed(
  () =>
    ({
      expired: t('ReplaySigning.Expired'),
      expiring: t('ReplaySigning.Expiring'),
      key_changed: t('ReplaySigning.KeyChanged')
    })[current.value.status]
)

let revision = 0
async function load() {
  const requestId = ++revision
  failed.value = false
  try {
    const data = await request.get(url, { disableFlashErrorMsg: true })
    if (revision === requestId) current.value = data
  } catch {
    if (revision === requestId) failed.value = true
  }
}

// This tab is kept alive. Refresh the expected fingerprint before each edit session.
onActivated(load)
onDeactivated(() => {
  revision++
  current.value = null
  action.value = null
})
</script>

<style scoped>
.replay-signing {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 430px), 1fr));
  align-items: start;
  gap: 16px;
}
aside {
  display: grid;
  min-width: 0;
  gap: 16px;
}
.actions,
.identity {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.actions .el-button {
  margin: 0;
}
.identity strong,
details {
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  color: var(--el-text-color-primary);
}
code {
  user-select: all;
}
p,
code {
  color: var(--el-text-color-regular);
  line-height: 1.6;
  margin: 0;
}
</style>
