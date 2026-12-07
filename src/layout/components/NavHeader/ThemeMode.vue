<template>
  <el-dropdown
    class="theme-mode"
    popper-class="nav-header-dropdown theme-mode-dropdown"
    trigger="click"
    :show-timeout="50"
    @command="handleCommand"
  >
    <button type="button" class="theme-mode-trigger" :title="$t('Theme')" :aria-label="$t('Theme')">
      <el-icon><component :is="currentIcon" /></el-icon>
    </button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item
          v-for="item in options"
          :key="item.value"
          :command="item.value"
          :class="{ 'is-active': themeMode === item.value }"
        >
          <el-icon class="theme-mode-option-icon"><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
          <el-icon v-if="themeMode === item.value" class="theme-mode-check"><Check /></el-icon>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script>
import { mapGetters } from 'vuex'

export default {
  name: 'ThemeMode',
  computed: {
    ...mapGetters(['themeMode', 'resolvedTheme']),
    currentIcon() {
      return this.resolvedTheme === 'dark' ? 'Moon' : 'Sunny'
    },
    options() {
      return [
        { value: 'light', label: this.$t('Light'), icon: 'Sunny' },
        { value: 'dark', label: this.$t('Dark'), icon: 'Moon' },
        { value: 'auto', label: this.$t('FollowSystem'), icon: 'Monitor' }
      ]
    }
  },
  methods: {
    handleCommand(mode) {
      this.$store.dispatch('settings/setThemeMode', mode)
    }
  }
}
</script>

<style lang="scss" scoped>
.theme-mode {
  display: flex;
  align-items: center;
  height: 100%;
}

.theme-mode-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: #fff;
  font-size: 15px;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.75);
    outline-offset: -3px;
  }
}

.theme-mode-option-icon {
  flex: 0 0 auto;
  margin-right: 6px;
}

.theme-mode-check {
  flex: 0 0 auto;
  margin-left: auto;
  padding-left: 12px;
  color: var(--color-primary);
}
</style>

<style lang="scss">
.theme-mode-dropdown .el-dropdown-menu__item {
  display: flex;
  align-items: center;
  min-width: 190px;
}

.theme-mode-dropdown .el-dropdown-menu__item.is-active {
  color: var(--color-primary);
}
</style>
