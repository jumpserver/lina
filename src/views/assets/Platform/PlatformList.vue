<template>
  <TabPage
    :content-centered="false"
    v-if="tabsReady"
    v-model:active-menu="tab.activeMenu"
    :help-tip="$t('PlatformPageHelpMsg')"
    :submenu="tab.submenu"
  >
    <GenericListTable
      :key="tab.activeMenu"
      ref="genericListTable"
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </TabPage>
</template>

<script>
import { TabPage } from '@/layout/components'
import { useTabPageLoading } from '@/layout/components/TabPage/useTabPageLoading'
import { ChoicesFormatter, ProtocolsFormatter } from '@/components/Table/TableFormatters'
import GenericListTable from '@/components/Table/DrawerListTable/index.vue'
import AmountFormatter from '@/components/Table/TableFormatters/AmountFormatter.vue'
import { fallbackPlatformIcon } from '@/utils/jms/index'
import { assetCategoryIcons } from '@/icons/assetCategoryIcons'
import { getVisiblePlatformProtocols, withClickHouseEndpoints } from '../assetProtocols'

export default {
  components: {
    TabPage,
    GenericListTable
  },
  setup: useTabPageLoading,
  data() {
    const vm = this
    return {
      createDrawer: () => import('@/views/assets/Platform/PlatformCreateUpdate.vue'),
      detailDrawer: () => import('@/views/assets/Platform/PlatformDetail/index.vue'),
      tab: {
        submenu: [],
        activeMenu: 'host'
      },
      tableConfig: {
        url: '/api/v1/assets/platforms/',
        columnsExclude: [
          'automation',
          'icon_url',
          'resolved_icon',
          'default_icon_url',
          'icon_file',
          'icon_upload'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'assets_amount', 'category', 'type', 'actions']
        },
        columnsMeta: {
          name: {
            formatterArgs: {
              getIcon: ({ row }) => row.icon_url,
              onIconError: fallbackPlatformIcon
            }
          },
          assets_amount: {
            width: '160px',
            formatter: AmountFormatter,
            formatterArgs: {
              async: true,
              permissions: 'assets.view_asset',
              getRoute({ row }) {
                return {
                  name: 'PlatformDetail',
                  params: {
                    id: row.id
                  },
                  query: {
                    tab: 'Assets'
                  }
                }
              }
            }
          },
          type: {
            formatter: ChoicesFormatter
          },
          category: {
            formatter: ChoicesFormatter
          },
          gateway_enabled: {
            formatterArgs: {
              showFalse: false
            }
          },
          su_enabled: {
            width: '200px',
            formatterArgs: {
              showFalse: false
            }
          },
          su_method: {
            width: '200px',
            formatter: (row) => {
              if (!row.su_enabled) {
                return '-'
              }
              return row?.su_method?.label || '-'
            }
          },
          protocols: {
            showFullContent: true,
            formatter: ProtocolsFormatter,
            formatterArgs: {
              getTags: (protocols, row) =>
                withClickHouseEndpoints(getVisiblePlatformProtocols(protocols, row.internal)).map(
                  ({ display_name, name, port }) => ({ name: display_name || name, port })
                )
            }
          },
          base: {
            width: '140px'
          },
          internal: {
            width: '100px',
            formatterArgs: {
              showFalse: false
            }
          },
          actions: {
            formatterArgs: {
              canClone: () => vm.$hasPerm('assets.add_platform'),
              onClone({ row }) {
                vm.$refs.genericListTable.onClone({
                  row,
                  query: { type: row.type.value, category: row.category.value }
                })
              },
              canUpdate: ({ row }) => !row.internal && vm.$hasPerm('assets.change_platform'),
              canDelete: ({ row }) => !row.internal && vm.$hasPerm('assets.delete_platform'),
              onUpdate({ row, col }) {
                vm.$refs.genericListTable.onUpdate({
                  row,
                  col,
                  query: { type: row.type.value, category: row.category.value }
                })
              }
            }
          }
        }
      },
      headerActions: {
        hasLabelSearch: true,
        hasBulkDelete: false,
        hasMoreActions: false,
        hasRightActions: true,
        createRoute: 'PlatformCreate',
        canCreate: () => this.$hasPerm('assets.add_platform'),
        // eslint-disable-next-line vue/no-computed-properties-in-data
        importOptions: {
          url: vm.url,
          canImportPackage: true,
          importPackageLabel: vm.$t('PlatformPackage'),
          packageUploadUrl: '/api/v1/assets/platforms/upload/',
          packageUploadAccept: '.zip',
          packageUploadConfirmText: vm.$t('Upload'),
          packageUploadTitle: vm.$t('PlatformPackage')
        },
        // eslint-disable-next-line vue/no-computed-properties-in-data
        exportOptions: {
          url: vm.url
        },
        moreCreates: {
          callback: (item) => {
            this.$refs.genericListTable.onCreate({
              query: { type: item.name, category: item.category }
            })
          },
          dropdown: []
        }
      },
      lastTab: ''
    }
  },
  computed: {
    url() {
      return `/api/v1/assets/platforms/?category=${this.tab.activeMenu}`
    }
  },
  watch: {
    'tab.activeMenu'() {
      this.changeMoreCreates()
    },
    tabsReady: {
      flush: 'post',
      handler(ready) {
        if (!ready) return
        const { id, name } = this.$route.query
        if (id) this.$refs.genericListTable.onDetail({ row: { id, name } })
      }
    }
  },
  async mounted() {
    try {
      await this.setCategoriesTab()
    } finally {
      this.changeMoreCreates()
      this.loading = false
    }
  },
  methods: {
    changeMoreCreates() {
      this.tableConfig.url = this.url
      this.headerActions.importOptions.url = this.url
      this.headerActions.exportOptions.url = this.url
      const types = this.$store.state.assets.assetCategoriesDropdown
        .filter((item) => {
          return item.category === this.tab.activeMenu
        })
        .map((item) => {
          if (item.group && !item.group.includes(this.$t('Type'))) {
            item.group += this.$t('WordSep') + this.$t('Type')
          }
          return item
        })
      this.headerActions.moreCreates.dropdown = types
    },
    async setCategoriesTab() {
      const state = await this.$store.dispatch('assets/getAssetCategories')
      const categories = [...state.assetCategories]
      // The API omits custom until the first custom platform is installed.
      if (!categories.some((item) => item.value === 'custom')) {
        categories.push({ value: 'custom', label: this.$t('CustomType') })
      }
      this.tab.submenu = categories.map(({ value, label, types }) => ({
        name: value,
        title: label,
        icon: assetCategoryIcons[value] || 'nav-shapes',
        helpTip:
          value === 'custom' && !types?.length
            ? this.$t('CustomPlatformSetupHint', { platforms: this.$t('PlatformList') })
            : ''
      }))
    }
  }
}
</script>
