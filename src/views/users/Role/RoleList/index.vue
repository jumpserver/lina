<template>
  <TabPage
    :content-centered="false"
    v-model:active-menu="config.activeMenu"
    :submenu="config.submenu"
  >
    <template #title>
      <div>
        {{ Title }}
      </div>
    </template>
  </TabPage>
</template>

<script>
import TabPage from '@/layout/components/TabPage'

function roleTabs({ $t, $hasPerm, $store }) {
  return [
    {
      title: $t('SystemRole'),
      name: 'SysRoleList',
      helpTip: $t('SystemRoleHelpMsg'),
      hidden: () => !$hasPerm('rbac.view_systemrole'),
      component: () => import('@/views/users/Role/RoleList/SysRoleList.vue')
    },
    {
      title: $t('OrgRole'),
      name: 'OrgRoleList',
      helpTip: $t('OrgRoleHelpMsg'),
      hidden: () => !$store.getters.hasValidLicense || !$hasPerm('rbac.view_orgrole'),
      component: () => import('@/views/users/Role/RoleList/OrgRoleList.vue')
    }
  ]
}

export default {
  menuTabs: roleTabs,
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      config: {
        activeMenu: 'SysRoleList',
        submenu: roleTabs(this)
      }
    }
  },
  computed: {
    Title() {
      return this.$t('RoleList')
    }
  },
  watch: {
    'config.activeMenu'(activeMenu) {
      this.switchGlobalOrg(activeMenu === 'OrgRoleList')
    }
  },
  activated() {
    this.switchGlobalOrg(this.config.activeMenu === 'OrgRoleList')
  },
  mounted() {
    this.switchGlobalOrg(this.config.activeMenu === 'OrgRoleList')
  },
  methods: {
    switchGlobalOrg(status) {
      if (status) {
        this.$route.meta.disableOrgsChange = false
        this.$store.dispatch('users/leaveGlobalOrg')
      } else {
        this.$route.meta.disableOrgsChange = true
        this.$store.dispatch('users/enterGlobalOrg')
      }
    }
  }
}
</script>
