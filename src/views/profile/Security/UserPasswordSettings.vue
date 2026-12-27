<template>
  <div class="password-settings">
    <span v-if="failed" role="alert">{{ $t('LoadFailed') }}</span>
    <span v-else-if="configured === null" class="password-status">{{ $t('Loading') }}</span>
    <span v-else class="password-status settings-field-label">
      <SettingsStatusIcon :state="configured ? 'success' : 'inactive'" :label="statusLabel" />
      {{ statusLabel }}
    </span>
    <el-button v-if="failed" class="settings-manage-button" @click="load">{{
      $t('Retry')
    }}</el-button>
    <template v-else>
      <Teleport v-if="configured" :to="clearButtonTarget">
        <SettingsPasswordClearButton
          :aria-label="clearTitle"
          :show-icon="false"
          :disabled="disabled || clearing"
          @click="clearVisible = true"
        />
      </Teleport>
      <SettingsManageButton
        :target="title"
        :action="
          $t(configured ? 'PersonalSecurity.ChangePassword' : 'PersonalSecurity.SetPassword')
        "
        :disabled="disabled || configured === null || clearing"
        @click="editing = true"
      />
    </template>
    <SettingsFormDialog
      ref="dialog"
      v-model:visible="editing"
      class="profile-security-password-dialog"
      :title="title"
      :form-config="config"
      :disabled="disabled"
      width="520px"
      @saved="saved"
    />
    <SettingsDialog
      v-model:visible="clearVisible"
      width="440px"
      :title="clearTitle"
      :show-close="!clearing"
      :close-on-click-modal="!clearing"
      :close-on-press-escape="!clearing"
      @cancel="clearVisible = false"
    >
      {{ $t(isLock ? 'IdleLock.ClearPasswordConfirm' : 'PersonalSecurity.ClearFileConfirm') }}
      <template #footer>
        <el-button class="dialog-cancel-action" :disabled="clearing" @click="clearVisible = false">
          {{ $t('Cancel') }}
        </el-button>
        <el-button type="danger" :disabled="disabled" :loading="clearing" @click="clearPassword">
          {{ $t('Confirm') }}
        </el-button>
      </template>
    </SettingsDialog>
  </div>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'
import {
  SettingsDialog,
  SettingsFormDialog,
  SettingsPasswordClearButton,
  SettingsStatusIcon
} from '@/components/Settings'
import SettingsManageButton from '@/components/Settings/SettingsManageButton.vue'
import { useProfilePasswordFields } from '@/views/profile/passwordFields'
import { refreshWebSessionLock } from '@/composables/useWebSessionLock'
import request from '@/utils/request'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  passwordType: {
    type: String,
    required: true,
    validator: (type) => ['lock', 'file'].includes(type)
  },
  disabled: Boolean,
  clearButtonTarget: { type: String, required: true }
})
const { t } = useI18n()
const isLock = props.passwordType === 'lock'
const url = `/api/v1/users/profile/${isLock ? 'lock-password' : 'file-encryption'}/`
const statusField = isLock ? 'has_password' : 'has_secret_key'
const title = t(isLock ? 'ClientLockPassword' : 'FileEncryptionPassword')
const clearTitle = t(isLock ? 'IdleLock.ClearPassword' : 'PersonalSecurity.ClearFilePassword')
const configured = ref(null)
const failed = ref(false)
const editing = ref(false)
const clearVisible = ref(false)
const clearing = ref(false)
const dialog = ref(null)
const statusLabel = computed(() => t(configured.value ? 'Set' : 'NotSet'))
const passwordFields = useProfilePasswordFields({
  fileEncryption: !isLock,
  getValues: () => dialog.value?.$refs.form?.getValues()
})
const config = {
  ...passwordFields,
  url,
  fields: passwordFields.encryptedFields,
  remoteFieldsMeta: {},
  needGetObjectDetail: false,
  mutedControls: false,
  updateSuccessMsg: isLock ? 'IdleLock.PasswordUpdated' : 'UpdateSuccessMsg',
  performSubmit: async (payload) => {
    const result = await request.patch(url, payload, { disableFlashErrorMsg: true })
    return { ...passwordFields.initial, [statusField]: result[statusField] }
  }
}

async function load() {
  failed.value = false
  try {
    const data = await request.get(url)
    configured.value = data[statusField]
  } catch {
    failed.value = true
  }
}
function saved(data) {
  configured.value = data[statusField]
  if (isLock) void refreshWebSessionLock().catch(() => {})
}
async function clearPassword() {
  if (!configured.value || clearing.value || props.disabled) return
  clearing.value = true
  try {
    const result = await request.patch(url, { clear: true })
    if (result[statusField] !== false) {
      ElMessage.error(t('SetFailed'))
      return
    }
    saved(result)
    clearVisible.value = false
    ElMessage.success(
      t(isLock ? 'IdleLock.PasswordCleared' : 'PersonalSecurity.FilePasswordCleared')
    )
  } catch (error) {
    // The request interceptor owns the reauthentication prompt and API errors.
    if (!error.response && !error.templateFollowCancelled) ElMessage.error(t('SetFailed'))
  } finally {
    clearing.value = false
  }
}
onMounted(load)
</script>

<style scoped>
:global(.profile-security-password-dialog .el-form-item.is-error .help-block) {
  display: none;
}

.password-settings,
.password-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.password-settings {
  position: relative;
  width: 100%;
  justify-content: space-between;
}
.password-settings:has(
    .settings-manage-trigger:enabled:hover,
    .settings-manage-trigger:focus-visible
  )
  .password-status {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
