<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="activeMenu"
    v-model:object="user"
    :heading="heading"
    :submenu="submenu"
    show-single-tab
  >
    <keep-alive v-if="activeMenu">
      <component :is="activeMenu" :object="user" />
    </keep-alive>
    <el-empty v-else :description="$t('NoAvailableActions')" />
  </GenericDetailPage>
</template>

<script>
import { buildUserHeading } from '@/views/users/User/UserDetail/heading'
import { computed } from 'vue'
import { PASSWORD_EXPIRY_IN_CARD } from '@/composables/usePasswordExpiry'
import { GenericDetailPage } from '@/layout/components'
import Password from './Password/Password.vue'
import SSHKeyList from './SSHKey/SSHKeyList.vue'

function redirectLegacySSHKeyTab(to) {
  if (to.query.tab === 'SSHKey') {
    return {
      path: to.path,
      query: { ...to.query, tab: 'SSHKeyList' },
      hash: to.hash,
      replace: true
    }
  }
}

export default {
  provide() {
    return { [PASSWORD_EXPIRY_IN_CARD]: computed(() => this.activeMenu === 'Password') }
  },
  components: {
    GenericDetailPage,
    Password,
    SSHKeyList
  },
  beforeRouteEnter: redirectLegacySSHKeyTab,
  beforeRouteUpdate: redirectLegacySSHKeyTab,
  data() {
    return {
      user: this.$store.state.users.profile,
      activeMenu: '',
      config: {
        title: this.$t('PasswordAndSSHKey'),
        hasRightSide: false,
        hasActivity: false,
        actions: {
          detailApiUrl: '/api/v1/users/profile/'
        }
      }
    }
  },
  computed: {
    heading() {
      return buildUserHeading(this, this.user)
    },
    submenu() {
      return [
        {
          title: this.$t('LoginPasswordSetting'),
          name: 'Password',
          hidden: this.user.source?.value !== 'local'
        },
        {
          title: this.$t('LoginSSHKeySetting'),
          name: 'SSHKeyList',
          disabled: !this.user.can_public_key_auth || !this.$hasPerm('authentication.view_sshkey')
        }
      ]
    }
  },
  watch: {
    submenu(tabs) {
      const available = tabs.filter((tab) => !tab.hidden && !tab.disabled)
      if (!available.some((tab) => tab.name === this.activeMenu)) {
        this.activeMenu = available[0]?.name ?? ''
      }
    }
  }
}
</script>
