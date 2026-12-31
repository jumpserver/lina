<template>
  <div>
    <ListTable
      v-bind="$data"
      ref="table"
      class="app-provider"
      :create-drawer="createDrawer"
      :resource="$t('AppProvider')"
    />
  </div>
</template>

<script>
import { DrawerListTable as ListTable } from '@/components'
import { ActionsFormatter } from '@/components/Table/TableFormatters'

export default {
  name: 'AppProvider',
  components: {
    ListTable
  },
  data() {
    return {
      createDrawer: () => import('./AppProviderCreateUpdate.vue'),
      detailDrawer: () => import('./AppProviderDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/terminal/app-providers/',
        columnsShow: {
          min: ['name'],
          default: ['name', 'address', 'load', 'actions']
        },
        columnsMeta: {
          name: {
            formatterArgs: {
              getRoute: ({ row }) => {
                return {
                  name: 'AppProviderDetail',
                  params: { id: row.id }
                }
              }
            }
          },
          load: {
            formatterArgs: { statusLabel: true }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasClone: false,
              hasUpload: false,
              hasUpdate: true,
              canUpdate: this.$hasPerm('terminal.change_appprovider'),
              updateRoute: 'AppProviderUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('terminal.delete_appprovider'),
              performDelete: ({ row }) => {
                const id = row.id
                const url = `/api/v1/terminal/app-providers/${id}/`
                return this.$axios.delete(url)
              }
            }
          }
        }
      },
      headerActions: {
        hasCreate: true,
        createRoute: 'AppProviderCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.app-provider :deep(.protocol) {
  margin-left: 3px;
}
</style>
