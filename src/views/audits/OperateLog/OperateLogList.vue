<template>
  <div class="operate-log">
    <GenericListPage
      v-loading="loading"
      :header-actions="headerActions"
      :quick-filters="quickFilters"
      :table-config="tableConfig"
    />
    <DiffDetail ref="DetailDialog" :title="$tc('OperateLog')" />
  </div>
</template>

<script>
import GenericListPage from '@/layout/components/GenericListPage'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import OverflowTooltipFormatter from '@/components/Table/TableFormatters/OverflowTooltipFormatter.vue'
import DiffDetail from '@/components/Dialog/DiffDetail'
import { translateOperateLogText } from './translate'

export default {
  components: {
    GenericListPage,
    DiffDetail
  },
  data() {
    const vm = this
    return {
      url: '/api/v1/audits/operate-logs/',
      rowObj: {
        diff: ''
      },
      logDetailVisible: false,
      loading: false,
      tableConfig: {
        url: '/api/v1/audits/operate-logs/',
        columnsShow: {
          min: ['user', 'resource'],
          default: [
            'user',
            'actor_type',
            'action_display',
            'resource_type_display',
            'resource',
            'remote_addr',
            'datetime',
            'action',
            'resource_type',
            'actions'
          ]
        },
        columnsMeta: {
          user: {
            label: this.$t('User'),
            minWidth: '120px'
          },
          actor_type: {
            label: this.$t('ActorType'),
            width: '130px'
          },
          action: {
            width: '100px'
          },
          action_display: {
            width: '100px'
          },
          remote_addr: {
            width: '130px'
          },
          datetime: {
            width: '160px'
          },
          resource: {
            minWidth: '200px',
            formatter: OverflowTooltipFormatter,
            formatterArgs: {
              getText: ({ row }) => translateOperateLogText(row.resource)
            }
          },
          resource_type: {
            width: '120px',
            formatter: (row) => translateOperateLogText(row.resource_type)
          },
          resource_type_display: {
            formatter: (row) => translateOperateLogText(row.resource_type_display)
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'diff',
                  title: this.$t('FieldDiff'),
                  callback: ({ row }) => {
                    vm.loading = true
                    this.$axios
                      .get(`/api/v1/audits/operate-logs/${row.id}/?type=action_detail`)
                      .then((res) => {
                        this.$refs.DetailDialog.show(res.diff)
                      })
                      .finally(() => {
                        vm.loading = false
                      })
                  }
                }
              ]
            }
          }
        }
      },
      quickFilters: [
        {
          label: this.$t('ActorType'),
          options: [
            { label: this.$t('User'), filter: { actor_type: 'user' }, active: true },
            { label: this.$t('ServiceAccount'), filter: { actor_type: 'service_account' } }
          ]
        }
      ],
      headerActions: {
        hasLeftActions: false,
        hasImport: false,
        hasReportExport: true,
        hasDatePicker: true,
        searchConfig: {
          getUrlQuery: true,
          fieldLabels: {
            user: this.$t('User'),
            actor_type: this.$t('ActorType')
          }
        }
      }
    }
  }
}
</script>

<style scoped>
.operate-log {
  height: 100%;
}
</style>
