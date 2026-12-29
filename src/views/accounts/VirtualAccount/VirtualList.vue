<template>
  <div>
    <ListTable v-bind="config" :update-drawer="updateDrawer" />
  </div>
</template>

<script>
import { DrawerListTable as ListTable } from '@/components'

export default {
  name: 'VirtualAccountList',
  components: {
    ListTable
  },
  data() {
    return {
      updateDrawer: () => import('@/views/accounts/VirtualAccount/VirtualUpdate.vue'),
      config: {
        activationRefresh: 'never',
        tableConfig: {
          url: '/api/v1/accounts/virtual-accounts/',
          columns: ['name', 'username', 'comment'],
          columnsMeta: {
            name: {
              sortable: false,
              formatterArgs: {
                drawer: true,
                getRoute: ({ row }) => {
                  return {
                    name: 'VirtualAccountDetail',
                    params: {
                      id: row.id
                    }
                  }
                }
              }
            },
            actions: {
              formatterArgs: {
                hasClone: false,
                hasDelete: false,
                updateRoute: 'VirtualAccountUpdate',
                canUpdate: ({ row }) => {
                  return (
                    row.alias === '@USER' &&
                    !this.$store.getters.currentOrgIsRoot &&
                    this.$hasPerm('accounts.change_virtualaccount')
                  )
                }
              }
            }
          }
        },
        headerActions: {
          hasLeftActions: false,
          hasImport: false,
          hasExport: false
        }
      }
    }
  }
}
</script>
