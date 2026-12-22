<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="role"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="role" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildRoleHeading } from '@/views/users/Role/RoleDetail/heading'
import { GenericDetailPage } from '@/layout/components'
import RoleInfo from './RoleInfo'
import RoleUsers from './RoleUsers'

export default {
  components: {
    GenericDetailPage,
    RoleInfo,
    RoleUsers
  },
  computed: {
    heading() {
      return buildRoleHeading(this, this.role)
    }
  },
  data() {
    const vm = this
    const scope = this.$context.get('scope')
    const scopeRole = `${scope}role`
    return {
      scope: scope,
      scopeRole: scope + 'role',
      role: { name: '', comment: '', users: [] },
      config: {
        titlePrefix: scope === 'org' ? vm.$t('OrgRole') : vm.$t('SystemRole'),
        getTitle: (obj) => obj.display_name || obj.name,
        url: `/api/v1/rbac/${scope}-roles`,
        activeMenu: 'RoleInfo',
        actions: {
          canDelete: () => {
            return vm.hasPermNotBuiltin(this.role, `rbac.delete_${scopeRole}`)
          },
          canUpdate: () => {
            return vm.hasPermNotBuiltin(this.role, `rbac.change_${scopeRole}`)
          },
          updateRoute: {
            name: String(
              this.$context.get('routeName', { scope: 'overlay' }) || this.$route.name
            ).replace(/(Detail|List)$/, 'Update'),
            params: {},
            query: { scope: scope }
          }
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'RoleInfo'
          },
          {
            title: this.$t('RoleUsers'),
            name: 'RoleUsers',
            hidden: () => !this.$hasPerm(`rbac.view_${scope}rolebinding`)
          }
        ]
      }
    }
  },
  methods: {
    hasPermNotBuiltin(row, perm) {
      return !row['builtin'] && this.$hasPerm(perm)
    }
  }
}
</script>
