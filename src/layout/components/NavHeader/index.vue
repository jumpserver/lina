<template>
  <div class="navbar" :style="headerSizes">
    <hamburger
      v-if="isMobile"
      :is-active="sidebar.opened"
      class="hamburger-container"
      @toggle-click="toggleSideBar"
    />
    <ul class="navbar-left">
      <li
        v-if="!isMobile && (showLogo || organizationEnabled)"
        class="left-item nav-logo"
        :class="{ collapsed: !sidebar.opened }"
      >
        <Logo v-if="showLogo" :collapse="!sidebar.opened" />
      </li>
      <li ref="controls" class="left-item organization-item">
        <!-- The 28px select sits 6px inside the header. Keep the same 4px gap as the icon menus. -->
        <Organization
          v-if="showOrganization"
          class="organization"
          :compact="compactOrganization"
          :menu-offset="10"
        />
      </li>
    </ul>
    <ul ref="tools" class="navbar-right" :class="{ 'is-pointer': pointerInteraction }">
      <li v-if="canSearch" ref="search" class="header-item header-search">
        <Search
          :class="{ 'is-compact': compactSearch, 'has-tablet-shortcut': showIPadShortcut }"
          :can-search-settings="canSearchSettings"
          :organization-enabled="organizationEnabled"
          :switchable-views="switchableViews"
          :switchable-orgs="switchableOrgs"
          :resource-types="resourceTypes"
        />
      </li>
      <li :ref="(el) => (notificationTargets.announcement = el)" class="header-item header-icon" />
      <li :ref="(el) => (notificationTargets.messages = el)" class="header-item header-icon" />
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
import { isIPad } from '@/components/Settings/searchShortcut'
import Hamburger from '@/components/Widgets/Hamburger'
import AccountDropdown from './AccountDropdown'
import Help from './Help'
import WebTerminal from './WebTerminal'
import Tickets from './Tickets'
import Organization from './Organization'
import SystemSetting from './SystemSetting'
import Logo from '../NavLeft/Logo'
import Search from './Search'
import { headerSizes } from './headerSizes'
import { searchResourceTypes } from './resourceSearch'
import { availableViews } from './viewNavigation'

export default {
  components: {
    Hamburger,
    Organization,
    AccountDropdown,
    Help,
    Tickets,
    WebTerminal,
    SystemSetting,
    Logo,
    Search
  },
  mixins: [inputModality],
  inject: ['notificationTargets'],
  props: {
    organizationEnabled: Boolean,
    showOrganization: Boolean
  },
  emits: ['organization-placement'],
  data() {
    return { compactSearch: true, compactOrganization: false, showIPadShortcut: false, headerSizes }
  },
  computed: {
    ...mapGetters(['sidebar', 'publicSettings', 'isMobile']),
    switchableViews() {
      const { viewRoutes, currentViewRoute } = this.$store.getters
      return availableViews(viewRoutes).filter((view) => view.name !== currentViewRoute?.name)
    },
    switchableOrgs() {
      // organizationEnabled already includes the license and the current page's visibility.
      if (!this.organizationEnabled || this.$route.meta.disableOrgsChange) return []
      const { usingOrgs, currentOrg } = this.$store.getters
      return usingOrgs.filter((org) => org.id && !org.disabled && org.id !== currentOrg?.id)
    },
    canSearch() {
      return (
        this.resourceTypes.length > 0 ||
        this.canSearchSettings ||
        this.switchableViews.length > 0 ||
        this.switchableOrgs.length > 0 ||
        this.publicSettings.LANGUAGES?.length > 1
      )
    },
    canSearchSettings() {
      return this.$hasPerm('settings.view_setting')
    },
    resourceTypes() {
      return searchResourceTypes(this.$store.getters.currentUser, this.$router, this.$t)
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
    'sidebar.opened': 'scheduleHeaderLayout',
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
      const expandedWidth = px('--expanded-control-width')
      const expandedOrgWidth = this.organizationEnabled ? expandedWidth : 0
      const compactWidth = px('--compact-control-width')
      this.compactSearch = width < expandedOrgWidth + expandedWidth + px('--search-margin')

      // A long account name can ellipsize to make room for the organization and search.
      const name = profile.querySelector('.account-name')
      const available = width + (name?.getBoundingClientRect().width || 0)
      const shortcutWidth = px('--compact-search-shortcut-width')
      this.showIPadShortcut =
        isIPad && available >= shortcutWidth + (this.organizationEnabled ? compactWidth : 0)
      const compactSearchWidth = this.showIPadShortcut ? shortcutWidth : compactWidth
      const searchWidth = this.canSearch ? compactSearchWidth : 0
      this.compactOrganization =
        this.organizationEnabled && available < expandedOrgWidth + searchWidth
      const organizationWidth = this.compactOrganization ? compactWidth : expandedOrgWidth
      const fits = available >= organizationWidth + searchWidth
      profile.style.setProperty(
        '--account-name-limit',
        Math.max(0, available - searchWidth - (fits ? organizationWidth : 0)) + 'px'
      )
      this.$emit(
        'organization-placement',
        !fits ? 'sidebar' : this.compactOrganization ? 'compact' : 'header'
      )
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
    display: flex;
    align-items: stretch;
    flex: 1 0 auto;
    gap: var(--page-inline-padding, 20px);
    margin-right: var(--controls-gap);
    height: $headerHeight;

    .left-item {
      display: flex;
      align-items: center;
      flex: 0 0 auto;

      &.nav-logo {
        width: $sideBarWidth;

        &.collapsed {
          width: $sideBarCollapsedWidth;
        }

        &:not(:empty):hover {
          background: var(--nav-hover-bg);
        }
      }

      &.organization-item {
        flex: 1 1 0;
        container-type: inline-size;
        min-width: 0;
      }

      // On phones the compact trigger follows the hamburger, not a logo rail.
      &:first-child .organization.is-compact {
        justify-content: center;
      }

      .organization {
        display: flex;
        align-items: center;
        width: var(--expanded-control-width);
        height: 100%;

        &:not(.is-compact) {
          :deep(.el-select__wrapper) {
            padding-inline-start: var(--page-heading-icon-inset);
            gap: var(--page-heading-icon-gap);
          }

          :deep(.el-select__prefix) {
            width: var(--page-title-icon-size);
            justify-content: center;
          }
        }

        &.is-compact {
          width: var(--compact-control-width);
          justify-content: flex-start;

          :deep(.el-select__wrapper) {
            justify-content: center;
            width: var(--nav-control-height);
            padding: 0;
            gap: 0;

            &::after {
              content: '';
              position: absolute;
              inset: -6px -4px;
            }
          }

          :deep(.el-select__selection) {
            flex: none;
            width: 0;
            overflow: hidden;
          }

          :deep(.el-select__suffix) {
            display: none;
          }
        }

        @media (hover: hover) {
          :deep(
            .el-select__wrapper.is-hovering:not(.is-disabled) .el-select__caret:not(.is-reverse)
          ) {
            opacity: 1;
          }
        }

        :deep(.el-select__wrapper:has(.el-select__caret.is-reverse)) {
          .el-select__prefix,
          .el-select__placeholder,
          .el-select__caret {
            opacity: 0.72;
          }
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
    &:not(.is-pointer)
      .header-item:has(.header-menu-trigger:focus-visible:not(.focus-restored))::before {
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
      --nav-action-padding: clamp(6px, 10vw - 24px, 10px);

      margin-right: 4px;

      &:has(.announcement-toggle) {
        --nav-action-padding: clamp(6px, 8vw - 20px, 10px);
      }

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
