<template>
  <div class="header-tools header-profile">
    <el-dropdown
      ref="accountDropdown"
      popper-class="nav-header-dropdown nav-account-dropdown"
      :show-timeout="50"
      @command="handleClick"
      @visible-change="handleVisibleChange"
    >
      <span ref="accountTrigger" class="el-dropdown-link">
        <el-avatar :src="avatarUrl" class="header-avatar" />
        <span v-if="!isMobile">{{ currentUser.name }}</span>
        <el-icon class="el-icon--right"><ArrowDown /></el-icon>
      </span>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item command="ProfileIndex">
            <svg-icon class="icon" icon-class="nav-setting" />
            {{ $t('PersonalSettings') }}
          </el-dropdown-item>

          <el-dropdown-item command="PasswordAndSSHKey">
            <svg-icon class="icon" icon-class="key" />
            {{ $t('PasswordAndSSHKey') }}
          </el-dropdown-item>

          <el-dropdown-item command="ProfileSecurity">
            <svg-icon class="icon" icon-class="security" />
            {{ $t('PersonalSecurity.Title') }}
          </el-dropdown-item>

          <el-dropdown-item command="Preferences">
            <svg-icon class="icon" icon-class="preference" />
            {{ $t('Preferences') }}
          </el-dropdown-item>

          <ThemeMode ref="themeMode" @command="handleThemeCommand" />

          <el-dropdown-item command="lock" divided>
            <svg-icon class="icon" icon-class="lock" />
            {{ $t('ScreenLock.LockNow') }}
          </el-dropdown-item>

          <el-dropdown-item command="logout">
            <svg-icon class="icon" icon-class="logout" />
            {{ $t('Logout') }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script>
import { logout } from '@/utils/request'
import { lockWebSession } from '@/composables/useWebSessionLock'
import { mapGetters } from 'vuex'
import { getAssetUrl } from '@/utils/assets'
import ThemeMode from './ThemeMode.vue'

export default {
  name: 'AccountDropdown',
  components: { ThemeMode },
  data() {
    return {
      avatarUrl: getAssetUrl('img/avatar.png'),
      showApiKey: false,
      restoreThemeFocus: false
    }
  },
  computed: {
    ...mapGetters(['currentUser', 'isMobile'])
  },
  created() {},
  methods: {
    handleVisibleChange(visible) {
      if (visible) return
      this.$refs.themeMode?.close()
      if (this.restoreThemeFocus) {
        this.restoreThemeFocus = false
        this.$nextTick(() => this.$refs.accountTrigger?.focus({ preventScroll: true }))
      }
    },
    handleThemeCommand(command, keyboard) {
      this.restoreThemeFocus = keyboard
      this.handleClick(command)
      this.$refs.accountDropdown?.handleClose()
    },
    handleClick(val) {
      switch (val) {
        case 'theme:light':
        case 'theme:dark':
        case 'theme:auto':
          this.$store.dispatch('settings/setThemeMode', val.slice('theme:'.length))
          break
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

  .el-dropdown-link {
    display: flex;
    align-items: center;
    height: 100%;
    line-height: 1;
    color: inherit;
    outline: none !important;
    box-shadow: none !important;

    &:focus,
    &:focus-visible,
    &:active {
      outline: none !important;
      box-shadow: none !important;
    }
  }
}

.header-avatar {
  height: 24px;
  width: 24px;
  margin-right: 5px;
  vertical-align: middle;
  background: white;
}

.icon {
  flex: 0 0 auto;
  font-size: 14px;
}
</style>
