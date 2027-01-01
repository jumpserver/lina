<template>
  <dialog
    ref="dialog"
    class="web-session-lock-shield"
    :aria-label="
      $t(
        state.loggingOut
          ? 'Logout'
          : state.loginRequired
            ? 'ScreenLock.SignedOut'
            : 'ScreenLock.Title'
      )
    "
    @cancel.prevent
  >
    <div v-show="!state.loggingOut" class="screen-lock-surface">
      <!-- Keep navigation from interrupting an unconfirmed lock or a pending logout. -->
      <LockHeader
        :key="state.loginRequired ? 'relogin' : 'lock'"
        :can-navigate="
          state.loginRequired || (!unconfirmed && !state.error && !state.logoutAt && !busy)
        "
      />
      <div class="screen-lock-content">
        <div ref="warnings" class="screen-lock-warnings" />
        <el-card
          v-if="state.loginRequired"
          class="screen-lock-form-card screen-lock-relogin-card"
          shadow="never"
        >
          <div class="screen-lock-relogin-status" role="status">
            <el-icon :size="26" class="screen-lock-relogin-icon" aria-hidden="true"
              ><Lock
            /></el-icon>
            <h1>{{ $t('ScreenLock.SignedOut') }}</h1>
            <p class="screen-lock-description">{{ $t('LoginRequiredMsg') }}</p>
          </div>
          <el-button
            class="screen-lock-unlock-button screen-lock-relogin-button"
            @click="$event.detail < 2 && goToLogin()"
          >
            {{ $t('ReLogin') }}
          </el-button>
        </el-card>
        <el-card v-else class="screen-lock-form-card" shadow="never">
          <header class="screen-lock-heading" tabindex="-1">
            <svg
              class="screen-lock-status-icon"
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M12 17v-4a10 10 0 0 1 20 0v4" />
              <rect
                x="6"
                y="17"
                width="32"
                height="24"
                rx="7"
                fill="currentColor"
                fill-opacity=".1"
              />
              <circle cx="22" cy="27" r="3.25" fill="currentColor" stroke="none" />
              <path d="M22 29v4" />
            </svg>
            <h1 v-if="showPasswordField" class="screen-lock-description">
              {{ $t('ScreenLock.Description') }}
            </h1>
            <h1 v-else-if="state.logoutAt">{{ $t('ScreenLock.SignedOut') }}</h1>
            <h1 v-else-if="state.error">{{ $t('ScreenLock.CheckFailed') }}</h1>
            <h1 v-else-if="unconfirmed">{{ $t('ScreenLock.Checking') }}</h1>
            <h1 v-else>{{ $t('ScreenLock.Title') }}</h1>
          </header>
          <dl v-if="userDisplayName" class="screen-lock-user">
            <dt class="screen-lock-label">{{ $t('User') }}</dt>
            <dd class="screen-lock-user-value">
              {{ userDisplayName }}
            </dd>
          </dl>
          <p
            v-if="state.logoutAt"
            class="screen-lock-description screen-lock-logout-reason"
            role="status"
          >
            {{ $t('ScreenLock.TooManyFailures') }}
          </p>
          <p
            v-if="
              !state.logoutAt && (state.error || (displayedError && !state.session?.has_password))
            "
            class="screen-lock-error"
            role="alert"
          >
            {{ displayedError || $t('ScreenLock.LoadFailed') }}
          </p>
          <div v-if="state.logoutAt" class="screen-lock-countdown" role="status" aria-live="polite">
            <el-button
              class="screen-lock-unlock-button screen-lock-return-button"
              @click="returnToLogin"
            >
              {{ $t('ScreenLock.ReturnToLoginCountdown', { seconds: logoutRemaining }) }}
            </el-button>
          </div>
          <el-form
            v-else-if="showPasswordField"
            label-position="top"
            class="screen-lock-form"
            @submit.prevent="unlock"
          >
            <el-form-item
              class="screen-lock-password-field"
              :label="$t('ScreenLock.Password')"
              :error="state.error ? '' : displayedError"
            >
              <el-input
                ref="passwordInput"
                v-model="password"
                type="password"
                show-password
                class="screen-lock-password-input"
                autocomplete="current-password"
                :disabled="busy"
                autofocus
              />
            </el-form-item>
            <el-button
              native-type="submit"
              :loading="pendingAction === 'unlock'"
              :disabled="!password || busy"
              class="screen-lock-unlock-button"
              >{{ $t('ScreenLock.Unlock') }}</el-button
            >
          </el-form>
          <p
            v-else-if="!state.error && !unconfirmed && state.session"
            class="screen-lock-unset-message"
            role="status"
          >
            {{ $t('ScreenLock.Unset') }}
          </p>
          <div v-if="!state.logoutAt" class="screen-lock-actions">
            <el-button
              v-if="state.error"
              class="screen-lock-unlock-button"
              :loading="pendingAction === 'retry'"
              :disabled="busy"
              @click="retry"
            >
              {{ $t('ScreenLock.Retry') }}
            </el-button>
            <el-button
              :link="logoutAsText"
              :class="logoutAsText ? 'screen-lock-logout-button' : 'screen-lock-unlock-button'"
              :loading="pendingAction === 'logout'"
              :disabled="busy"
              @click="exit"
              >{{ $t('ScreenLock.Logout') }}</el-button
            >
          </div>
        </el-card>
      </div>
      <footer
        v-if="(state.locked || state.loginRequired) && footerContent"
        class="screen-lock-footer"
      >
        <VueMarkdown v-if="appearance.footer_content" :source="footerContent" breaks />
        <template v-else>{{ footerContent }}</template>
      </footer>
    </div>
  </dialog>
  <SessionWarnings
    v-if="!state.loginRequired"
    :append-to="blocked ? warningTarget : null"
    :idle-remaining="state.idleRemaining"
    :expiry-remaining="state.expiryRemaining"
  />
</template>

<script>
import { defineAsyncComponent } from 'vue'
import LockHeader from './LockHeader.vue'
import SessionWarnings from './SessionWarnings.vue'
import { describeWebSessionError } from '@/utils/webSessionLock'
import {
  webSessionLockState,
  startWebSessionLock,
  unlockWebSession,
  refreshWebSessionLock,
  logoutLockedSession,
  goToLogin,
  returnToWebLogin
} from '@/composables/useWebSessionLock'

export default {
  name: 'WebScreenLock',
  components: {
    LockHeader,
    SessionWarnings,
    VueMarkdown: defineAsyncComponent(() => import('@/components/Widgets/VueMarkdown/index.vue'))
  },
  data: () => ({
    warningTarget: null,
    countdownNow: Date.now(),
    countdownTimer: null,
    password: '',
    error: '',
    pendingAction: ''
  }),
  computed: {
    state: () => webSessionLockState,
    userDisplayName() {
      const { name, username } = this.state.session?.user || {}
      return name && username ? `${name} (${username})` : name || username || ''
    },
    busy() {
      return this.pendingAction !== ''
    },
    appearance() {
      return this.$store.getters.publicSettings.INTERFACE || {}
    },
    footerContent() {
      if (!this.$store.getters.publicSettings.INTERFACE) return ''
      if (this.appearance.footer_content) return this.appearance.footer_content
      return this.$store.getters.publicSettings.XPACK_ENABLED
        ? ''
        : `© 2014–${new Date().getFullYear()} FIT2CLOUD`
    },
    unconfirmed() {
      return !this.state.session?.locked
    },
    showPasswordField() {
      return (
        !this.state.loginRequired &&
        !this.state.loggingOut &&
        !this.state.logoutAt &&
        !this.state.error &&
        !this.unconfirmed &&
        !!this.state.session?.has_password
      )
    },
    logoutAsText() {
      return Boolean(this.state.error || this.state.session?.has_password)
    },
    displayedError() {
      if (this.state.error) {
        return this.state.errorInfo
          ? this.$t(this.state.errorInfo.key, this.state.errorInfo.params)
          : this.describeError(null)
      }
      const remaining = this.state.attemptsRemaining
      return (
        this.error ||
        (this.state.session?.has_password && remaining !== null && remaining > 0 && remaining < 5
          ? this.$t('ScreenLock.AttemptsRemaining', { count: remaining }, remaining)
          : '')
      )
    },
    logoutRemaining() {
      return Math.max(1, Math.ceil((this.state.logoutAt - this.countdownNow) / 1000))
    },
    blocked() {
      return !this.state.ready || this.state.locked || this.state.loginRequired
    }
  },
  watch: {
    showPasswordField(visible) {
      if (!visible) {
        this.password = ''
        this.error = ''
      } else if (!this.busy) {
        this.focusPassword()
      }
    },
    password(value) {
      if (!value && this.$refs.passwordInput?.passwordVisible) {
        this.$refs.passwordInput.passwordVisible = false
      }
    },
    'state.logoutAt'(at) {
      clearInterval(this.countdownTimer)
      this.countdownNow = Date.now()
      if (at) {
        this.countdownTimer = setInterval(() => {
          this.countdownNow = Date.now()
        }, 250)
      }
    },
    blocked() {
      this.syncDialog()
    },
    'state.ready'() {
      this.syncDialog()
    },
    'state.loginRequired'() {
      this.password = ''
      this.syncDialog()
    }
  },
  mounted() {
    this.warningTarget = this.$refs.warnings
    this.syncDialog()
    startWebSessionLock().catch(() => {})
  },
  beforeUnmount() {
    clearInterval(this.countdownTimer)
  },
  methods: {
    goToLogin,
    returnToLogin: returnToWebLogin,
    async focusPassword() {
      await this.$nextTick()
      if (this.$refs.dialog?.open) this.$refs.passwordInput?.focus()
    },
    async syncDialog() {
      await this.$nextTick()
      const dialog = this.$refs.dialog
      if (this.state.loginRequired && dialog) {
        if (!dialog.open) dialog.showModal()
        dialog.querySelector('.screen-lock-relogin-button')?.focus({ preventScroll: true })
        return
      }
      if (this.state.ready && this.state.locked && dialog && !dialog.open) {
        this.error = ''
        dialog.showModal()
        const target = dialog.querySelector('input') || dialog.querySelector('.screen-lock-heading')
        target?.focus({ preventScroll: true })
      } else if (this.state.ready && !this.state.locked && dialog?.open) {
        this.password = ''
        dialog.close()
      }
    },
    async unlock() {
      if (!this.password || this.busy) return
      this.pendingAction = 'unlock'
      this.error = ''
      try {
        await unlockWebSession(this.password)
      } catch (error) {
        const remaining = error.response?.data?.attempts_remaining
        if (error.response?.status === 400 && Number.isInteger(remaining)) {
          this.error = ''
          return
        }
        this.error =
          error.response?.status === 400
            ? this.$t('ScreenLock.UnlockFailed')
            : this.describeError(error)
      } finally {
        this.password = ''
        this.pendingAction = ''
        await this.focusPassword()
      }
    },
    async retry() {
      if (this.busy) return
      this.pendingAction = 'retry'
      this.error = ''
      try {
        await refreshWebSessionLock()
      } catch (error) {
        this.error = this.describeError(error)
      } finally {
        this.pendingAction = ''
        await this.focusPassword()
      }
    },
    async exit() {
      this.pendingAction = 'logout'
      try {
        await logoutLockedSession()
      } catch (error) {
        this.error = this.describeError(error)
      } finally {
        this.pendingAction = ''
      }
    },
    describeError(error) {
      const { key, params } = describeWebSessionError(error)
      return this.$t(key, params)
    }
  }
}
</script>

<style src="./screen-lock.css" />
<style scoped>
.web-session-lock-shield {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100svh;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}
.web-session-lock-shield::backdrop {
  background: var(--el-bg-color-page);
}

.screen-lock-actions {
  flex-direction: column;
}
.screen-lock-actions > .el-button + .el-button {
  margin-left: 0;
}

.screen-lock-form-card :deep(.el-card__body) {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 24px;
  padding: 32px max(20px, (100% - 320px) / 2);
}
.screen-lock-form-card:has(.screen-lock-form, .screen-lock-unset-message) :deep(.el-card__body) {
  min-height: clamp(434px, 100dvh - 144px, 480px);
}
.screen-lock-form-card:has(.screen-lock-unset-message) :deep(.el-card__body) {
  justify-content: space-between;
}
.screen-lock-form .screen-lock-password-field.el-form-item {
  margin: 0;
}
.screen-lock-form .screen-lock-password-field :deep(.el-form-item__label) {
  min-height: 0;
  height: auto;
  margin: 0 0 6px;
  padding: 0;
  color: var(--screen-lock-text);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}
.screen-lock-password-field :deep(.el-form-item__error) {
  position: static;
  width: 100%;
  margin-top: 8px;
  padding: 0;
  font-size: 13px;
  line-height: 20px;
}
.screen-lock-password-input :deep(.el-input__wrapper) {
  height: var(--screen-lock-control-height);
  min-height: var(--screen-lock-control-height);
  padding-inline: 12px;
  border-radius: var(--screen-lock-control-radius);
  background: var(--screen-lock-input-bg);
  border: 1px solid var(--screen-lock-border);
  box-shadow: none;
  transition:
    border-color 150ms,
    background-color 150ms;
}
.screen-lock-password-input :deep(.el-input__wrapper:hover) {
  border-color: color-mix(in srgb, var(--screen-lock-accent) 45%, var(--screen-lock-border));
  background: var(--screen-lock-input-bg);
}
.screen-lock-password-input :deep(.el-input__wrapper.is-focus) {
  border-color: var(--screen-lock-accent);
  box-shadow: none;
}
/* Keep the password field neutral while its validation message stays red. */
.screen-lock-password-field.el-form-item.is-error
  :deep(.screen-lock-password-input.el-input > .el-input__wrapper) {
  border-color: var(--screen-lock-border) !important;
  box-shadow: none !important;
}
.screen-lock-password-field.el-form-item.is-error
  :deep(.screen-lock-password-input.el-input > .el-input__wrapper:hover) {
  border-color: color-mix(
    in srgb,
    var(--screen-lock-accent) 45%,
    var(--screen-lock-border)
  ) !important;
}
.screen-lock-password-field.el-form-item.is-error
  :deep(.screen-lock-password-input.el-input > .el-input__wrapper.is-focus) {
  border-color: var(--screen-lock-accent) !important;
}
.screen-lock-password-field :deep(.screen-lock-password-input.el-input .el-input__inner) {
  height: 100%;
  border: 0;
  background: var(--screen-lock-input-bg);
  box-shadow: 0 0 0 1000px var(--screen-lock-input-bg) inset !important;
  color: var(--el-text-color-regular);
  -webkit-text-fill-color: currentColor;
  caret-color: currentColor;
  font-size: 14px;
}
.screen-lock-password-input :deep(.el-input__password) {
  width: 32px;
  height: 30px;
  margin-inline-end: -8px;
  border-radius: 5px;
  font-size: 17px;
}
.screen-lock-password-input :deep(.el-input__password:hover) {
  color: var(--screen-lock-text);
  background-color: var(--el-fill-color);
}
</style>
