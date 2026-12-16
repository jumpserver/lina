<template>
  <header class="screen-lock-topbar">
    <a class="screen-lock-brand" :href="homeUrl" :aria-label="$t('GoHomePage')">
      <img
        v-if="customLogo && !logoFailed"
        :src="customLogo"
        alt=""
        class="screen-lock-brand-mark"
        @error="logoFailed = true"
      />
      <LogoSymbol v-else class="screen-lock-brand-mark" />
      <span class="screen-lock-brand-name" :title="productName">{{ productName }}</span>
    </a>
    <nav class="screen-lock-nav" :aria-label="$t('ScreenLock.SecureLabel')">
      <a class="screen-lock-home" :href="homeUrl">{{ $t('ScreenLock.Home') }}</a>
      <el-dropdown
        v-if="currentLanguage"
        class="screen-lock-language"
        trigger="click"
        placement="bottom-end"
        :teleported="false"
        :show-arrow="false"
        :disabled="!canNavigate"
        max-height="min(360px, 100dvh - 100px)"
        popper-class="screen-lock-menu screen-lock-language-menu"
        @command="changeLanguage"
      >
        <button
          type="button"
          class="screen-lock-language-toggle"
          :aria-label="`${$t('Language')}: ${currentLanguage.name}`"
          :disabled="!canNavigate"
        >
          <svg-icon icon-class="language-globe" />
          <span>{{ currentLanguage.name }}</span>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path
              d="M1.5 3.75 6 8.25l4.5-4.5"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="language in languages"
              :key="language.code"
              :command="language.code"
              :aria-current="language.code === currentLanguage.code ? 'true' : undefined"
            >
              <span :lang="language.code">{{ language.name }}</span>
              <el-icon v-if="language.code === currentLanguage.code"><Check /></el-icon>
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-dropdown
        trigger="click"
        placement="bottom-end"
        :teleported="false"
        :show-arrow="false"
        popper-class="screen-lock-menu screen-lock-theme-menu"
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
    </nav>
  </header>
</template>

<script>
import LogoSymbol from '@/layout/components/NavLeft/LogoSymbol.vue'
import { getI18nLocale, getLangCode } from '@/i18n/utils'
import { isDefaultInterfaceLogo } from '@/utils/interfaceLogo'
import { getCurrentThemeOption, getThemeOptions } from '@/utils/theme/mode'
import { describeWebSessionError } from '@/utils/webSessionLock'

export default {
  name: 'LockHeader',
  components: { LogoSymbol },
  props: {
    canNavigate: Boolean
  },
  data: () => ({ logoFailed: false }),
  computed: {
    homeUrl() {
      return this.canNavigate ? '/' : undefined
    },
    productName() {
      return this.$store.getters.publicSettings.INTERFACE?.login_title?.trim() || 'JumpServer'
    },
    customLogo() {
      const logo = this.$store.getters.publicSettings.INTERFACE?.logo_logout
      return isDefaultInterfaceLogo(logo) ? '' : logo.trim()
    },
    languages() {
      return this.$store.getters.publicSettings.LANGUAGES || []
    },
    currentLanguage() {
      const code = getLangCode(true)
      const locale = getI18nLocale()
      return (
        this.languages.find((item) => item.code === code) ||
        this.languages.find((item) => item.code === locale) ||
        this.languages[0]
      )
    },
    themeOptions() {
      return getThemeOptions(this.$t)
    },
    currentTheme() {
      return getCurrentThemeOption(this.themeOptions, this.$store.getters.themeMode)
    }
  },
  methods: {
    async changeLanguage(code) {
      if (!this.canNavigate || code === getLangCode(true)) return
      try {
        await this.$axios.get(`/core/i18n/${code}/`, {
          disableFlashErrorMsg: true,
          timeout: 10000
        })
      } catch (error) {
        // A native modal covers global messages attached to document.body.
        const dialog = this.$el?.closest('dialog[open]')
        if (!dialog || !this.canNavigate) return
        const { key, params } = describeWebSessionError(error)
        this.$message({
          appendTo: dialog,
          placement: 'bottom',
          type: 'error',
          message: this.$t(key, params)
        })
        return
      }
      if (this.canNavigate && this.$el?.closest('dialog[open]')) window.location.reload()
    },
    changeTheme(mode) {
      this.$store.dispatch('settings/setThemeMode', mode)
    }
  }
}
</script>
