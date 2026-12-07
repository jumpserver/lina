<template>
  <TabPage
    v-if="!loading"
    v-model:active-menu="activeMenu"
    :submenu="submenu"
    keep-active-tab-visible
  >
    <div v-if="loadFailed" class="auth-settings-error" role="alert">
      {{ $t('LoadFailed') }}
      <el-button @click="loadSettings">{{ $t('Retry') }}</el-button>
    </div>
    <keep-alive v-else>
      <Integration
        v-if="activeMenu === 'Integration'"
        :items="authMethods"
        @open="activeMenu = $event"
      />
      <component :is="activeMenu" v-else :key="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import TabPage from '@/layout/components/TabPage'
import LdapHA from './Ldap/LdapHA.vue'
import LDAP from './Ldap/Ldap.vue'
import Base from './Base'
import Basic from './Basic.vue'
import CAS from './CAS'
import OIDC from './OIDC'
import Radius from './Radius'
import DingTalk from './DingTalk'
import FeiShu from './FeiShu'
import Lark from './Lark'
import WeCom from './WeCom'
import SSO from './SSO'
import SAML2 from './SAML2'
import OAuth2 from './OAuth2'
import Passkey from './Passkey.vue'
import Slack from './Slack.vue'
import { getAuthItems } from './const'
import { mapState } from 'vuex'
import Integration from './Integration.vue'
import UKey from './UKey.vue'

export default {
  components: {
    TabPage,
    LDAP,
    LdapHA,
    Base,
    Basic,
    CAS,
    OIDC,
    WeCom,
    DingTalk,
    FeiShu,
    Lark,
    Radius,
    SSO,
    SAML2,
    OAuth2,
    Passkey,
    Slack,
    UKey,
    Integration
  },
  data() {
    return {
      loading: true,
      loadFailed: false,
      activeMenu: 'Basic'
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
    submenu() {
      return [
        { title: this.$t('BasicSettings'), name: 'Basic' },
        {
          title: this.$t('AuthIntegrations.Tab'),
          name: 'Integration'
        },
        ...this.authMethods.filter((item) => item.enabled)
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
      try {
        await this.$store.dispatch('settings/getAuthMethods')
        this.loadFailed = false
      } catch {
        this.loadFailed = true
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.auth-settings-error {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--el-color-danger);
}
</style>
