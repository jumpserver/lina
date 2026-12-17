<template>
  <SettingsDialog
    v-bind="$attrs"
    width="440px"
    :destroy-on-close="true"
    :disabled-status="testLdapLoginStatus"
    :show-cancel="false"
    :title="$tc('TestLdapLoginTitle')"
    :description="$t('LdapSettings.LoginTestHelp')"
    @confirm="testUserLoginClick()"
  >
    <el-form
      :model="userLoginForm"
      autocomplete="off"
      label-position="top"
      @submit.prevent="testUserLoginClick"
      @keydown.enter="handleEnter"
    >
      <el-form-item :label="$tc('Username')">
        <el-input
          v-model="userLoginForm.username"
          :placeholder="$tc('UsernamePlaceholder')"
          name="ldap-test-account"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          data-1p-ignore
          data-lpignore="true"
        />
      </el-form-item>
      <el-form-item :label="$tc('Password')">
        <el-input
          v-model="userLoginForm.password"
          :placeholder="$tc('PasswordPlaceholder')"
          name="ldap-test-secret"
          autocomplete="new-password"
          data-1p-ignore
          data-lpignore="true"
          type="password"
          show-password
        />
      </el-form-item>
    </el-form>
  </SettingsDialog>
</template>

<script>
import { SettingsDialog } from '@/components/Settings'
import { requestLdap } from './request'

export default {
  name: 'TestLoginDialog',
  inheritAttrs: false,
  components: { SettingsDialog },
  props: {
    category: {
      type: String,
      required: true
    }
  },
  data() {
    return {
      testLdapLoginStatus: false,
      userLoginForm: {
        username: '',
        password: ''
      }
    }
  },
  methods: {
    handleEnter(event) {
      if (event.isComposing || event.keyCode === 229) return
      event.preventDefault()
      if (!event.repeat) this.testUserLoginClick()
    },
    async testUserLoginClick() {
      if (this.testLdapLoginStatus) return
      if (!this.$hasPerm('settings.change_auth')) {
        this.$message.error(this.$t('BadRoleErrorMsg'))
        return
      }
      this.testLdapLoginStatus = true
      try {
        const data = await requestLdap(this.category, {
          msg_type: 'testing_login',
          ...this.userLoginForm
        })
        this.$message.success(data.msg)
      } catch (error) {
        this.$message.error(error.message)
      } finally {
        this.testLdapLoginStatus = false
      }
    }
  }
}
</script>
