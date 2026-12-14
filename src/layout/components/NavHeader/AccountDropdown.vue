<template>
  <div class="header-tools header-profile">
    <HeaderDropdown
      ref="accountDropdown"
      :label="currentUser.name || $t('AccountMenu.Personal')"
      popper-class="nav-account-dropdown"
      max-height="calc(100dvh - 60px)"
      @command="handleClick"
      @visible-change="handleVisibleChange"
    >
      <el-avatar :src="avatarUrl" class="header-avatar" />
      <span v-if="!isMobile">{{ currentUser.name }}</span>
      <el-icon class="el-icon--right"><ArrowDown /></el-icon>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item command="ProfileIndex">
            <svg-icon icon-class="nav-setting" />
            {{ $t('AccountMenu.Personal') }}
          </el-dropdown-item>

          <el-dropdown-item command="PasswordAndSSHKey">
            <svg-icon icon-class="nav-user-login" />
            {{ $t('PasswordAndSSHKey') }}
          </el-dropdown-item>

          <el-dropdown-item command="ProfileSecurity">
            <svg-icon icon-class="nav-shield" />
            {{ $t('AccountMenu.Security') }}
          </el-dropdown-item>

          <el-dropdown-item command="Preferences">
            <svg-icon icon-class="nav-sliders" />
            {{ $t('Preferences') }}
          </el-dropdown-item>

          <AccountSubmenu
            ref="languageMenu"
            icon="language-globe"
            :label="$t('LanguageMenu')"
            :value="currentLanguage"
            :options="languageOptions"
            @open="$refs.themeMenu.close()"
            @command="changeLanguage"
          />

          <AccountSubmenu
            ref="themeMenu"
            icon="nav-palette"
            :label="$t('ColorMode')"
            :value="themeMode"
            :options="themeOptions"
            @open="$refs.languageMenu.close()"
            @command="changeTheme"
          />

          <el-dropdown-item command="lock" divided>
            <svg-icon icon-class="nav-lock" />
            {{ $t('ScreenLock.LockNow') }}
          </el-dropdown-item>

          <el-dropdown-item command="logout">
            <svg-icon icon-class="nav-logout" />
            {{ $t('Logout') }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </HeaderDropdown>
  </div>
</template>

<script>
import { logout } from '@/utils/request'
import { lockWebSession } from '@/composables/useWebSessionLock'
import { mapGetters } from 'vuex'
import { getAssetUrl } from '@/utils/assets'
import HeaderDropdown from './HeaderDropdown.vue'
import AccountSubmenu from './AccountSubmenu.vue'
import { getI18nLocale, getLangCode } from '@/i18n/utils'

export default {
  name: 'AccountDropdown',
  components: { HeaderDropdown, AccountSubmenu },
  data() {
    return {
      avatarUrl: getAssetUrl('img/avatar.png'),
      showApiKey: false,
      restoreFocus: false
    }
  },
  computed: {
    ...mapGetters(['currentUser', 'isMobile', 'publicSettings', 'themeMode']),
    languageOptions() {
      return (this.publicSettings.LANGUAGES || []).map(({ code, name }) => ({
        value: code,
        label: name
      }))
    },
    currentLanguage() {
      const codes = this.languageOptions.map((item) => item.value)
      return [getLangCode(true), getI18nLocale()].find((code) => codes.includes(code)) || 'en'
    },
    themeOptions() {
      return [
        { value: 'light', label: this.$t('ColorModeLight'), icon: 'nav-sun' },
        { value: 'dark', label: this.$t('ColorModeDark'), icon: 'nav-moon' },
        { value: 'auto', label: this.$t('FollowSystem'), icon: 'nav-monitor' }
      ]
    }
  },
  methods: {
    handleVisibleChange(visible) {
      if (visible) return
      this.$refs.languageMenu?.close()
      this.$refs.themeMenu?.close()
      if (this.restoreFocus) {
        this.restoreFocus = false
        this.$nextTick(() => this.$refs.accountDropdown?.focusTrigger())
      }
    },
    closeMenu(keyboard) {
      this.restoreFocus = keyboard
      this.$refs.accountDropdown?.handleClose()
    },
    changeLanguage(code, keyboard) {
      this.closeMenu(keyboard)
      this.$axios.get(`/core/i18n/${code}/`).finally(() => {
        window.location.reload()
      })
    },
    changeTheme(mode, keyboard) {
      this.$store.dispatch('settings/setThemeMode', mode)
      this.closeMenu(keyboard)
    },
    handleClick(val) {
      switch (val) {
        case 'ProfileIndex':
          this.$router.push({ name: 'Profile' })
          break
        case 'PasswordAndSSHKey':
          this.$router.push({ name: 'SSHKeyList' })
          break
        case 'ProfileSecurity':
          this.$router.push({ name: 'ProfileSecurity' })
          break
        case 'Preferences':
          this.$router.push({ name: 'Preferences' })
          break
        case 'lock':
          lockWebSession().catch(() => this.$message.error(this.$t('ScreenLock.LoadFailed')))
          break
        case 'logout':
          this.logout()
          break
      }
    },
    async logout() {
      const currentOrg = this.$store.getters.currentOrg
      if (currentOrg && (currentOrg.autoEnter || currentOrg.is_system)) {
        await this.$store.dispatch('users/setCurrentOrg', this.$store.getters.preOrg)
      }
      logout(this.$route.fullPath)
    }
  }
}
</script>

<style lang="scss" scoped>
.header-profile {
  display: flex;
  align-items: center;
  height: 100%;

  .el-dropdown {
    display: flex;
    align-items: center;
    height: 100%;
    color: #fff;
  }
}

.header-avatar {
  height: 24px;
  width: 24px;
  margin-right: 5px;
  vertical-align: middle;
  background: white;
}

:global(.nav-account-dropdown .svg-icon) {
  flex: 0 0 auto;
  font-size: 14px;
}
</style>
