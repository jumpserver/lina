<template>
  <SettingsFormPanel alignment="start" :max-width="1000" :control-width="440">
    <SettingsForm
      ref="passwordForm"
      :url="url"
      :initial="emptyPasswords"
      :need-get-object-detail="false"
      :remote-fields-meta="{}"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :encrypted-fields="passwordFields"
      :perform-submit="savePassword"
      :after-save="goHome"
      submit-method="put"
      save-mode="manual"
    />
  </SettingsFormPanel>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { SettingsForm, SettingsFormPanel } from '@/components/Settings'
import { useProfilePasswordFields } from '@/views/profile/passwordFields'
import request from '@/utils/request'

const props = defineProps({ object: { type: Object, required: true } })
const router = useRouter()
const passwordForm = ref(null)
const url = '/api/v1/users/profile/password/'
const {
  initial: emptyPasswords,
  encryptedFields: passwordFields,
  fieldsMeta
} = useProfilePasswordFields({
  login: true,
  userIsOrgAdmin: props.object.is_org_admin,
  getValues: () => passwordForm.value?.getValues()
})
const formSections = [
  { id: 'password', title: 'ProfileLoginPassword.Title', fields: passwordFields }
]
const fields = [
  ['', passwordFields, { subgroup: true, compact: true, formCard: true, formSections }]
]
async function savePassword(payload) {
  await request.put(url, payload, { disableFlashErrorMsg: true })
  // The API returns no password fields. Never keep submitted secrets as the reset baseline.
  return { ...emptyPasswords }
}

function goHome() {
  return router.push('/')
}
</script>

<style scoped>
:deep(.password-input) {
  width: var(--settings-control-width);
  max-width: 100%;
}
</style>
