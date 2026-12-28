<template>
  <div :class="{ 'no-title': noTitle, 'page--content-centered': pageContentCentered }" class="page">
    <PageHeading v-if="showHeading" class="disabled-when-print page-head">
      <!-- Inline tabs and object headings supply their own icons through this slot. -->
      <slot name="title">
        <span v-if="iTitle && menuIcon" class="page-title-icon" aria-hidden="true">
          <svg-icon :icon-class="menuIcon" />
        </span>
        <span class="page-title-wrap">{{ iTitle }}</span>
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
import { inject, unref } from 'vue'
import PageHeading from './PageHeading'
import PageContent from './PageContent'
import EnterpriseUpgradeMask from './EnterpriseUpgradeMask.vue'
import UserConfirmDialog from '@/components/Apps/UserConfirmDialog/index.vue'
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
    return { drawerHeader: inject(DRAWER_HEADER_CONTEXT, null) }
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
    menuIcon() {
      return pageMenuIcon(this.$router, this.$route)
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
      if (!this.helpButtonAttrs || this.helpTab || this.disabled || this.noTitle) return null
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

.page-title-wrap {
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (hover: hover) and (pointer: fine) {
  .page:not(.has-tab-navigation)
    > .page-head
    :deep(.page-heading:not(:hover) .page-heading-left > .page-help-toggle:not(:focus-visible)) {
    opacity: 0;
    pointer-events: none;
  }
}

.page-title-icon {
  display: inline-flex;
  flex: none;
  margin-inline: var(--page-heading-icon-inset) var(--page-heading-icon-gap);
  font-size: var(--page-heading-icon-size);
  color: var(--page-heading-icon-color);
  opacity: 0.75;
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
