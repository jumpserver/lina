<template>
  <div class="navbar" :style="headerSizes">
    <hamburger
      v-if="isMobile"
      :is-active="sidebar.opened"
      class="hamburger-container"
      @toggle-click="toggleSideBar"
    />
    <ul class="navbar-left">
      <li v-if="!isMobile && showLogo" class="left-item">
        <div class="nav-logo">
          <Logo :collapse="false" />
        </div>
      </li>
      <li ref="controls" class="left-item organization-item">
        <Organization v-if="showOrganization" class="organization" />
      </li>
    </ul>
    <ul ref="tools" class="navbar-right" :class="{ 'is-pointer': pointerInteraction }">
      <li v-if="canSearch" ref="search" class="header-item header-search">
        <Search
          :class="{ 'is-compact': compactSearch }"
          :can-search-settings="canSearchSettings"
          :can-search-all="canSearchAll"
        />
      </li>
      <li class="header-item header-icon">
        <SiteMessages />
      </li>
      <li v-if="$hasPerm(['rbac.view_webterminal'])" class="header-item header-icon">
        <WebTerminal />
      </li>
      <li v-if="ticketsEnabled" class="header-item header-hover">
        <Tickets />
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
      <li ref="profile" class="header-item header-profile" @pointerenter="markPointerInteraction">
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

// Keep the measurement and rendered widths in sync even before the stylesheet loads.
const headerSizes = {
  '--organization-min-width': '150px',
  '--controls-gap': '8px',
  '--search-width': '220px',
  '--search-margin': '5px',
  '--search-icon-width': '36px'
}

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
  props: {
    organizationEnabled: Boolean,
    showOrganization: Boolean
  },
  emits: ['organization-placement'],
  data() {
    return { compactSearch: true, headerSizes }
  },
  computed: {
    ...mapGetters(['sidebar', 'publicSettings', 'isMobile']),
    canSearch() {
      return this.canSearchAll || this.canSearchSettings
    },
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
    }
  },
  watch: {
    organizationEnabled: 'scheduleHeaderLayout',
    canSearch: 'scheduleHeaderLayout'
  },
  mounted() {
    this.updateHeaderLayout()
    this.headerObserver = new ResizeObserver(this.scheduleHeaderLayout)
    this.headerObserver.observe(this.$refs.controls)
    this.headerObserver.observe(this.$refs.tools)
    this.headerObserver.observe(this.$el)
  },
  beforeUnmount() {
    this.headerObserver.disconnect()
    cancelAnimationFrame(this.headerFrame)
  },
  methods: {
    hasJumpGate,
    markPointerInteraction,
    scheduleHeaderLayout() {
      cancelAnimationFrame(this.headerFrame)
      this.headerFrame = requestAnimationFrame(this.updateHeaderLayout)
    },
    updateHeaderLayout() {
      // Measure both controls together. Switching search modes must not change the budget.
      const { controls, profile, tools, search } = this.$refs
      const px = (name) => parseFloat(headerSizes[name])
      const actionsWidth =
        tools.getBoundingClientRect().width - (search?.getBoundingClientRect().width || 0)
      const width =
        this.$el.getBoundingClientRect().right -
        controls.getBoundingClientRect().left -
        parseFloat(getComputedStyle(tools).marginRight) -
        actionsWidth -
        px('--controls-gap')
      const org = this.organizationEnabled ? px('--organization-min-width') : 0
      const icon = this.canSearch ? px('--search-icon-width') : 0
      this.compactSearch = width < org + px('--search-width') + px('--search-margin')

      // A long account name can ellipsize to make room for the organization and search icon.
      const name = profile.querySelector('.account-name')
      const available = width + (name?.getBoundingClientRect().width || 0)
      const fits = available >= org + icon
      profile.style.setProperty(
        '--account-name-limit',
        Math.max(0, available - icon - (fits ? org : 0)) + 'px'
      )
      this.$emit('organization-placement', fits ? 'header' : 'sidebar')
    },
    toggleSideBar() {
      this.$store.dispatch('app/toggleSideBar')
    }
  }
}
</script>
<style lang="scss" scoped>
@use '@/styles/variables' as *;

.navbar {
  --nav-control-height: 28px;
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

  .hamburger-container {
    position: relative;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--nav-control-height);
    height: var(--nav-control-height);
    margin: 0 8px;
    padding: 0;
    border-radius: var(--nav-control-radius);
    border: 0;
    background-color: rgba(255, 255, 255, 0.08);
    color: #fff;
    cursor: pointer;

    // Extend the touch target into the gutters without enlarging the visible button.
    &::after {
      content: '';
      position: absolute;
      width: $headerHeight;
      height: $headerHeight;
    }

    @media (hover: hover) {
      &:hover {
        background-color: var(--nav-hover-bg);
      }
    }

    &:active,
    &[aria-expanded='true'] {
      background-color: var(--nav-hover-bg);
    }

    &:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 1px;
    }
  }

  .navbar-left {
    $logo-width: 200px;

    display: flex;
    align-items: stretch;
    flex: 1 0 auto;
    gap: 16px;
    margin-right: var(--controls-gap);
    height: $headerHeight;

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
        flex: 1 1 0;
        container-type: inline-size;
        min-width: 0;
      }

      .organization {
        display: flex;
        align-items: center;
        max-width: min(100%, 360px, max(var(--organization-min-width), 28vw));
        height: 100%;

        :deep(.el-select__caret svg) {
          width: 12px;
          height: 12px;
        }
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
    --nav-action-padding: 10px;

    display: flex;
    align-items: center;
    flex: none;
    margin-left: auto;
    margin-right: 10px;
    height: $headerHeight;

    .header-item {
      position: relative;
      isolation: isolate;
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
      & :deep(.header-menu-trigger),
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
    }

    .header-item:not(.header-search, :hover, :focus-within) :deep(.svg-icon),
    &.is-pointer .header-item:not(.header-search, :hover) :deep(.svg-icon) {
      opacity: 0.88;
    }

    .header-item:not(.header-search):is(:hover, :active)::before,
    &:not(.is-pointer) .header-item:has(.header-menu-trigger:focus-visible)::before {
      content: '';
      position: absolute;
      inset: 0 0.5px;
      z-index: -1;
      background: var(--nav-hover-bg);
      pointer-events: none;

      .mobile & {
        height: var(--nav-control-height);
        margin: auto;
        border-radius: var(--nav-control-radius);
      }
    }

    // Keep the full hit area. The avatar and text link need their natural width.
    .mobile & .header-item:not(.header-search, .header-profile, .header-jumpgate)::before {
      width: var(--nav-control-height);
    }
  }
}

@media screen and (max-width: 992px) {
  .navbar {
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
