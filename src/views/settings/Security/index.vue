<template>
  <TabPage
    v-model:active-menu="activeMenu"
    :submenu="submenu"
    :help-tip="helpMessage"
    keep-active-tab-visible
  >
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import TabPage from '@/layout/components/TabPage/index.vue'
import Auth from './Auth.vue'
import Password from './Password.vue'
import AuthLimit from './AuthLimit.vue'
import Session from './Session.vue'
import LoginSession from './LoginSession.vue'

// Preserve bookmarks to the two former tabs, including query-only navigation
// while this page is already mounted. Redirect before rendering either tab.
function redirectLegacyLoginSession(to) {
  const tab = typeof to.query.tab === 'string' ? to.query.tab.toLowerCase() : ''
  if (tab === 'web' || tab === 'client') {
    return {
      path: to.path,
      query: { ...to.query, tab: 'LoginSession' },
      hash: to.hash,
      replace: true
    }
  }
}

export default {
  name: 'Index',
  components: { TabPage, Auth, Password, AuthLimit, Session, LoginSession },
  beforeRouteEnter: redirectLegacyLoginSession,
  beforeRouteUpdate: redirectLegacyLoginSession,
  data() {
    return {
      activeMenu: 'Auth',
      submenu: [
        {
          title: this.$t('AuthSecurity'),
          name: 'Auth',
          contentCentered: true
        },
        {
          title: this.$t('AuthLimit'),
          name: 'AuthLimit',
          contentCentered: true
        },
        {
          title: this.$t('PasswordSecurity'),
          name: 'Password',
          contentCentered: true
        },
        {
          title: this.$t('SecurityLoginSessionLayout.Title'),
          name: 'LoginSession',
          contentCentered: true
        },
        {
          title: this.$t('SessionSecurity'),
          name: 'Session',
          contentCentered: true
        }
      ]
    }
  },
  computed: {
    helpMessage() {
      return this.activeMenu === 'LoginSession'
        ? this.$t('SecurityLoginSessionLayout.PolicyHelp')
        : ''
    }
  }
}
</script>
