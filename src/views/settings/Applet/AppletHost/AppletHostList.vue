<template>
  <div>
    <DrawerListTable
      v-bind="$data"
      ref="table"
      class="applet-host"
      :create-drawer="createDrawer"
      :resource="$t('AppletHosts')"
    />
  </div>
</template>

<script>
import { DrawerListTable } from '@/components'
import { ProtocolsFormatter } from '@/components/Table/TableFormatters'
import { runAssetTask } from '@/views/assets/Asset/runAssetTask'
import TinkerVersion from './TinkerVersion.vue'

export default {
  name: 'AppletHost',
  components: {
    DrawerListTable
  },
  data() {
    const appletRouteQuery = { type: 'windows', category: 'host', platform: 'RemoteAppHost' }
    return {
      createDrawer: () => import('./AppletHostCreateUpdate.vue'),
      detailDrawer: () => import('./AppletHostDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/terminal/applet-hosts/',
        columnsExclude: [
          'info',
          'auto_config',
          'gathered_info',
          'deploy_options',
          'tinker_version_status'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'address', 'protocols', 'load', 'tinker_version', 'comment', 'actions']
        },
        columnsMeta: {
          tinker_version: {
            label: this.$t('TinkerVersion'),
            formatter: TinkerVersion,
            minWidth: 160
          },
          name: {
            formatterArgs: {
              getRoute: ({ row }) => {
                return {
                  name: 'AppletHostDetail',
                  params: { id: row.id }
                }
              }
            }
          },
          load: {
            formatterArgs: {
              classChoices: {
                '': 'success',
                offline: 'fa fa-chain-broken text-danger',
                critical: 'fa fa-bolt text-warning',
                high: 'fa fa-exclamation-triangle text-info',
                normal: 'fa fa-check text-primary'
              }
            }
          },
          protocols: {
            formatter: ProtocolsFormatter
          },
          actions: {
            formatterArgs: {
              performDelete: ({ row }) => {
                const id = row.id
                const url = `/api/v1/terminal/applet-hosts/${id}/`
                return this.$axios.delete(url)
              },
              onUpdate: ({ row }) => {
                this.$refs.table.onUpdate({ row: row, query: appletRouteQuery })
              },
              extraActions: [
                {
                  name: 'Test',
                  title: this.$t('Test'),
                  can: this.$hasPerm('assets.test_assetconnectivity'),
                  callback: ({ row }) => {
                    return runAssetTask(`/api/v1/assets/assets/${row.id}/tasks/`, {
                      action: 'test'
                    })
                  }
                }
              ]
            }
          }
        }
      },
      headerActions: {
        createRoute: 'AppletHostCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        onCreate: () => {
          this.$refs.table.onCreate({ query: appletRouteQuery })
        }
      }
    }
  },
  activated() {
    this.$refs.table?.reloadTable()
  }
}
</script>

<style lang="scss" scoped>
.applet-host :deep(.protocol) {
  margin-left: 3px;
}
</style>
