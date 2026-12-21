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
        <Organization class="organization" />
      </li>
    </ul>
    <ul class="navbar-right" :class="{ 'is-pointer': pointerInteraction }">
      <li v-if="canSearchAll || canSearchSettings" class="header-item header-icon none-hover">
        <Search :can-search-settings="canSearchSettings" :can-search-all="canSearchAll" />
      </li>
      <li class="header-item header-icon">
        <SiteMessages />
      </li>
      <li v-if="$hasPerm(['rbac.view_webterminal'])" class="header-item header-icon">
        <el-tooltip
          :disabled="$hideButtonTooltips"
          :content="$tc('WebTerminal')"
          :show-after="500"
          effect="dark"
        >
          <WebTerminal :aria-label="$tc('WebTerminal')" />
        </el-tooltip>
      </li>
      <li v-if="ticketsEnabled" class="header-item header-hover">
        <el-tooltip
          :disabled="$hideButtonTooltips"
          :content="$tc('Ticket')"
          :show-after="500"
          effect="dark"
        >
          <Tickets />
        </el-tooltip>
      </li>
      <li
        v-if="canSearchSettings"
        class="header-item header-icon"
        @pointerenter="markPointerInteraction"
      >
        <SystemSetting />
      </li>
      <li
        v-else-if="hasJumpGate(publicSettings) && $hasPerm('rbac.view_jdmc')"
        class="header-item header-hover header-jumpgate"
        @pointerenter="markPointerInteraction"
      >
        <a href="#/settings/jumpgate">{{ $t('GatewaySettings') }}</a>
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
import { hasJumpGate } from '@/utils/jumpgate'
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
  computed: {
    ...mapGetters(['sidebar', 'publicSettings', 'currentOrgRoles', 'currentViewRoute', 'isMobile']),
    canSearchSettings() {
      return this.$hasPerm('settings.view_setting')
    },
    canSearchAll() {
      return this.$hasPerm(
        'users.view_user | users.view_usergroup | assets.view_asset | accounts.view_account | perms.view_assetpermission'
      )
    },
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
    orgsShow() {
      return this.$route.meta?.showOrganization !== false && this.$hasLicense()
    }
  },
  methods: {
    hasJumpGate,
    markPointerInteraction,
    toggleSideBar() {
      this.$store.dispatch('app/toggleSideBar')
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
  --nav-hover-bg: rgba(0, 0, 0, 12%);

  position: relative;
  display: flex;
  align-items: center;
  min-height: $headerHeight;
  background-color: var(--banner-bg);

  html.dark & {
    --nav-hover-bg: rgba(255, 255, 255, 14%);
  }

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
    height: 32px;
    line-height: 32px;
    margin: 0 8px;
    padding: 1px 8px !important;
    border-radius: 5px;
    border: 0;
    background-color: var(--nav-hover-bg);
    color: #fff;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 1px;
    }
  }

  .navbar-left {
    $logo-width: 200px;
    $org-min-width: 180px;
    $gap: 16px;

    display: flex;
    align-items: stretch;
    flex: 1 1 auto;
    gap: $gap;
    margin-right: 8px;
    height: $headerHeight;

    &:has(.organization-item) {
      min-width: $logo-width + $gap + $org-min-width;
    }

    .left-item {
      display: flex;
      align-items: center;
      flex: 0 0 auto;

      .nav-logo {
        display: flex;
        align-items: center;
        height: 100%;
        width: $logo-width;

        &:hover {
          background: var(--nav-hover-bg);
        }
      }

      &.organization-item {
        flex-shrink: 1;
        min-width: 0;
      }

      .organization {
        display: flex;
        align-items: center;
        min-width: $org-min-width;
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

  // A compact sidebar can hide the account name before the header switches to mobile.
  @media screen and (min-width: 993px) {
    .hamburger-container ~ .navbar-right {
      flex-shrink: 0;
    }
  }

  .navbar-right {
    --nav-action-padding: 10px;

    display: flex;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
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

      // A long account name can yield space without covering the organization selector.
      &.header-profile {
        flex-shrink: 1;
        min-width: 0;

        > *,
        :deep(.el-dropdown),
        :deep(.header-menu-trigger) {
          min-width: 0;
        }
      }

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
      & :deep(.header-menu-trigger) {
        padding-inline: var(--nav-action-padding);
      }

      & :deep(.el-link),
      & :deep(.el-link__inner),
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
      background: var(--nav-hover-bg);
      pointer-events: none;
    }
  }
}

// The sidebar takes over the organization selector at the same breakpoint.
@media screen and (max-width: 992px) {
  .navbar {
    .navbar-left {
      display: none;
    }

    .navbar-right {
      --nav-action-padding: clamp(4px, 10vw - 20px, 10px);

      margin-right: 4px;

      // Let the text link yield space before shrinking the touch targets.
      .header-jumpgate {
        flex-shrink: 1;
        min-width: 0;

        > a {
          display: block;
          overflow: hidden;
          line-height: $headerHeight;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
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
