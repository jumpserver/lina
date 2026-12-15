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
      <header class="screen-lock-topbar">
        <div class="screen-lock-brand">
          <img
            v-if="customLogo && !logoFailed"
            :src="customLogo"
            alt=""
            class="screen-lock-brand-mark"
            @error="logoFailed = true"
          />
          <LogoSymbol v-else class="screen-lock-brand-mark" />
          <span :title="productName">{{ productName }}</span>
        </div>
        <!-- Remount on sign-out so a pending menu animation cannot steal focus. -->
        <el-dropdown
          :key="state.loginRequired ? 'relogin' : 'lock'"
          trigger="click"
          placement="bottom-end"
          :teleported="false"
          :show-arrow="false"
          popper-class="screen-lock-theme-menu"
          @command="changeTheme"
        >
          <button type="button" class="screen-lock-theme-toggle" :aria-label="$t('ColorMode')">
            <svg-icon :icon-class="currentTheme.icon" />
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="option in themeOptions"
                :key="option.value"
                :command="option.value"
                :aria-current="option.value === currentTheme.value ? 'true' : undefined"
              >
                <svg-icon :icon-class="option.icon" />
                {{ option.label }}
                <el-icon v-if="option.value === currentTheme.value"><Check /></el-icon>
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <span
          v-if="!unconfirmed && !state.error && !state.logoutAt && !state.loginRequired"
          class="screen-lock-security-indicator"
        >
          {{ $t('ScreenLock.SecureLabel') }}
        </span>
      </header>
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
          <header class="screen-lock-header">
            <div class="screen-lock-heading" tabindex="-1">
              <el-icon :size="20" class="screen-lock-status-icon"><Lock /></el-icon>
              <h1>
                {{
                  $t(
                    state.logoutAt
                      ? 'ScreenLock.SignedOut'
                      : state.error
                        ? 'ScreenLock.CheckFailed'
                        : unconfirmed
                          ? 'ScreenLock.Checking'
                          : 'ScreenLock.Title'
                  )
                }}
              </h1>
            </div>
            <p
              v-if="
                !state.logoutAt &&
                !state.error &&
                !unconfirmed &&
                state.session?.has_password !== false
              "
              class="screen-lock-description"
            >
              {{ $t('ScreenLock.Description') }}
            </p>
          </header>
          <dl v-if="state.session" class="screen-lock-user">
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
          <p v-else-if="!state.error" class="screen-lock-description">
            {{ $t('ScreenLock.Checking') }}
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
import LogoSymbol from '@/layout/components/NavLeft/LogoSymbol.vue'
import SessionWarnings from './SessionWarnings.vue'
import { isDefaultInterfaceLogo } from '@/utils/interfaceLogo'
import { getThemeOptions } from '@/utils/theme/mode'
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
    LogoSymbol,
    SessionWarnings,
    VueMarkdown: defineAsyncComponent(() => import('@/components/Widgets/VueMarkdown/index.vue'))
  },
  data: () => ({
    warningTarget: null,
    countdownNow: Date.now(),
    countdownTimer: null,
    logoFailed: false,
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
    productName() {
      return this.appearance.login_title || 'JumpServer'
    },
    customLogo() {
      const logo = this.appearance.logo_logout
      return isDefaultInterfaceLogo(logo) ? '' : logo.trim()
    },
    footerContent() {
      if (!this.$store.getters.publicSettings.INTERFACE) return ''
      if (this.appearance.footer_content) return this.appearance.footer_content
      return this.$store.getters.publicSettings.XPACK_ENABLED
        ? ''
        : `© 2014–${new Date().getFullYear()} FIT2CLOUD`
    },
    themeOptions() {
      return getThemeOptions(this.$t)
    },
    currentTheme() {
      return (
        this.themeOptions.find((option) => option.value === this.$store.getters.themeMode) ||
        this.themeOptions[0]
      )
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
          ? this.$t('ScreenLock.AttemptsRemaining', { count: remaining })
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
    changeTheme(mode) {
      this.$store.dispatch('settings/setThemeMode', mode)
    },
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
  min-height: min(312px, 70vh);
  gap: 24px;
  padding: 32px max(16px, (100% - 386px) / 2);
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
.screen-lock-password-input :deep(.el-input__inner) {
  height: 100%;
  border: 0;
  background: var(--screen-lock-input-bg);
  box-shadow: 0 0 0 1000px var(--screen-lock-input-bg) inset !important;
  -webkit-text-fill-color: var(--screen-lock-text);
  caret-color: var(--screen-lock-text);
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
