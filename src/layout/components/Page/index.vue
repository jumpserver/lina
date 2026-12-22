<template>
  <div :class="{ 'no-title': noTitle, 'page--content-centered': pageContentCentered }" class="page">
    <PageHeading v-if="showHeading" :help-msg="helpMessage" class="disabled-when-print page-head">
      <span v-if="isDashboard" class="dashboard-icon" aria-hidden="true">
        <svg-icon :icon-class="$route.meta.icon" />
      </span>
      <el-button
        v-else-if="canGoBack"
        :aria-label="$t('BackToClientAccessList')"
        class="go-back"
        @click="handleGoBack"
        @mouseleave="endLongPress"
        @mouseup="endLongPress"
        @mousedown="startLongPress"
      >
        <template #icon><svg-icon icon-class="nav-back" /></template>
      </el-button>
      <slot name="title">
        <span class="page-title-wrap">
          {{ iTitle }}
          <!-- The open alert already shows the intro; keep the icon for after it is dismissed. -->
          <el-tooltip
            v-if="helpTip && !helpAlertVisible"
            :show-after="500"
            effect="dark"
            placement="top"
            popper-class="help-tips"
          >
            <template #content>
              <div v-sanitize="helpTip" class="page-help-content" />
            </template>
            <span>
              <el-button class="help-msg-btn">
                <el-icon><InfoFilled /></el-icon>
              </el-button>
            </span>
          </el-tooltip>
        </span>
      </slot>
      <template #rightSide>
        <slot name="headingRightSide" />
      </template>
    </PageHeading>
    <PageContent :class="{ disabled: disabled }" class="page-content">
      <!-- Unavailable pages must not mount tables or leave controls behind the notice. -->
      <EnterpriseUpgradeMask v-if="disabled" />
      <template v-else>
        <el-alert
          v-if="iHelpMessage && helpAlertVisible"
          class="page-alert"
          :closable="true"
          :type="helpAlertType"
          @close="helpAlertVisible = false"
        >
          <span v-sanitize="iHelpMessage" class="announcement-main" />
        </el-alert>
        <slot />
      </template>
    </PageContent>
    <UserConfirmDialog />
  </div>
</template>

<script>
import PageHeading from './PageHeading'
import PageContent from './PageContent'
import EnterpriseUpgradeMask from './EnterpriseUpgradeMask.vue'
import UserConfirmDialog from '@/components/Apps/UserConfirmDialog/index.vue'
import { toSentenceCase } from '@/utils/common/index'
import { isSubPageRoute } from '@/utils/vue'
import i18n from '@/i18n/i18n'
import pageContentLayout from '../pageContentLayout'
import { PAGE_HEADING_HIDDEN } from './headingVisibility'
import { unref } from 'vue'

export default {
  name: 'Page',
  mixins: [pageContentLayout],
  components: {
    UserConfirmDialog,
    PageHeading,
    PageContent,
    EnterpriseUpgradeMask
  },
  inject: {
    headingHiddenBy: {
      from: PAGE_HEADING_HIDDEN,
      default: null
    }
  },
  provide() {
    // Only the outermost page of a route can hide its heading.
    return { [PAGE_HEADING_HIDDEN]: null }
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
    hideHeading: {
      type: Boolean,
      default: false
    },
    goBack: {
      type: Function,
      default: null
    }
  },
  data() {
    return {
      showHistory: false,
      helpAlertVisible: true
    }
  },
  computed: {
    noTitle() {
      return this.title === 'null' || this.title === null
    },
    showHeading() {
      return !this.hideHeading && !this.headingHiddenByShell && (this.iTitle || this.iHelpMessage)
    },
    headingHiddenByShell() {
      if (!this.headingHiddenBy || unref(this.drawerContentRuntime)?.isDrawer) return false
      return Boolean(this.headingHiddenBy(this.$route))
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
    isDashboard() {
      return this.$route.name === 'MyHome' || /\/dashboard\/?$/.test(this.$route.path)
    },
    canGoBack() {
      if (this.goBack) return true
      // Sidebar menu pages are navigation roots; only their sub-pages
      // (detail, create, update…) offer a way back.
      if (isSubPageRoute(this.$route.name, this.$route.meta?.view) === false) {
        return false
      }
      // History length also counts forward entries after returning to the first tab.
      return (
        window.navigation?.canGoBack ??
        (Boolean(window.history.state?.back) || window.history.length > 2)
      )
    },
    iHelpMessage() {
      return this.helpMessage || this.helpTip
    }
  },
  watch: {
    iHelpMessage() {
      this.helpAlertVisible = true
    }
  },
  methods: {
    handleGoBack() {
      if (this.goBack) return this.goBack()
      if (window.history.length > 1) window.history.back()
    },
    startLongPress() {
      this.longPressTimer = setTimeout(() => {
        this.showHistory = !this.showHistory
        localStorage.setItem('showHistory', this.showHistory ? '1' : '0')
        // 在这里执行长按事件的操作
      }, 1000) // 设置长按持续时间，单位为毫秒
    },
    endLongPress() {
      clearTimeout(this.longPressTimer)
    }
  }
}
</script>

<style lang="scss" scoped>
.page {
  --page-heading-icon-inset: 6px;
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
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dashboard-icon,
.el-button.go-back {
  width: 30px;
  height: 30px;
  margin-inline-end: 10px;
  padding: var(--page-heading-icon-inset);
  min-height: 30px;
  min-width: 30px;
}

.dashboard-icon {
  display: inline-flex;
  box-sizing: border-box;
  font-size: 18px;
  color: var(--el-text-color-secondary);
}

.el-button.go-back {
  border: none;
  border-radius: var(--list-corner-radius, 4px);
}

.go-back :deep(.el-icon) {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 600;
}

.go-back :deep(.el-icon svg) {
  width: 18px;
  height: 18px;
  display: block;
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
