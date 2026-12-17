<template>
  <SettingsLoadState v-if="!initial" :failed="failed" @retry="load" />
  <div v-else class="ssh-ca-page">
    <div ref="layout" class="ssh-ca-layout">
      <SettingsFormPanel :control-width="440">
        <SettingsForm
          layout="standard"
          :show-outline="false"
          ref="settingsForm"
          :url="settingsUrl"
          :initial="initial"
          :need-get-object-detail="false"
          :remote-fields-meta="{}"
          :fields="fields"
          :fields-meta="fieldsMeta"
          :can-submit="$hasPerm('settings.change_vault')"
          :perform-submit="save"
          :numeric-fields="numericFields"
          :encrypted-fields="[]"
          :has-detail-in-msg="false"
          save-mode="manual"
          submit-visible-fields-only
        >
          <template #form-actions>
            <TestConnection
              :disabled="loadingKey"
              @pending="testing = $event"
              @result="keyResult = $event"
              @source-change="discardTestKey"
            />
          </template>
        </SettingsForm>
      </SettingsFormPanel>
      <Guidance
        :result="keyResult"
        :loading="loadingKey"
        :disabled="testing || settingsForm?.isSubmitting || !$hasPerm('settings.change_vault')"
        @load="loadPublicKey"
      />
    </div>
  </div>
</template>

<script setup>
import { markRaw, onBeforeUnmount, onDeactivated, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  createCertificateVerificationField,
  createSettingsNumberField,
  SettingsForm,
  SettingsFormPanel,
  SettingsInput,
  SettingsPasswordInput
} from '@/components/Settings'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'
import { columnTolerance } from '@/components/Settings/cardColumnLayout'
import { createSettingsSecrets } from '@/components/Settings/secrets'
import request from '@/utils/request'
import { openBaoCertificate } from './openBaoCertificate'
import Guidance from './SSHCA/Guidance.vue'
import TestConnection from './SSHCA/TestConnection.vue'
import {
  certificateField,
  fieldNames,
  formSections,
  isValidAddress,
  isValidSources,
  numericFields,
  readDraft,
  settingsUrl,
  toPayload,
  usesCustomCA,
  verificationField
} from './SSHCA/config'

const { t } = useI18n()
const layout = ref(null)
const settingsForm = ref(null)
const initial = shallowRef(null)
const failed = ref(false)
const enabledId = useId()
const testing = ref(false)
const loadingKey = ref(false)
const keyResult = shallowRef(null)
const secrets = createSettingsSecrets('ssh_ca', t, () => {
  cancelKeyLoad()
  keyResult.value = null
})
const fields = [['', fieldNames, { subgroup: true, compact: true, formCard: true, formSections }]]
const maxLength = (max) => ({ max, trigger: 'blur', message: t('SettingsForm.MaxLength', { max }) })
function textField(label, placeholder, validate, maxlength = 256) {
  const rules = [maxLength(maxlength)]
  if (validate) {
    rules.push({
      trigger: 'blur',
      validator: (_rule, value, done) => {
        const text = value?.trim()
        done(!text || validate(text) ? undefined : new Error(t('FormatError')))
      }
    })
  }
  return {
    component: SettingsInput,
    type: 'input',
    label: t(label),
    el: {
      type: 'text',
      inlineEdit: true,
      spellcheck: false,
      autocomplete: 'off',
      maxlength,
      placeholder
    },
    rules
  }
}
function seconds(min, max) {
  return createSettingsNumberField(
    { min, max, unit: t('SecurityAuthLayout.Seconds'), showControls: false },
    t('SettingsForm.IntegerRange', { min, max })
  )
}
const fieldsMeta = {
  SSH_CA_ENABLED: {
    type: 'checkbox',
    attrs: { class: 'settings-row--inline-checkbox', for: enabledId },
    el: { id: enabledId },
    label: t('SSHCAForm.Enable'),
    helpText: ''
  },
  SSH_CA_OPENBAO_ADDR: {
    ...textField('SSHCAOpenBaoAddress', 'https://openbao.example.com:8200', isValidAddress),
    helpText: t('SSHCAAddressHelp'),
    helpDetails: t('SSHCAForm.AddressDetails')
  },
  SSH_CA_OPENBAO_TOKEN: {
    component: SettingsPasswordInput,
    trim: false,
    label: t('SSHCAToken'),
    el: {
      ...secrets.props('SSH_CA_OPENBAO_TOKEN', t('SSHCAToken')),
      maxlength: 4096,
      placeholder: t('SSHCAForm.TokenPlaceholder')
    },
    rules: [maxLength(4096)],
    helpText: t('AccountStorageSettings.SecretHelp'),
    helpDetails: t('SSHCATokenHelp')
  },
  SSH_CA_OPENBAO_TIMEOUT: {
    ...seconds(1, 120),
    label: t('SSHCAForm.Timeout'),
    helpText: t('SSHCAForm.TimeoutHelp')
  },
  [verificationField]: createCertificateVerificationField(t, {
    modeHelp: {
      custom_ca: t('SSHCAForm.CustomCAHelp'),
      none: t('SSHCAForm.VerifyOff')
    },
    on: {
      change: ([mode], updateForm) => {
        const form = settingsForm.value
        form.clearFieldErrors([certificateField])
        const saved = form.initialRenderedFormValue?.[certificateField]
        if (mode !== 'custom_ca' && saved) updateForm({ [certificateField]: { ...saved } })
      }
    }
  }),
  [certificateField]: openBaoCertificate(t, certificateField, {
    active: usesCustomCA,
    required: true,
    getValues: () => settingsForm.value?.getValues() || {},
    description: t('SSHCAForm.CertificateHelp')
  }),
  SSH_CA_OPENBAO_MOUNT_POINT: {
    ...textField('SSHCAMountPoint', 'ssh-client-signer'),
    helpText: t('SSHCAForm.MountHelp')
  },
  SSH_CA_OPENBAO_ROLE: {
    ...textField('SSHCARole', 'jumpserver'),
    helpText: t('SSHCAForm.RoleHelp')
  },
  SSH_CA_OPENBAO_TTL: {
    ...seconds(30, 3600),
    label: t('SSHCAForm.Validity'),
    helpText: t('SSHCAForm.ValidityHelp')
  },
  SSH_CA_OPENBAO_SOURCE_ADDRESS: {
    ...textField('SSHCAAllowedSources', '10.20.30.15/32, 10.20.31.0/24', isValidSources, 1024),
    helpText: t('SSHCAForm.SourcesHelp'),
    helpDetails: t('SSHCAForm.SourcesDetails')
  }
}
for (const meta of Object.values(fieldsMeta)) {
  if (meta.component) markRaw(meta.component)
  meta.preserveLabelCase = true
  meta.helpTextAsTip = false
  meta.helpTextAsPlaceholder = false
}
fieldsMeta.SSH_CA_OPENBAO_ADDR.atChange = () =>
  settingsForm.value?.clearFieldErrors(['SSH_CA_OPENBAO_ADDR', 'SSH_CA_OPENBAO_TOKEN'])

async function load() {
  failed.value = false
  try {
    const response = await request.get(settingsUrl, { disableFlashErrorMsg: true })
    initial.value = readDraft(secrets.read(response, ['SSH_CA_OPENBAO_TOKEN']))
  } catch {
    failed.value = true
  }
}

async function save(changes) {
  const saved = await request.patch(settingsUrl, toPayload(changes))
  if (
    ['SSH_CA_OPENBAO_ADDR', 'SSH_CA_OPENBAO_MOUNT_POINT', verificationField, certificateField].some(
      (field) => field in changes
    )
  ) {
    cancelKeyLoad()
    if (!keyResult.value?.tested) keyResult.value = null
  }
  return readDraft(secrets.read(saved, ['SSH_CA_OPENBAO_TOKEN']))
}

function discardTestKey() {
  if (keyResult.value?.tested) keyResult.value = null
}

watch(
  layout,
  (grid, _, onCleanup) => {
    if (!grid) return
    const [panel, guidance] = grid.children
    function alignColumns() {
      // Compare natural heights, even if the previous layout stretched one column.
      grid.removeAttribute('data-aligned')
      const left = panel.getBoundingClientRect()
      const right = guidance.getBoundingClientRect()
      grid.toggleAttribute(
        'data-aligned',
        left.height > 0 &&
          left.top === right.top &&
          Math.abs(left.height - right.height) < columnTolerance
      )
    }
    const observer = new ResizeObserver(alignColumns)
    observer.observe(grid)
    // Observe content boxes so a change inside an already stretched column is seen.
    observer.observe(panel.firstElementChild)
    for (const card of guidance.children) {
      for (const section of card.children) observer.observe(section)
    }
    onCleanup(() => observer.disconnect())
  },
  { flush: 'post' }
)

let keyVersion = 0
function cancelKeyLoad() {
  keyVersion++
  loadingKey.value = false
}
onBeforeUnmount(cancelKeyLoad)
onDeactivated(cancelKeyLoad)

async function loadPublicKey() {
  if (loadingKey.value || testing.value) return
  const version = ++keyVersion
  loadingKey.value = true
  try {
    const preview = import.meta.env.DEV && import.meta.env.VITE_SSH_CA_PREVIEW_FILE
    const response = await request.get(
      preview ? import.meta.env.BASE_URL + preview : '/api/v1/settings/ssh-ca/openbao/public-key/'
    )
    if (version === keyVersion) {
      keyResult.value = { key: response.public_key, tested: false, preview: !!preview }
    }
  } catch {
    // The request interceptor presents errors.
  } finally {
    if (version === keyVersion) loadingKey.value = false
  }
}

load()
</script>

<style scoped>
.ssh-ca-page {
  container: ssh-ca / inline-size;
}
.ssh-ca-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(340px, 32%, 460px);
  gap: 20px;
  align-items: start;
}
.ssh-ca-layout[data-aligned] {
  align-items: stretch;
}
@container ssh-ca (max-width: 980px) {
  .ssh-ca-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
