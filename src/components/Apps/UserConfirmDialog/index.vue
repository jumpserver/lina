<template>
  <SettingsDialog
    v-bind="$attrs"
    v-model:visible="visible"
    :close-on-click-modal="false"
    destroy-on-close
    :title="title"
    :description="hint"
    class="user-confirm-dialog"
    :width="isFaceCaptureVisible ? '600px' : '520px'"
    @close="handleDialogClose"
  >
    <el-alert
      v-if="confirmTypeRequired === 'relogin'"
      :title="$t('IdentityConfirm.ReloginHint')"
      :closable="false"
      type="warning"
    />
    <div v-else class="user-confirm-dialog__fields jms-form-controls">
      <div
        v-if="!showPassword"
        class="user-confirm-dialog__field"
        @keydown.esc.capture="handleMethodEscape"
      >
        <label class="settings-field-label" :for="methodId">{{
          $t('IdentityConfirm.Method')
        }}</label>
        <SettingsSelect
          :id="methodId"
          class="user-confirm-dialog__select"
          :value="subTypeSelected"
          :options="methodOptions"
          :fit-content="false"
          :clearable="false"
          @input="subTypeSelected = $event"
          @change="handleSubTypeChange"
        />
      </div>
      <div v-if="!noCodeMFA.includes(subTypeSelected)" class="user-confirm-dialog__field">
        <label class="settings-field-label" :for="secretId">
          {{ $t(showPassword ? 'LoginPasswordSetting' : 'IdentityConfirm.Code') }}
        </label>
        <div class="user-confirm-dialog__code-row">
          <el-input
            :id="secretId"
            v-model="secretValue"
            class="user-confirm-dialog__input jms-input-spacing"
            :placeholder="inputPlaceholder"
            :show-password="showPassword"
            :autocomplete="showPassword ? 'current-password' : 'one-time-code'"
            @keyup.enter="handleConfirm"
          />
          <el-button
            v-if="subTypeSelected === 'sms' || subTypeSelected === 'email'"
            :disabled="smsBtnDisabled"
            class="user-confirm-dialog__code-button"
            @click="sendCode"
          >
            {{ smsBtnText }}
          </el-button>
        </div>
      </div>
      <iframe v-if="passkeyVisible" :src="passkeyUrl" style="display: none" />
      <iframe
        v-if="isFaceCaptureVisible && subTypeSelected === 'face' && faceCaptureUrl"
        ref="faceCaptureFrame"
        class="user-confirm-dialog__face-frame"
        :src="faceCaptureUrl"
        allow="camera"
        sandbox="allow-scripts allow-same-origin"
      />
    </div>
    <template #footer>
      <el-button class="dialog-cancel-action" @click="visible = false">{{
        $t('Cancel')
      }}</el-button>
      <el-button v-if="confirmTypeRequired === 'relogin'" type="primary" @click="logout">
        {{ $t('IdentityConfirm.GoToLogin') }}
      </el-button>
      <el-button
        v-else-if="subTypeSelected === 'passkey'"
        :loading="passkeyVisible"
        class="confirm-btn"
        type="primary"
        @click="handlePasskeyVerify"
      >
        {{ $tc('Next') }}
      </el-button>
      <el-button
        v-else-if="subTypeSelected === 'face'"
        v-show="!isFaceCaptureVisible"
        class="confirm-btn"
        type="primary"
        @click="handleFaceCapture"
      >
        {{ $tc('VerifyFace') }}
      </el-button>
      <el-button v-else class="confirm-btn" type="primary" @click="handleConfirm">
        {{ $t('Confirm') }}
      </el-button>
    </template>
  </SettingsDialog>
</template>

<script>
import { logout } from '@/utils/request'
import { useId } from 'vue'
import SettingsDialog from '@/components/Settings/SettingsDialog.vue'
import SettingsSelect from '@/components/Settings/SettingsSelect.vue'
import { encryptPassword } from '@/utils/secure'
import * as _ from 'lodash-es'

export default {
  name: 'UserConfirmDialog',
  components: { SettingsDialog, SettingsSelect },
  setup() {
    return { methodId: useId(), secretId: useId() }
  },
  props: {
    url: {
      type: String,
      default: ''
    },
    handler: {
      type: Function,
      default: null
    }
  },
  data() {
    return {
      title: this.$t('CurrentUserVerify'),
      subTypeSelected: '',
      inputPlaceholder: '',
      smsBtnText: this.$t('SendVerificationCode'),
      smsBtnDisabled: false,
      smsCodeTimer: null,
      smsCodeGeneration: 0,
      confirmTypeRequired: '',
      subTypeChoices: [],
      secretValue: '',
      visible: false,
      callback: null,
      cancel: null,
      processing: false,
      confirmGeneration: 0,
      isFaceCaptureVisible: false,
      faceToken: null,
      faceCaptureUrl: null,
      faceStatusTimer: null,
      faceStatusRequestPending: false,
      faceCaptureGeneration: 0,
      noCodeMFA: ['face', 'passkey'],
      passkeyVisible: false,
      passkeyStatusTimer: null,
      passkeyTimeout: null,
      passkeyRequestPending: false,
      passkeyGeneration: 0,
      passkeyUrl: '/api/v1/authentication/passkeys/login/?mfa=1',
      closeReason: ''
    }
  },
  computed: {
    hint() {
      if (this.confirmTypeRequired === 'relogin') return ''
      return this.$t(this.showPassword ? 'IdentityConfirm.PasswordHint' : 'IdentityConfirm.MFAHint')
    },
    methodOptions() {
      return this.subTypeChoices.map(({ name, display_name, disabled }) => ({
        value: name,
        label: display_name,
        disabled
      }))
    },
    showPassword() {
      return this.confirmTypeRequired === 'password'
    }
  },
  mounted() {
    this.$eventBus.$on('showConfirmDialog', this.performConfirm)
    window.addEventListener('message', this.handleFaceCaptureMessage)
  },
  deactivated() {
    this.stopSmsCodeCountdown()
  },
  beforeUnmount() {
    this.$eventBus.$off('showConfirmDialog', this.performConfirm)
    window.removeEventListener('message', this.handleFaceCaptureMessage)
    this.confirmGeneration += 1
    this.stopSmsCodeCountdown()
    this.stopPasskeyVerification()
    this.stopFaceCapture()
  },
  methods: {
    handleMethodEscape(event) {
      // An open select handles Escape itself. A closed select also consumes it.
      if (event.target.getAttribute('aria-expanded') !== 'false') return
      event.stopPropagation()
      this.visible = false
    },
    handleSubTypeChange(val) {
      this.confirmGeneration += 1
      this.stopSmsCodeCountdown()
      if (val !== 'passkey') {
        this.stopPasskeyVerification()
      }
      if (val !== 'face') {
        this.stopFaceCapture()
      }

      this.inputPlaceholder = this.subTypeChoices.filter(
        (item) => item.name === val
      )[0]?.placeholder
      this.secretValue = ''
    },
    performConfirm: _.debounce(function ({ response, callback, cancel }) {
      if (this.processing || this.visible) {
        return
      }
      this.processing = true
      this.closeReason = ''
      this.title = this.$t('CurrentUserVerify')
      this.callback = callback
      this.cancel = cancel
      const generation = ++this.confirmGeneration
      this.$log.debug('perform confirm action')
      const confirmType = response.data?.code
      const confirmUrl = '/api/v1/authentication/confirm/'
      this.$axios
        .get(confirmUrl, {
          params: { confirm_type: confirmType },
          disableFlashErrorMsg: true
        })
        .then((data) => {
          if (generation !== this.confirmGeneration) return
          this.confirmTypeRequired = data.confirm_type

          if (this.confirmTypeRequired === 'relogin') {
            this.title = this.$t('NeedReLogin')
            if (data.relogin_required !== false) {
              this.visible = true
              return
            }
            // A recent login is already proof of identity; no extra user action is needed.
            return this.$axios
              .post(
                confirmUrl,
                { confirm_type: 'relogin', secret_key: 'x' },
                { disableFlashErrorMsg: true }
              )
              .then(() => {
                if (generation === this.confirmGeneration) this.onSuccess()
              })
              .catch((err) => {
                if (generation !== this.confirmGeneration) return
                if (err.response?.data?.code !== 'relogin_required') throw err
                // The recent-login window may have expired since discovery. Ask before leaving.
                this.visible = true
              })
          }
          this.subTypeChoices = data.content
          const defaultSubType = this.subTypeChoices.filter((item) => !item.disabled)[0]
          this.subTypeSelected = defaultSubType.name
          this.inputPlaceholder = defaultSubType.placeholder
          this.visible = true
        })
        .catch((err) => {
          if (generation !== this.confirmGeneration) return
          const data = err.response?.data
          const msg = data?.error || data?.detail || data?.msg || this.$t('GetConfirmTypeFailed')
          this.$message.error(msg)
          this.callback = null
          this.cancel = null
          cancel(err)
        })
        .finally(() => {
          if (generation === this.confirmGeneration) this.processing = false
        })
    }, 500),
    logout() {
      const { pathname, search, hash } = window.location
      this.handleDialogClose()
      logout(`${pathname}${search}${hash}`)
    },
    stopSmsCodeCountdown() {
      this.smsCodeGeneration += 1
      if (this.smsCodeTimer) {
        clearInterval(this.smsCodeTimer)
        this.smsCodeTimer = null
      }
      this.smsBtnText = this.$t('SendVerificationCode')
      this.smsBtnDisabled = false
    },
    sendCode() {
      if (this.smsBtnDisabled) {
        return
      }
      this.stopSmsCodeCountdown()
      const generation = this.smsCodeGeneration
      this.smsBtnDisabled = true
      let request
      try {
        request = this.$axios.post(
          `/api/v1/authentication/mfa/select/`,
          { type: this.subTypeSelected },
          { disableFlashErrorMsg: true }
        )
      } catch {
        this.smsBtnDisabled = false
        this.$message.error(this.$tc('FailedToSendVerificationCode'))
        return
      }
      Promise.resolve(request).then(
        () => {
          if (generation !== this.smsCodeGeneration) {
            return
          }
          this.$message.success(this.$tc('VerificationCodeSent'))
          let time = 60
          this.smsBtnText = `${this.$t('Pending')}: ${time}`

          const timer = setInterval(() => {
            if (generation !== this.smsCodeGeneration) {
              clearInterval(timer)
              return
            }
            time -= 1
            if (time <= 0) {
              this.stopSmsCodeCountdown()
              return
            }
            this.smsBtnText = `${this.$t('Pending')}: ${time}`
          }, 1000)
          this.smsCodeTimer = timer
        },
        (err) => {
          if (generation !== this.smsCodeGeneration) {
            return
          }
          this.smsBtnDisabled = false
          const data = err?.response?.data
          const msg =
            data?.error || data?.detail || data?.msg || this.$tc('FailedToSendVerificationCode')
          this.$message.error(msg)
        }
      )
    },
    handlePasskeyVerify() {
      this.checkPasskeyStatus()
    },
    checkPasskeyStatus() {
      this.stopPasskeyVerification()
      this.passkeyVisible = true
      const generation = this.passkeyGeneration
      const url = '/api/v1/authentication/confirm/check/?confirm_type=mfa'
      this.passkeyStatusTimer = setInterval(() => {
        if (generation !== this.passkeyGeneration || this.passkeyRequestPending) return
        this.passkeyRequestPending = true
        this.$axios
          .get(url, { disableFlashErrorMsg: true, skipUserConfirmation: true })
          .then(() => {
            if (generation !== this.passkeyGeneration) return
            this.onSuccess()
          })
          .catch(() => {
            // No confirmation yet; keep checking until completion or timeout.
          })
          .finally(() => {
            if (generation === this.passkeyGeneration) this.passkeyRequestPending = false
          })
      }, 2000)
      this.passkeyTimeout = setTimeout(() => {
        if (generation !== this.passkeyGeneration) return
        this.stopPasskeyVerification()
        this.$message.error(this.$tc('PasskeyTimeout'))
      }, 20000)
    },
    stopPasskeyVerification() {
      this.passkeyGeneration += 1
      if (this.passkeyStatusTimer) clearInterval(this.passkeyStatusTimer)
      if (this.passkeyTimeout) clearTimeout(this.passkeyTimeout)
      this.passkeyStatusTimer = null
      this.passkeyTimeout = null
      this.passkeyRequestPending = false
      this.passkeyVisible = false
    },
    startFaceCapture() {
      const url = '/api/v1/authentication/face/context/'
      this.stopFaceCapture()
      const generation = this.faceCaptureGeneration
      this.$axios
        .post(url)
        .then((data) => {
          if (generation !== this.faceCaptureGeneration) return
          const token = data['token']
          const uiIndex = window.location.pathname.indexOf('/ui/')
          const sitePrefix = uiIndex > 0 ? window.location.pathname.slice(0, uiIndex) : ''
          this.faceToken = token
          this.faceCaptureUrl = `${sitePrefix}/luna/facelive/capture?token=${encodeURIComponent(token)}`
          this.isFaceCaptureVisible = true

          this.faceStatusTimer = setInterval(() => {
            if (this.faceStatusRequestPending) return
            this.faceStatusRequestPending = true
            this.$axios
              .get(url + `?token=${encodeURIComponent(token)}`)
              .then((state) => {
                if (generation !== this.faceCaptureGeneration) return
                if (!state['is_finished']) return
                this.clearFaceStatusTimer()
                this.isFaceCaptureVisible = false
                this.faceCaptureUrl = null
                if (state['success']) {
                  this.handleConfirm()
                } else {
                  this.$message.error(state['error_message'] || this.$tc('ConfirmFailed'))
                }
              })
              .catch((error) => {
                if (generation !== this.faceCaptureGeneration) return
                if ([403, 404].includes(error.response?.status)) {
                  this.stopFaceCapture()
                  this.$message.error(this.$tc('FailedToStartFaceCapture'))
                }
              })
              .finally(() => {
                if (generation === this.faceCaptureGeneration) this.faceStatusRequestPending = false
              })
          }, 1000)
        })
        .catch(() => {
          if (generation !== this.faceCaptureGeneration) return
          this.$message.error(this.$tc('FailedToStartFaceCapture'))
        })
    },
    handleFaceCapture() {
      this.startFaceCapture()
    },
    clearFaceStatusTimer() {
      if (this.faceStatusTimer) {
        clearInterval(this.faceStatusTimer)
        this.faceStatusTimer = null
      }
      this.faceStatusRequestPending = false
    },
    stopFaceCapture() {
      this.faceCaptureGeneration += 1
      this.clearFaceStatusTimer()
      this.faceToken = null
      this.faceCaptureUrl = null
      this.isFaceCaptureVisible = false
    },
    handleFaceCaptureMessage(event) {
      const frame = this.$refs.faceCaptureFrame
      if (!frame || event.source !== frame.contentWindow || !this.faceCaptureUrl) return
      if (event.origin !== new URL(this.faceCaptureUrl, window.location.origin).origin) return
      const message = event.data
      if (message?.source === 'jumpserver-facelive' && message.event === 'retry_requested') {
        this.startFaceCapture()
      }
    },
    resetDialogState() {
      this.secretValue = ''
      this.stopSmsCodeCountdown()
      this.stopPasskeyVerification()
      this.stopFaceCapture()
      this.processing = false
    },
    handleDialogClose() {
      this.confirmGeneration += 1
      const shouldCancel = this.closeReason !== 'success'
      this.resetDialogState()
      this.visible = false
      if (shouldCancel && this.cancel) {
        this.cancel(new Error('confirm dialog closed'))
      }
      this.closeReason = ''
      this.callback = null
      this.cancel = null
    },
    onSuccess() {
      this.confirmGeneration += 1
      this.closeReason = 'success'
      this.secretValue = ''
      this.processing = false
      this.stopSmsCodeCountdown()
      this.stopPasskeyVerification()
      this.stopFaceCapture()
      // 先捕获 callback 引用：this.visible = false 会触发 Dialog @close →
      // handleDialogClose，那里会把 this.callback 置 null,若在 nextTick 里再取
      // this.callback 就会是 null，导致 "this.callback is not a function"。
      const callback = this.callback
      this.visible = false
      this.$nextTick(() => {
        if (typeof callback === 'function') {
          callback()
        }
      })
    },
    handleConfirm() {
      if (this.confirmTypeRequired === 'relogin') {
        return this.logout()
      }
      if (this.subTypeSelected === 'otp' && this.secretValue.length !== 6) {
        return this.$message.error(this.$tc('MFAErrorMsg'))
      }

      const data = {
        confirm_type: this.confirmTypeRequired,
        mfa_type: this.confirmTypeRequired === 'mfa' ? this.subTypeSelected : '',
        secret_key:
          this.confirmTypeRequired === 'password'
            ? encryptPassword(this.secretValue)
            : this.secretValue
      }
      const generation = this.confirmGeneration

      this.$axios
        .post(`/api/v1/authentication/confirm/`, data)
        .then(() => {
          if (generation === this.confirmGeneration) this.onSuccess()
        })
        .catch((err) => {
          if (generation !== this.confirmGeneration) return
          this.$message.error(err.message || this.$tc('ConfirmFailed'))
          this.stopFaceCapture()
        })
    }
  }
}
</script>

<style scoped>
.user-confirm-dialog__fields,
.user-confirm-dialog__field {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}
.user-confirm-dialog__field {
  gap: 6px;
}
.user-confirm-dialog__field .settings-field-label {
  line-height: 20px;
}
.user-confirm-dialog__select {
  width: 100%;
  --settings-select-value-weight: 400;
}
.user-confirm-dialog__code-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.user-confirm-dialog__input {
  flex: 1 1 150px;
  min-width: 0;
}
.user-confirm-dialog__code-button {
  max-width: 100%;
  height: auto;
  min-height: 30px;
  white-space: normal;
  overflow-wrap: anywhere;
}
.user-confirm-dialog__face-frame {
  display: block;
  width: 100%;
  height: 600px;
  border: 0;
}
</style>
