<template>
  <ListTable
    :detail-drawer="detailDrawer"
    :header-actions="headerActions"
    :table-config="tableConfig"
  />
</template>

<script>
import { DrawerListTable as ListTable } from '@/components'
import {
  ActionsFormatter,
  ChoicesFormatter,
  DetailFormatter
} from '@/components/Table/TableFormatters'
import { timeOffset } from '@/composables/useDateTime'
import prettyBytes from 'pretty-bytes'

export default {
  name: 'BaseList',
  components: {
    ListTable
  },
  props: {
    url: {
      type: String,
      default: () => '/api/v1/terminal/sessions/'
    },
    extraActions: {
      type: Array,
      default: () => []
    },
    extraMoreActions: {
      type: Array,
      default: () => []
    },
    columnsShow: {
      type: Object,
      default: () => {
        return {
          min: ['number', 'actions'],
          default: [
            'number',
            'user',
            'asset',
            'account',
            'protocol',
            'type',
            'login_from',
            'date_start',
            'actions'
          ]
        }
      }
    },
    columnsMeta: {
      type: Object,
      default: () => {}
    },
    columnsExclude: {
      type: Array,
      default: () => []
    }
  },
  data() {
    return {
      detailDrawer: () => import('../SessionDetail/index.vue'),
      tableConfig: {
        url: this.url,
        columnsExclude: ['terminal', ...this.columnsExclude],
        columnsAdd: ['number'],
        columnsShow: this.columnsShow,
        columnsMeta: {
          number: {
            prop: 'number',
            type: 'index',
            label: this.$t('RowNumber'),
            width: '60px',
            align: 'center',
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: true,
              can: this.$hasPerm('terminal.view_session'),
              getTitle: ({ row, col, cellValue, index }) => {
                return index + 1
              },
              getDrawerTitle: ({ row }) => {
                return row.id
              },
              getRoute: ({ row }) => {
                return {
                  name: 'SessionDetail',
                  params: { id: row.id }
                }
              }
            }
          },
          user: {
            width: '120px',
            fitWidth: true,
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: true,
              getTitle: ({ row }) => {
                return row.user
              },
              getRoute: ({ row }) => {
                return {
                  name: 'UserDetail',
                  params: {
                    id: row.user_id
                  }
                }
              }
            }
          },
          can_join: {
            formatterArgs: {
              showFalse: false
            }
          },
          can_replay: {
            formatterArgs: {
              showFalse: false
            }
          },
          can_terminate: {
            formatterArgs: {
              showFalse: false
            }
          },
          has_command: {
            formatterArgs: {
              showFalse: false
            }
          },
          is_finished: {
            formatterArgs: {
              showFalse: false
            }
          },
          has_replay: {
            formatterArgs: {
              showFalse: false
            }
          },
          asset: {
            width: '138px',
            fitWidth: true,
            label: this.$t('Target'),
            formatter: DetailFormatter,
            formatterArgs: {
              drawer: true,
              can: this.$hasPerm('assets.view_asset'),
              getTitle: ({ row }) => row.asset,
              getRoute: ({ row }) => ({
                name: 'AssetDetail',
                params: { id: row.asset_id },
                query: { tab: 'Basic' }
              })
            }
          },
          account: { width: '100px', fitWidth: true, shrinkToFit: true, showOverflowTooltip: true },
          type: { width: '86px' },
          login_from: { width: '96px' },
          date_start: { width: '180px' },
          protocol: {
            width: '80px',
            sortable: false,
            formatter: null
          },
          duration: {
            label: this.$t('Duration'),
            formatter: function (row) {
              return timeOffset(row.date_start, row.date_end)
            }
          },
          is_locked: {
            label: this.$t('IsLocked'),
            formatter: ChoicesFormatter,
            formatterArgs: {
              showFalse: true
            }
          },
          replay_size: {
            width: '120px',
            formatter: (row) => {
              return prettyBytes(Number(row.replay_size))
            }
          },
          actions: {
            prop: 'actions',
            label: this.$t('Actions'),
            // data 初始化早于 computed，不能在这里读取 dynamicActionWidth。
            width: this.$i18n.locale === 'pt-br' ? '160px' : '130px',
            formatter: ActionsFormatter,
            formatterArgs: {
              hasEdit: false,
              hasClone: false,
              hasDelete: false,
              hasUpdate: false,
              // Never offer live controls for a session that has ended since the list loaded.
              getDetailRow: (row, session) =>
                row.is_finished === session.is_finished ? session : null,
              extraActions: this.extraActions
            }
          },
          ...this.columnsMeta
        }
      },
      headerActions: {
        hasLeftActions: this.extraMoreActions.length > 0,
        hasCreate: false,
        hasBulkDelete: false,
        hasBulkUpdate: false,
        extraMoreActions: this.extraMoreActions,
        hasImport: false,
        hasReportExport: true,
        hasDatePicker: true,
        searchConfig: {
          getUrlQuery: false
        }
      }
    }
  }
}
</script>

<style scoped>
.link {
  color: var(--color-info);
}
</style>
