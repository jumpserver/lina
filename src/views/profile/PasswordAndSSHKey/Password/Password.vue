<template>
  <div>
    <SettingsForm
      layout="custom"
      :url="url"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :need-get-object-detail="false"
      :remote-fields-meta="{}"
    />
    <SettingsFormDialog
      ref="dialog"
      v-model:visible="editing"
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
import { useProfilePasswordFields } from '@/views/profile/passwordFields'
import request from '@/utils/request'

const props = defineProps({ object: { type: Object, required: true } })
const router = useRouter()
const { t } = useI18n()
const editing = ref(false)
const dialog = ref(null)
const url = '/api/v1/users/profile/password/'
const fields = [['LoginPasswordSetting', ['change_password'], { subgroup: true }]]
const fieldsMeta = computed(() => {
  const date = props.object.date_password_last_updated
  return {
    change_password: {
      component: SettingsManageButton,
      persist: false,
      label: t('PersonalSecurity.ChangePassword'),
      helpText: date ? `${t('DatePasswordLastUpdated')} ${toSafeLocalDateStr(date)}` : '',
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
