<template>
  <div :class="{ 'no-title': noTitle, 'page--content-centered': pageContentCentered }" class="page">
    <PageHeading v-if="showHeading" class="disabled-when-print page-head">
      <component
        :is="TabBar"
        v-if="headingTabs"
        :aria-label="menuHeading.title"
        :items="headingTabs"
        :active="menuHeading.active"
        :select-tab="switchTab"
        :help-action="helpAction"
        :help-button-attrs="helpButtonAttrs"
        :toggle-help="toggleHelp"
        inline
        page-arrows
      />
      <slot v-else name="title">
        <span v-if="iTitle && menuIcon" class="page-title-icon" aria-hidden="true">
          <svg-icon :icon-class="menuIcon" />
        </span>
        <h2 v-if="iTitle" class="page-title-path">
          <template v-if="titleParents.length">
            <span
              v-button-tooltip.overflow="{ content: titleParents.join(' / ') }"
              class="page-title-parent"
            >
              <template v-for="(parent, index) in titleParents" :key="index">
                <span v-if="index" class="page-title-separator">/</span>{{ parent }}
              </template>
            </span>
            <span class="page-title-separator">/</span>
          </template>
          <el-dropdown
            v-if="menuHeading?.alternatives?.length"
            :key="menuHeading.index"
            class="page-title-switch"
            :trigger="titleTrigger"
            :show-timeout="0"
            :hide-timeout="150"
            size="default"
            :persistent="false"
            v-bind="titleMenuProps"
            popper-class="page-title-popper header-menu-popper"
            @command="switchPage"
          >
            <button
              type="button"
              class="page-title-trigger"
              @pointerenter="titleTrigger = $event.pointerType === 'mouse' ? 'hover' : 'click'"
            >
              <span v-button-tooltip.overflow="{ content: iTitle }" class="page-title-wrap">{{
                iTitle
              }}</span>
            </button>
            <template #dropdown>
              <el-dropdown-menu class="page-title-options">
                <el-dropdown-item
                  v-for="item in menuHeading.alternatives"
                  :key="item.index"
                  :command="item"
                  class="page-title-option"
                >
                  <img v-if="item.logo" :src="item.logo" class="option-icon" alt="" />
                  <svg-icon
                    v-else-if="item.icon"
                    :icon-class="item.icon"
                    class="option-icon"
                    aria-hidden="true"
                  />
                  <span>{{ item.title }}</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <span v-else v-button-tooltip.overflow="{ content: iTitle }" class="page-title-wrap">{{
            iTitle
          }}</span>
        </h2>
      </slot>
      <button v-if="headingHelp" v-button-tooltip="helpAction" v-bind="headingHelp">
        <svg-icon icon-class="page-info" />
      </button>
      <template #rightSide>
        <slot name="headingRightSide" />
      </template>
    </PageHeading>
    <!-- Drawer forms use the drawer title instead of a second page heading. -->
    <Teleport
      v-else-if="headingHelp && drawerHeader?.helpTargetId"
      defer
      :to="`#${drawerHeader.helpTargetId}`"
    >
      <button v-button-tooltip="helpAction" v-bind="headingHelp">
        <svg-icon icon-class="page-info" />
      </button>
    </Teleport>
    <PageContent :class="{ disabled: disabled }" class="page-content">
      <!-- Unavailable pages must not mount tables or leave controls behind the notice. -->
      <EnterpriseUpgradeMask v-if="disabled" />
      <template v-else>
        <Transition v-if="iHelpMessage && !customHelp" name="page-help">
          <div v-if="helpAlert" class="page-help-banner">
            <el-alert v-bind="helpAlert" class="page-alert">
              <span v-sanitize="iHelpMessage" class="announcement-main" />
            </el-alert>
          </div>
        </Transition>
        <slot
          :help-alert="helpAlert"
          :help-action="helpAction"
          :help-button-attrs="helpButtonAttrs"
          :toggle-help="toggleHelp"
        />
      </template>
    </PageContent>
    <UserConfirmDialog />
  </div>
</template>

<script>
import TabBar from '../TabPage/TabBar.vue'
import { inject, unref } from 'vue'
import PageHeading from './PageHeading'
import PageContent from './PageContent'
import EnterpriseUpgradeMask from './EnterpriseUpgradeMask.vue'
import UserConfirmDialog from '@/components/Apps/UserConfirmDialog/index.vue'
import { bulkActionMenuProps } from '@/components/Table/actionMenu'
import { DRAWER_HEADER_CONTEXT } from '@/components/Drawer/context'
import { toSentenceCase } from '@/utils/common/index'
import { isHelpVisible, saveHelpVisibility } from './helpVisibility'
import { pageMenuIcon } from './menuIcon'
import i18n from '@/i18n/i18n'
import pageContentLayout from '../pageContentLayout'

export default {
  name: 'Page',
  mixins: [pageContentLayout],
  components: {
    UserConfirmDialog,
    PageHeading,
    PageContent,
    EnterpriseUpgradeMask
  },
  props: {
    disabled: {
      type: Boolean,
      default: false
    },
    title: {
      type: String,
      default: ''
    },
    // Object names (asset names, hostnames, usernames) are identifiers and
    // must render verbatim instead of being sentence-cased like menu titles.
    keepTitleCase: {
      type: Boolean,
      default: false
    },
    helpMessage: {
      type: String,
      default: ''
    },
    helpTip: {
      type: String,
      default: ''
    },
    helpAlertType: {
      type: String,
      default: 'info'
    },
    // TabPage renders the same alert inside its own scrolling content.
    customHelp: Boolean,
    // A local tab bar can render its own help button while sharing the same storage key.
    hideHeadingHelp: Boolean,
    helpTab: {
      type: String,
      default: ''
    },
    hideHeading: {
      type: Boolean,
      default: false
    },
    goBack: {
      type: Function,
      default: null
    }
  },
  setup() {
    return {
      TabBar,
      titleMenuProps: bulkActionMenuProps,
      drawerHeader: inject(DRAWER_HEADER_CONTEXT, null),
      sidebarTabs: inject('sidebarTabs', null)
    }
  },
  data() {
    const drawer = unref(this.drawerContentRuntime)
    const owner =
      drawer?.detailRouteName ||
      drawer?.routeName ||
      this.$route.name ||
      this.$route.meta?.fullPath ||
      this.$route.path
    return {
      ownerPath: this.$route.path,
      titleTrigger: 'hover',
      helpScope: `pageHelp:${owner}`
    }
  },
  computed: {
    noTitle() {
      return this.title === 'null' || this.title === null
    },
    showHeading() {
      return !this.hideHeading && (this.iTitle || this.iHelpMessage)
    },
    iTitle() {
      if (this.noTitle) {
        return
      }
      let title = this.title || this.$route.meta.title
      if (!title) {
        title = i18n.global.t('NoTitle')
      }
      if (!(this.keepTitleCase && this.title)) {
        title = toSentenceCase(title)
      }
      return title
    },
    menuHeading() {
      if (
        unref(this.drawerContentRuntime)?.isDrawer ||
        this.keepTitleCase ||
        this.$route.path !== this.ownerPath
      ) {
        return null
      }
      return this.sidebarTabs?.getMenu().heading
    },
    headingTabs() {
      if (this.disabled || this.$slots.title) return null
      return this.menuHeading?.tabs?.map((item) => ({ ...item, name: item.tab, label: item.title }))
    },
    titleParents() {
      const parents = this.menuHeading?.parents || []
      // A default tab can have the same name as its parent menu.
      return parents.filter((title, index) => title !== (parents[index + 1] || this.iTitle))
    },
    menuIcon() {
      return this.menuHeading?.icon || pageMenuIcon(this.$router, this.$route)
    },
    isDashboard() {
      return this.$route.name === 'MyHome' || /\/dashboard\/?$/.test(this.$route.path)
    },
    canGoBack() {
      if (this.goBack) return true
      // Recheck the router's history entry on navigation, including cached
      // pages and tab changes. A direct entry has no in-app back target.
      const { history } = window
      if (this.$route.fullPath && history.state?.back !== undefined) {
        return Boolean(history.state.back)
      }
      return window.navigation?.canGoBack ?? history.length > 2
    },
    iHelpMessage() {
      return this.helpMessage || this.helpTip
    },
    helpAction() {
      if (!this.iHelpMessage) return ''
      return this.helpAlert ? this.$t('PageHelpHide') : this.$t('PageHelpShow')
    },
    helpButtonAttrs() {
      if (!this.iHelpMessage) return null
      return {
        type: 'button',
        tabindex: 0,
        class: 'page-help-toggle',
        style: { '--page-help-color': `var(--el-color-${this.helpAlertType})` },
        'aria-expanded': !!this.helpAlert,
        'aria-controls': this.helpAlert?.id
      }
    },
    headingHelp() {
      if (
        (this.headingTabs && this.helpTab) ||
        !this.helpButtonAttrs ||
        this.hideHeadingHelp ||
        this.disabled ||
        this.noTitle
      ) {
        return null
      }
      return {
        ...this.helpButtonAttrs,
        'aria-label': this.$t('Tip'),
        onClick: this.toggleHelp
      }
    },
    helpStorageKey() {
      return this.helpTab ? `${this.helpScope}:${this.helpTab}` : this.helpScope
    },
    helpAlert() {
      if (!this.iHelpMessage || !isHelpVisible(this.helpStorageKey)) return null
      return {
        id: `page-help-${this.$.uid}`,
        type: this.helpAlertType,
        onClose: () => saveHelpVisibility(this.helpStorageKey, false)
      }
    }
  },
  methods: {
    switchTab(name) {
      if (name === this.menuHeading.active) return
      const page = this.menuHeading.tabs.find((item) => item.tab === name && !item.disabled)
      if (page) return this.switchPage(page)
    },
    switchPage(item) {
      return this.$router.push(this.sidebarTabs.location(item))
    },
    async toggleHelp() {
      const visible = !this.helpAlert
      saveHelpVisibility(this.helpStorageKey, visible)
      if (!visible) return
      await this.$nextTick()
      if (this.helpAlert) {
        document.getElementById(this.helpAlert.id)?.scrollIntoView({ block: 'nearest' })
      }
    },
    handleGoBack() {
      if (this.goBack) return this.goBack()
      if (window.history.length > 1) window.history.back()
    }
  }
}
</script>

<style lang="scss" scoped>
.page {
  --page-content-max-width: 1360px;

  height: 100%;
  min-height: 0;
  min-width: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--page-background-color, #fff);

  .page-head {
    flex: none;
    min-width: 0;
  }

  .el-alert {
    margin: 0 !important;
  }

  .page-content {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }
}

// Page width is independent of card migration. Headings, nested pages and drawers keep their
// existing geometry; TabPage applies the same limit to its own scroll area.
.page.page--content-centered:not(.tab-page, .drawer, .page .page) > .page-content {
  padding-inline: max(
    var(--page-inline-padding, 20px),
    calc((100% - var(--page-content-max-width)) / 2)
  );
}

.page.drawer {
  height: auto;
  min-height: 100%;
  overflow: visible;

  .page-content {
    overflow: visible;
  }
}

.page-title-icon,
.page-title-path {
  font-weight: var(--page-heading-font-weight);
  color: var(--page-nav-text-color);
}

.page-title-icon {
  display: inline-flex;
  flex: none;
  margin-inline-start: var(--page-title-inset, 0px);
  margin-inline-end: var(--page-heading-icon-gap);
  font-size: var(--page-title-icon-size);
  filter: drop-shadow(0 0 0 currentColor);
}

.page-title-path {
  display: flex;
  align-items: center;
  min-width: 0;
  margin: 0;
  font-size: var(--page-nav-font-size);
  line-height: 1;
}

.page-title-parent,
.page-title-wrap {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.page-title-separator {
  flex: none;
  margin-inline: 8px;
  font-weight: var(--page-nav-font-weight);
  color: var(--el-text-color-placeholder);
}

// Keep the current page legible while longer menu paths truncate first.
.page-title-separator + :is(.page-title-wrap, .page-title-switch) {
  flex: none;
  max-width: calc(100% - 3em);
}

.page-title-switch {
  min-width: 0;
  color: inherit;
  font: inherit;
  vertical-align: middle;
}

.page-title-trigger {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  height: 30px;
  padding: 0 5px;
  margin-inline-start: -5px;
  gap: 8px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
  outline: none;
  -webkit-tap-highlight-color: transparent;

  &::after {
    content: '';
    flex: none;
    border-inline: 3px solid transparent;
    border-top: 4px solid var(--el-text-color-secondary);
  }

  &:hover::after {
    border-top-color: var(--page-heading-title-color);
  }

  &:hover,
  &:focus-visible,
  &[aria-expanded='true'] {
    background-color: var(--page-heading-hover-bg);
  }
}

.page-title-options {
  width: max-content;
  min-width: min(160px, 90vw);
  padding: 8px;
  max-width: calc(100vw - 20px);
  max-height: min(60dvh, 420px);
  overflow-y: auto;
}

.page-title-options :deep(.page-title-option) {
  --el-dropdown-menuItem-hover-color: var(--el-text-color-primary);
  gap: 8px;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--list-corner-radius, 4px);
  font-size: 13px;
  line-height: 18px;

  .option-icon {
    flex: none;
    width: 16px;
    height: 16px;
    object-fit: contain;
  }

  .svg-icon {
    color: var(--el-text-color-regular);
  }
}

@media (hover: hover) and (pointer: fine) {
  .page:not(.has-tab-navigation)
    > .page-head
    :deep(.page-heading:not(:hover) .page-heading-left > .page-help-toggle:not(:focus-visible)) {
    opacity: 0;
    pointer-events: none;
  }
}

@media print {
  .disabled-when-print {
    display: none;
  }

  .enabled-when-print {
    display: inherit !important;
  }

  .print-margin {
    margin-top: 10px;
  }

  .announcement-main {
    word-wrap: break-word;
    white-space: pre-wrap;
  }
}

.page-content.disabled > .content-disabled-mask {
  position: static;
  flex: 1;
  background: transparent;
  backdrop-filter: none;
  z-index: auto;
}
</style>
