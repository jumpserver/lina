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
        <el-dropdown-menu>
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
            @open="$refs.themeMenu.close()"
            @command="changeLanguage"
          />

          <AccountSubmenu
            ref="themeMenu"
            :icon="currentTheme.icon"
            :label="$t('ColorMode')"
            :value="currentTheme.value"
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
    ...mapGetters(['currentUser', 'isMobile', 'publicSettings', 'themeMode']),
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
  min-width: min(192px, 100vw - 32px);
  max-width: min(260px, 100vw - 32px);
  padding: 4px 20px;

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

<style lang="scss">
// Inset the background while keeping the full row clickable, including the path to submenus.
.nav-account-dropdown .el-dropdown-menu__item {
  --el-dropdown-menuItem-hover-fill: transparent;
  --el-dropdown-menuItem-hover-color: var(--el-text-color-regular);

  position: relative;
  isolation: isolate;

  &.is-active {
    --el-dropdown-menuItem-hover-color: var(--color-primary);
  }

  &:not(.is-disabled):is(:hover, :focus)::before {
    content: '';
    position: absolute;
    inset: 0 6px;
    z-index: -1;
    border-radius: var(--list-corner-radius, 4px);
    background: var(--el-fill-color);
    pointer-events: none;
  }
}
</style>
