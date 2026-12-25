<template>
  <SettingsLoadState v-if="!tabsReady || loadFailed" :failed="loadFailed" @retry="loadSettings" />
  <TabPage v-else v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive exclude="Ldap,AuthServiceForm">
      <Integration
        v-if="activeMenu === 'Integration'"
        :items="authMethods"
        @open="activeMenu = $event"
      />
      <LDAP
        v-else-if="activeMenu === 'LDAP' || activeMenu === 'LdapHA'"
        :key="activeMenu"
        :category="activeMenu === 'LdapHA' ? 'ldap_ha' : 'ldap'"
        @disabled="activeMenu = 'Integration'"
      />
      <AuthServiceForm
        v-else-if="activeService"
        :key="activeMenu"
        :service="activeService"
        @disabled="activeMenu = 'Integration'"
      />
      <component :is="activeMenu" v-else :key="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import TabPage from '@/layout/components/TabPage'
import { useTabPageLoading } from '@/layout/components/TabPage/useTabPageLoading'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'
import LDAP from './Ldap/Ldap.vue'
import AuthServiceForm from './services/AuthServiceForm.vue'
import Basic from './Basic.vue'
import SSO from './SSO'
import { getAuthItems } from './const'
import { mapState } from 'vuex'
import Integration from './Integration.vue'

// A bare menu link must also reset the active tab on a cached settings page.
function defaultAuthTab(to) {
  if (!to.query.tab) {
    return { path: to.path, query: { ...to.query, tab: 'Integration' }, hash: to.hash }
  }
}

export default {
  beforeRouteEnter: defaultAuthTab,
  beforeRouteUpdate: defaultAuthTab,
  components: {
    TabPage,
    SettingsLoadState,
    LDAP,
    Basic,
    AuthServiceForm,
    SSO,
    Integration
  },
  setup: useTabPageLoading,
  data() {
    return {
      loadFailed: false,
      activeMenu: 'Integration'
    }
  },
  computed: {
    ...mapState({
      authMethodsSetting: (state) => state.settings.authMethods
    }),
    authMethods() {
      return getAuthItems().map((item) => ({
        ...item,
        enabled: !!this.authMethodsSetting[item.authKey]
      }))
    },
    activeService() {
      return this.authMethods.find((service) => service.name === this.activeMenu)
    },
    submenu() {
      return [
        { title: this.$t('BasicSettings'), name: 'Basic' },
        {
          title: this.$t('AuthIntegrations.Tab'),
          name: 'Integration'
        },
        // Keep an inactive method visible only while its configuration is open.
        ...this.authMethods.filter((item) => item.enabled || item.name === this.activeMenu)
      ]
    }
  },
  created() {
    this.loadSettings()
  },
  methods: {
    async loadSettings() {
      // The available tabs must be known before TabPage resolves a deep link.
      this.loading = true
      this.loadFailed = false
      try {
        await this.$store.dispatch('settings/getAuthMethods')
      } catch {
        this.loadFailed = true
      } finally {
        this.loading = false
      }
    }
  }
}
</script>
