<template>
  <div class="navbar">
    <hamburger
      v-if="isMobile"
      :is-active="sidebar.opened"
      class="hamburger-container is-show-menu"
      @toggle-click="toggleSideBar"
    />
    <ul class="navbar-left">
      <li class="left-item">
        <div class="nav-logo">
          <Logo v-if="showLogo" :collapse="false" />
        </div>
      </li>
      <li v-if="orgsShow" class="left-item organization-item">
        <Organization :disabled="orgsDisabled" class="organization" />
      </li>
    </ul>
    <ul class="navbar-right" :class="{ 'is-pointer': pointerInteraction }">
      <li
        v-if="
          $hasPerm(
            'users.view_user | users.view_usergroup | assets.view_asset | accounts.view_account | perms.view_assetpermission'
          )
        "
        class="header-item header-icon none-hover"
      >
        <Search @search-open="handleSearchOpen" />
      </li>
      <li class="header-item header-icon">
        <el-tooltip :content="$tc('SiteMessageList')" :show-after="500" effect="dark">
          <SiteMessages />
        </el-tooltip>
      </li>
      <li v-if="$hasPerm(['rbac.view_webterminal'])" class="header-item header-icon">
        <el-tooltip :content="$tc('WebTerminal')" :show-after="500" effect="dark">
          <WebTerminal />
        </el-tooltip>
      </li>
      <li v-if="ticketsEnabled" class="header-item header-hover">
        <el-tooltip :content="$tc('Ticket')" :show-after="500" effect="dark">
          <Tickets />
        </el-tooltip>
      </li>
      <li v-if="$hasPerm('settings.view_setting')" class="header-item header-icon">
        <el-tooltip :content="$tc('SystemSetting')" :show-after="500" effect="dark">
          <SystemSetting />
        </el-tooltip>
      </li>
      <li class="header-item active-menu" @pointerenter="markPointerInteraction">
        <Help />
      </li>
      <li class="header-item header-profile" @pointerenter="markPointerInteraction">
        <AccountDropdown />
      </li>
    </ul>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import inputModality, { markPointerInteraction } from '@/components/Settings/inputModality'
import Hamburger from '@/components/Widgets/Hamburger'
import AccountDropdown from './AccountDropdown'
import SiteMessages from './SiteMessages'
import Help from './Help'
import WebTerminal from './WebTerminal'
import Tickets from './Tickets'
import Organization from './Organization'
import SystemSetting from './SystemSetting'
import Logo from '../NavLeft/Logo'
import Search from './Search'

export default {
  components: {
    Hamburger,
    Organization,
    AccountDropdown,
    Help,
    Tickets,
    WebTerminal,
    SiteMessages,
    SystemSetting,
    Logo,
    Search
  },
  mixins: [inputModality],
  data() {
    return {
      searchOpen: false
    }
  },
  computed: {
    ...mapGetters(['sidebar', 'publicSettings', 'currentOrgRoles', 'currentViewRoute', 'isMobile']),
    ticketsEnabled() {
      return (
        this.publicSettings['TICKETS_ENABLED'] &&
        this.$hasLicense() &&
        this.$hasPerm('tickets.view_ticket | tickets.view_workflow')
      )
    },
    showLogo() {
      return this.$store.state.settings.sidebarLogo
    },
    orgsDisabled() {
      return this.$route.meta?.disableOrgsChange === true
    },
    orgsShow() {
      return this.$route.meta?.showOrganization !== false && this.$hasLicense()
    }
  },
  methods: {
    markPointerInteraction,
    toggleSideBar() {
      this.$store.dispatch('app/toggleSideBar')
    },
    handleSearchOpen(val) {
      // this.searchOpen = val
    }
  }
}
</script>
<style lang="scss" scoped>
@use '@/styles/variables' as *;

:global(.nav-header-dropdown.el-dropdown__popper .el-dropdown-menu) {
  margin: 4px 0;
}

.navbar {
  --nav-control-radius: 4px;

  position: relative;
  display: flex;
  align-items: center;
  min-height: $headerHeight;
  background-color: var(--banner-bg);

  ul {
    margin: 0;
    padding-inline-start: 0;
    list-style: none;
  }

  .is-show-menu {
    display: none;
  }

  .hamburger-container {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 25px;
    line-height: 25px;
    margin: 0 8px;
    padding: 1px 8px !important;
    border-radius: 5px;
    border-color: $color-primary;
    background-color: white;
    color: var(--text-primary);
    cursor: pointer;
    transition: 0.2s;
    opacity: 0.7;
  }

  .navbar-left {
    display: flex;
    align-items: stretch;
    flex: 1 1 auto;
    gap: 16px;
    min-width: 0;
    height: $headerHeight;

    .left-item {
      display: flex;
      align-items: center;
      flex: 0 0 auto;

      .nav-logo {
        display: flex;
        align-items: center;
        height: 100%;
        width: 200px;

        &:hover {
          background: rgba(0, 0, 0, 12%);
        }
      }

      &.organization-item {
        min-width: 0;
      }

      .organization {
        display: flex;
        align-items: center;
        min-width: 180px;
        max-width: min(360px, 28vw);
        height: 100%;
      }

      // 未找到与之对应的
      & :deep(.el-sub-menu__title) {
        font-family: 'Open Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif;
        padding: 0 8px;
        line-height: $headerHeight;
        height: $headerHeight;
      }

      // 未找到与之对应的
      & :deep(.svg-icon) {
        color: #fff !important;
      }
    }
  }

  .navbar-right {
    display: flex;
    align-items: center;
    flex: 0 0 auto;
    margin-left: auto;
    margin-right: 10px;
    height: $headerHeight;

    .header-item {
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      height: 100%;
      line-height: 1;
      padding-right: 10px;
      padding-left: 10px;

      > * {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
      }

      & :deep(.svg-icon) {
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
        color: #fff;
        font-size: 15px;
      }

      & :deep(.el-badge) {
        --el-badge-size: 12px;
        --el-badge-font-size: 10px;
        --el-badge-padding: 3px;

        display: flex;
        align-items: center;
        height: 100%;
        vertical-align: top;

        .el-link {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100%;
          vertical-align: baseline;
        }

        .el-badge__content--primary {
          background-color: #fff;
        }

        .el-badge__content.is-fixed {
          top: 7px;
          right: -2px;
          min-width: var(--el-badge-size);
          transform: translate(50%, -50%);
          line-height: 1;
          border: none;
          box-shadow: 0 0 0 1px var(--banner-bg);
          color: var(--color-primary);
        }
      }

      & :deep(.el-link),
      & :deep(.el-dropdown),
      & :deep(.el-dropdown-link),
      & :deep(.el-tooltip__trigger),
      & :deep(.header-tools) {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
      }

      & :deep(.el-dropdown-link) {
        cursor: pointer;
        outline: none;
        box-shadow: none;

        &:focus,
        &:focus-visible,
        &:active {
          outline: none;
          box-shadow: none;
        }
      }

      & :deep(i) {
        display: flex;
        align-items: center;
        line-height: 1;
        color: #fff;
        font-size: 16px;

        &.el-icon--right {
          font-size: 13px;
        }
      }

      & :deep(i.el-dialog__close) {
        color: #7c7e7f;
      }

      &.none-hover {
        padding: 0;
      }

      &:not(.none-hover) {
        position: relative;
        isolation: isolate;
      }
    }

    .header-item:not(.none-hover, :hover, :focus-within) :deep(.svg-icon),
    &.is-pointer .header-item:not(.none-hover, :hover) :deep(.svg-icon) {
      opacity: 0.88;
    }

    .header-item:not(.none-hover):hover::before,
    &:not(.is-pointer) .header-item:has(.header-menu-trigger:focus-visible)::before {
      content: '';
      position: absolute;
      inset: 0 0.5px;
      z-index: -1;
      border-radius: var(--nav-control-radius);
      background: rgba(0, 0, 0, 12%);
      pointer-events: none;
    }
  }
}

@media screen and (max-width: 1006px) {
  .navbar {
    .navbar-left {
      display: none;
    }

    .navbar-right {
      min-width: 0;
      margin-right: 4px;

      .header-item {
        padding-right: 6px;
        padding-left: 6px;
      }

      .header-profile {
        padding-right: 2px;
      }
    }
  }
}

@media screen and (max-width: 480px) {
  .active-menu {
    display: none !important;
  }
}
</style>
