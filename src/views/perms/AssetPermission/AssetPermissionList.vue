<template>
  <Page v-bind="$attrs" :help-message="$t('AssetPermissionHelpMsg')">
    <AssetTreeTable
      ref="AssetTreeTable"
      :additional-tree-views="additionalTreeViews"
      :header-actions="headerActions"
      :table-config="tableConfig"
      :tree-setting="treeSetting"
      :quick-filters="quickFilter"
      :create-drawer="createDrawer"
      @active-tree-ready="handlePermissionTreeReady"
      @detail-delete-success="reloadVisiblePermissionMetrics"
      @resource-change="reloadVisiblePermissionMetrics"
      @selection-clear="handlePermissionTreeSelectionClear"
    />
    <PermBulkUpdateDialog
      v-bind="updateSelectedDialogSetting"
      v-model:visible="updateSelectedDialogSetting.visible"
      @update="handlePermBulkUpdate"
    />
  </Page>
</template>

<script>
import AssetTreeTable from '@/components/Apps/AssetTreeTable'
import { createNodeAssetListSetting } from '@/components/Apps/AssetTreeTable/nodeAssetTree'
import { permissionCountSettings } from '@/components/Tree/permissionCounts'
import Page from '@/layout/components/Page'
import { mapGetters } from 'vuex'
import { setUrlParam, updateUrlParams } from '@/utils/common/index'
import { createSourceIdCache } from '@/api/common'
import { AssetPermissionTableMeta } from '../const.js'
import PermBulkUpdateDialog from './components/PermBulkUpdateDialog'
import { createAssetPermissionTreeDataSource } from './components/nodeAssetTreeDataSource'
import { createAssetPermissionUserTreeDataSource } from './components/userTreeDataSource'

export default {
  components: {
    Page,
    AssetTreeTable,
    PermBulkUpdateDialog
  },
  data() {
    return {
      createDrawer: () => import('./AssetPermissionCreateUpdate.vue'),
      quickFilter: [
        {
          label: this.$t('QuickFilter'),
          options: [
            {
              label: this.$t('Invalid'),
              help: this.$t('PermissionFilter.InvalidHelp'),
              filter: {
                is_valid: false
              }
            },
            {
              label: this.$t('Valid'),
              help: this.$t('PermissionFilter.ValidHelp'),
              conflicts: { is_expired: true, is_active: false },
              active: true,
              filter: {
                is_valid: true
              }
            },
            {
              label: this.$t('PermissionFilter.Expired'),
              help: this.$t('PermissionFilter.ExpiredHelp'),
              conflicts: { is_valid: true },
              filter: {
                is_expired: true
              }
            },
            {
              label: this.$t('Disabled'),
              help: this.$t('PermissionFilter.DisabledHelp'),
              conflicts: { is_valid: true },
              filter: {
                is_active: false
              }
            },
            {
              label: this.$t('NoResource'),
              help: this.$t('PermissionFilter.NoResourceHelp'),
              filter: {
                is_no_resource: true
              }
            },
            {
              label: this.$t('FromTicket'),
              help: this.$t('PermissionFilter.FromTicketHelp'),
              filter: {
                from_ticket: true
              }
            }
          ]
        }
      ],
      treeSetting: createNodeAssetListSetting(this, {
        url: '/api/v1/perms/asset-permissions/',
        nodeUrl: '/api/v1/perms/asset-permissions/',
        settingsCacheKey: 'asset-permission',
        showPermissionScope: true,
        ...permissionCountSettings(this),
        // Count all rules on the asset tree when it is independent of the list.
        unlinkedAmountFilters: {},
        defaultMetricMode: 'permission_effective',
        searchLimit: 1000,
        dataSource: createAssetPermissionTreeDataSource(this.$axios),
        callback: {
          onSelected: (event, treeNode, context) => {
            this.handlePermissionTreeSelected(treeNode, context)
          }
        }
      }),
      additionalTreeViews: [
        {
          title: this.$t('UserTree'),
          name: 'UserTree',
          icon: 'nav-user-group',
          treeComponent: 'UserTree',
          treeSetting: {
            showCollapse: true,
            showPermissionScope: true,
            showRefresh: true,
            showSearch: true,
            showUserOrder: true,
            ...permissionCountSettings(this, true),
            settingsCacheKey: 'asset-permission',
            searchLimit: 1000,
            childrenLimit: 100,
            childrenPagination: true,
            dataSource: createAssetPermissionUserTreeDataSource(this.$axios),
            readOnly: true,
            callback: {
              onSelected: (event, treeNode, context) => {
                this.handlePermissionTreeSelected(treeNode, context)
              }
            }
          }
        }
      ],
      tableConfig: {
        url: '/api/v1/perms/asset-permissions/',
        hasTree: true,
        columnsExtra: ['action'],
        columns: [
          'id',
          'name',
          'users_amount',
          'user_groups_amount',
          'assets_amount',
          'nodes_amount',
          'accounts',
          'labels',
          'is_valid',
          'is_expired',
          'from_ticket',
          'is_active',
          'actions',
          'date_created',
          'date_start',
          'date_expired',
          'created_by'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'users_amount',
            'user_groups_amount',
            'assets_amount',
            'nodes_amount',
            'accounts',
            'is_valid',
            'actions'
          ]
        },
        columnsMeta: {
          ...AssetPermissionTableMeta,
          actions: {
            formatterArgs: {
              updateRoute: 'AssetPermissionUpdate',
              performDelete: ({ row }) => {
                const id = row.id
                const url = `/api/v1/perms/asset-permissions/${id}/`
                return this.$axios.delete(url).then((response) => {
                  this.reloadVisiblePermissionMetrics()
                  return response
                })
              }
            }
          }
        }
      },
      headerActions: {
        searchConfig: { excludeFields: ['include_inherited'] },
        hasLabelSearch: true,
        hasBulkDelete: true,
        hasBulkUpdate: true,
        performBulkDelete: async (selectedRows) => {
          const ids = selectedRows.map((row) => row.id)
          const { spm } = await createSourceIdCache(ids)
          const url = setUrlParam('/api/v1/perms/asset-permissions/', 'spm', spm)
          const response = await this.$axios.delete(url)
          this.reloadVisiblePermissionMetrics()
          return response
        },
        handleBulkUpdate: ({ selectedRows }) => {
          this.updateSelectedDialogSetting.selectedRows = selectedRows
          this.updateSelectedDialogSetting.visible = true
        }
      },
      updateSelectedDialogSetting: {
        visible: false,
        selectedRows: []
      },
      activatedReloadTimer: null,
      hasBeenDeactivated: false
    }
  },
  computed: {
    ...mapGetters(['currentOrgIsRoot'])
  },
  activated() {
    // activated is also called after the first mount. The table has just loaded
    // at that point, so scheduling another reload only duplicates the initial GET.
    if (!this.hasBeenDeactivated) {
      return
    }
    clearTimeout(this.activatedReloadTimer)
    this.activatedReloadTimer = setTimeout(() => {
      this.reloadAssetTreeTable()
    }, 500)
  },
  deactivated() {
    this.hasBeenDeactivated = true
    clearTimeout(this.activatedReloadTimer)
    this.activatedReloadTimer = null
  },
  beforeUnmount() {
    clearTimeout(this.activatedReloadTimer)
    this.activatedReloadTimer = null
  },
  methods: {
    clearPermissionTreeFilters(url) {
      return updateUrlParams(url, {
        permission_target: null,
        permission_target_id: null,
        permission_scope: null
      })
    },
    handlePermissionTreeSelected(treeNode, context = {}) {
      const type = treeNode?.meta?.type
      const resourceId = treeNode?.meta?.data?.resource_id ?? treeNode?.meta?.data?.id
      if (type === 'organization') return this.handlePermissionTreeSelectionClear()
      if (
        !resourceId ||
        !['node', 'asset', 'user_group', 'ungrouped_users', 'user'].includes(type)
      ) {
        return
      }
      // The list may independently filter by asset_id or user_id, even when
      // the clicked tree target is another resource of that same type.
      const url = updateUrlParams(this.treeSetting.url, {
        permission_target: type,
        permission_target_id: resourceId,
        permission_scope: context.permissionScope || 'effective'
      })
      this.$refs.AssetTreeTable?.updateTableUrl?.(url)
    },
    handlePermissionTreeReady({ name, tree } = {}) {
      const selected = tree?.getSelectedNodes?.()[0]
      const context = tree?.getTreeSnapshot?.() || {}
      if (name === 'LabelTree' && selected) {
        this.$refs.AssetTreeTable.getAssetsUrl(selected)
      } else if (selected) {
        this.handlePermissionTreeSelected(selected, context)
      } else {
        this.handlePermissionTreeSelectionClear()
      }
    },
    handlePermissionTreeSelectionClear() {
      const url = this.clearPermissionTreeFilters(this.treeSetting.url)
      this.$refs.AssetTreeTable?.updateTableUrl?.(url)
    },
    reloadAssetTreeTable() {
      this.$refs.AssetTreeTable?.reloadTable?.()
      this.reloadVisiblePermissionMetrics()
    },
    reloadVisiblePermissionMetrics() {
      this.$refs.AssetTreeTable?.reloadVisibleTreeMetrics?.({ allViews: true })
    },
    handlePermBulkUpdate() {
      this.updateSelectedDialogSetting.visible = false
      this.reloadAssetTreeTable()
    }
  }
}
</script>
