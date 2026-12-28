<template>
  <div class="header-tools header-profile">
    <HeaderDropdown
      ref="accountDropdown"
      :label="currentUser.name || currentUser.username || $t('AccountMenu.Personal')"
      popper-class="nav-account-dropdown"
      max-height="calc(100dvh - 60px)"
      @command="handleClick"
      @visible-change="handleVisibleChange"
    >
      <el-avatar :src="avatarUrl" class="header-avatar" />
      <span v-if="showHeaderName" class="account-name text-overflow" :title="currentUser.name">{{
        currentUser.name
      }}</span>
      <svg-icon class="account-chevron" icon-class="tree-chevron" aria-hidden="true" />
      <template #dropdown>
        <!-- A pointer leaving the closing menu must not steal keyboard focus from the avatar. -->
        <el-dropdown-menu :inert="restoreFocus">
          <li v-if="!showHeaderName" role="presentation" class="account-summary">
            <el-avatar :size="32" :src="avatarUrl" class="account-summary__avatar" />
            <div class="account-summary__identity">
              <strong>{{ currentUser.name || currentUser.username }}</strong>
              <span v-if="currentUser.name">{{ currentUser.username }}</span>
            </div>
          </li>
          <el-dropdown-item command="ProfileIndex" :divided="!showHeaderName">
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
            @open="closeSubmenus('languageMenu')"
            @command="changeLanguage"
          />

          <AccountSubmenu
            ref="themeMenu"
            :icon="currentTheme.icon"
            :label="$t('ColorMode')"
            :value="currentTheme.value"
            :options="themeOptions"
            @open="closeSubmenus('themeMenu')"
            @command="changeTheme"
          />

          <AccountSubmenu
            ref="layoutMenu"
            :icon="`nav-layout-${navigationLayout}`"
            :label="$t('NavigationLayout.Title')"
            :value="navigationLayout"
            :options="layoutOptions"
            @open="closeSubmenus('layoutMenu')"
            @command="changeLayout"
          />

          <el-dropdown-item command="lock" divided>
            <svg-icon icon-class="nav-lock" />
            {{ $t('ScreenLock.LockNow') }}
          </el-dropdown-item>

          <el-dropdown-item class="is-danger" command="logout">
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
import { getCurrentThemeOption, getThemeOptions } from '@/utils/theme/mode'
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
    ...mapGetters(['currentUser', 'isMobile', 'publicSettings', 'themeMode', 'navigationLayout']),
    showHeaderName() {
      return !this.isMobile && !!this.currentUser.name
    },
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
      return getThemeOptions(this.$t)
    },
    currentTheme() {
      return getCurrentThemeOption(this.themeOptions, this.themeMode)
    },
    layoutOptions() {
      return [
        {
          value: 'sidebar',
          label: this.$t('NavigationLayout.Sidebar'),
          icon: 'nav-layout-sidebar'
        },
        { value: 'tabs', label: this.$t('NavigationLayout.Tabs'), icon: 'nav-layout-tabs' }
      ]
    }
  },
  methods: {
    closeSubmenus(except) {
      for (const name of ['languageMenu', 'themeMenu', 'layoutMenu']) {
        if (name !== except) this.$refs[name]?.close()
      }
    },
    handleVisibleChange(visible) {
      if (visible) {
        this.restoreFocus = false
        return
      }
      this.closeSubmenus()
      if (this.restoreFocus) {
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
    changeLayout(layout, keyboard) {
      this.$store.commit('users/SET_NAVIGATION_LAYOUT', layout)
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

  .account-name {
    max-width: var(--account-name-limit);
  }

  .el-dropdown {
    display: flex;
    align-items: center;
    height: 100%;
    color: #fff;
  }

  .account-chevron {
    flex: none;
    width: 8px;
    height: 8px;
    margin-left: 8px;
    fill: none;
    transform: rotate(90deg);
  }

  .header-avatar + .account-chevron {
    margin-left: 5px;
  }
}

.header-avatar {
  flex: none;
  height: 24px;
  width: 24px;
  margin-right: 5px;
  vertical-align: middle;
  background: white;
}

.account-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  min-width: calc(min(192px, 100vw - 32px) - 2 * var(--dropdown-inset));
  max-width: calc(min(260px, 100vw - 32px) - 2 * var(--dropdown-inset));
  padding: 4px calc(20px - var(--dropdown-inset));

  &__avatar {
    flex: none;
    background: white;
  }

  &__identity {
    display: flex;
    flex-direction: column;
    min-width: 0;
    color: var(--el-text-color-secondary);
    font-size: var(--dropdown-item-font-size);
    font-weight: 400;
    line-height: 16px;

    strong,
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    strong {
      color: var(--el-text-color-primary);
      font-size: calc(1em + 1px);
      font-weight: 600;
      line-height: 18px;
    }
  }
}
</style>
