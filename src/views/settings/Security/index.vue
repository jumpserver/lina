<template>
  <TabPage
    v-model:active-menu="activeMenu"
    :submenu="submenu"
    :help-tip="helpMessage"
    :content-centered="false"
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
import { SETTINGS_FORM_LAYOUT_DEFAULT } from '@/components/Settings/context'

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
  provide() {
    return { [SETTINGS_FORM_LAYOUT_DEFAULT]: 'custom' }
  },
  components: { TabPage, Auth, Password, AuthLimit, Session, LoginSession },
  beforeRouteEnter: redirectLegacyLoginSession,
  beforeRouteUpdate: redirectLegacyLoginSession,
  data() {
    return {
      activeMenu: 'LoginSession',
      submenu: [
        {
          title: this.$t('SecurityLoginSessionLayout.Title'),
          name: 'LoginSession'
        },
        {
          title: this.$t('AuthSecurity'),
          name: 'Auth'
        },
        {
          title: this.$t('AuthLimit'),
          name: 'AuthLimit'
        },
        {
          title: this.$t('PasswordSecurity'),
          name: 'Password'
        },
        {
          title: this.$t('SessionSecurity'),
          name: 'Session'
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
