<template>
  <div>
    <SettingsForm
      layout="custom"
      :url="url"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :need-get-object-detail="false"
      :remote-fields-meta="{}"
    >
      <template #[`$id:change_password`]>
        <div v-if="expiryNotice" class="password-expiry" role="note">
          <el-icon aria-hidden="true"><Clock /></el-icon>
          <span>{{ expiryNotice }}</span>
        </div>
      </template>
    </SettingsForm>
    <SettingsFormDialog
      ref="dialog"
      v-model:visible="editing"
      class="profile-login-password-dialog"
      :title="$t('ProfileLoginPassword.Title')"
      :form-config="config"
      width="520px"
      @saved="router.push('/')"
    />
  </div>
</template>

<script setup>
import { computed, onDeactivated, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { SettingsForm, SettingsFormDialog } from '@/components/Settings'
import SettingsManageButton from '@/components/Settings/SettingsManageButton.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { usePasswordExpiry } from '@/composables/usePasswordExpiry'
import { useProfilePasswordFields } from '@/views/profile/passwordFields'
import request from '@/utils/request'

const props = defineProps({ object: { type: Object, required: true } })
const router = useRouter()
const { t } = useI18n()
const editing = ref(false)
const dialog = ref(null)
const url = '/api/v1/users/profile/password/'
const fields = [
  [
    'LoginPasswordSetting',
    ['change_password'],
    { subgroup: true, description: 'ProfileLoginPassword.Description' }
  ]
]
const { lastUpdated, expiryNotice } = usePasswordExpiry(() => props.object, 30)
const fieldsMeta = computed(() => {
  const date = lastUpdated.value
  return {
    change_password: {
      component: SettingsManageButton,
      persist: false,
      label: t('PersonalSecurity.ChangePassword'),
      helpText: date ? `${t('LastChangeTime')} ${toSafeLocalDateStr(date)}` : '',
      attrs: { class: 'settings-row--action' },
      el: {
        target: t('LoginPasswordSetting'),
        'aria-label': t('ProfileLoginPassword.Title'),
        onClick: () => {
          editing.value = true
        }
      }
    }
  }
})

const passwordFields = useProfilePasswordFields({
  login: true,
  userIsOrgAdmin: props.object.is_org_admin,
  getValues: () => dialog.value?.$refs.form?.getValues()
})
const config = {
  ...passwordFields,
  url,
  fields: passwordFields.encryptedFields,
  remoteFieldsMeta: {},
  needGetObjectDetail: false,
  mutedControls: false,
  submitMethod: 'put',
  async performSubmit(payload) {
    await request.put(url, payload, { disableFlashErrorMsg: true })
    // Never keep submitted passwords as the reset baseline.
    return { ...passwordFields.initial }
  }
}

onDeactivated(() => {
  editing.value = false
})
</script>

<style scoped>
.password-expiry {
  display: flex;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--el-color-warning-light-9);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.6;
}

.password-expiry .el-icon {
  flex: none;
  margin-top: 3px;
  color: var(--el-color-warning);
  font-size: 14px;
}
</style>

<style lang="scss">
// The dialog is teleported to body. Keep a line for validation even while the field is valid.
.profile-login-password-dialog .settings-data-form .form-fields.el-form {
  row-gap: 6px;

  .el-form-item {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(18px, auto);

    &:has(.help-block) {
      grid-template-rows: auto auto auto minmax(18px, auto);
    }
  }

  .el-form-item__content > .el-form-item__error {
    padding-top: 0;
    line-height: 18px;
  }

  .password-input:has(.password-input__meter-wrap) {
    display: grid;
    grid-template-rows: auto 6px;
    gap: 5px;
  }
}
</style>
