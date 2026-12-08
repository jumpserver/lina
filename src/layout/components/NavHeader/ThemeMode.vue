<template>
  <el-dropdown-item
    v-for="(item, index) in options"
    :key="item.value"
    :command="`theme:${item.value}`"
    :divided="index === 0"
    :class="['theme-mode-menu-item', { 'is-active': themeMode === item.value }]"
    :aria-label="`${$t('Theme')}: ${item.label}`"
    :aria-current="themeMode === item.value ? 'true' : undefined"
  >
    <el-icon class="theme-mode-option-icon"><component :is="item.icon" /></el-icon>
    <span>{{ item.label }}</span>
    <el-icon v-if="themeMode === item.value" class="theme-mode-check"><Check /></el-icon>
  </el-dropdown-item>
</template>

<script>
import { mapGetters } from 'vuex'

export default {
  name: 'ThemeMode',
  computed: {
    ...mapGetters(['themeMode']),
    options() {
      return [
        { value: 'light', label: this.$t('Light'), icon: 'Sunny' },
        { value: 'dark', label: this.$t('Dark'), icon: 'Moon' },
        { value: 'auto', label: this.$t('FollowSystem'), icon: 'Monitor' }
      ]
    }
  }
}
</script>

<style lang="scss">
.nav-account-dropdown .theme-mode-menu-item {
  display: flex;
  align-items: center;

  &.is-active {
    color: var(--color-primary);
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
}
</style>
