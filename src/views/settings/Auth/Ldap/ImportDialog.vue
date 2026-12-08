<template>
  <SettingsDialog
    class="ldap-import-dialog"
    :visible="visible"
    :title="$t('ImportLdapUserTitle')"
    :description="$t('ImportLdapUserTip')"
    width="1040px"
    max-height="760px"
    :body-scroll="false"
    align-center
    destroy-on-close
    :close-on-click-modal="!pending"
    :close-on-press-escape="!pending"
    :show-close="!pending"
    @update:visible="$emit('update:visible', $event)"
  >
    <ListTable
      ref="listTable"
      fill-height
      :header-actions="headerActions"
      :table-config="tableConfig"
      :table-metadata-provider="getMetadata"
      @selection-change="selectedRows = $event"
    >
      <template #search-before>
        <SettingsDialogTooltip
          :content="$t('LdapSettings.SyncListHelp')"
          :show-after="250"
          placement="bottom-start"
          popper-class="ldap-sync-list-hint"
        >
          <el-button
            class="ldap-import-dialog__sync"
            :loading="!!syncing"
            :disabled="!!pending || !canSync"
            @click="refreshUsers"
          >
            <template #icon><Refresh /></template>
            {{ $t('SyncUser') }}
          </el-button>
        </SettingsDialogTooltip>
      </template>
    </ListTable>
    <template #footer>
      <ImportOrgPicker v-if="showOrgSelect" v-model="orgIds" :disabled="!!pending || !canImport" />
      <div class="ldap-import-dialog__actions">
        <el-button
          class="dialog-cancel-action"
          :disabled="!!pending"
          @click="$emit('update:visible', false)"
        >
          {{ $t('Cancel') }}
        </el-button>
        <el-button
          :loading="pending === 'all'"
          :disabled="!!pending || !canImport || !listReady || !!syncing"
          @click="importUsers('all')"
        >
          {{ $t('ImportAll') }}
        </el-button>
        <el-button
          type="primary"
          :loading="pending === 'selected'"
          :disabled="!!pending || !canImport || !listReady || !!syncing || !selectedRows.length"
          @click="importUsers('selected')"
        >
          {{ $t('LdapSettings.ImportSelected') }}
          <span v-if="selectedRows.length">&nbsp;({{ selectedRows.length }})</span>
        </el-button>
      </div>
    </template>
  </SettingsDialog>
</template>

<script>
import SettingsDialogTooltip from '@/components/Settings/SettingsDialogTooltip.vue'
import { markRaw } from 'vue'
import { SettingsDialog, SettingsSelect } from '@/components/Settings'
import ListTable from '@/components/Table/ListTable'
import getStatusColumnMeta from '@/components/Table/ListTable/TableAction/const'
import { DEFAULT_ORG_ID } from '@/utils/jms/org'
import ImportOrgPicker from './ImportOrgPicker.vue'
import { requestLdap, syncLdapUsers } from './request'

export default {
  name: 'ImportDialog',
  components: { SettingsDialogTooltip, ListTable, SettingsDialog, ImportOrgPicker },
  provide() {
    return { tableTooltip: SettingsDialogTooltip }
  },
  props: {
    visible: Boolean,
    category: { type: String, required: true }
  },
  emits: ['update:visible'],
  data() {
    return {
      pending: '',
      syncing: null,
      initialLoad: true,
      listReady: false,
      selectedRows: [],
      orgIds: [DEFAULT_ORG_ID],
      headerActions: {
        searchConfig: { fieldMenuClass: 'ldap-import-filter-popper', closeOnSingleChoice: true },
        hasLeftActions: false,
        hasExport: false,
        hasImport: false
      },
      tableConfig: {
        url: `/api/v1/settings/ldap/users/?category=${this.category}`,
        request: this.fetchUsers,
        loadErrorMessage: this.$t('LoadFailed'),
        pageSizeSelect: markRaw(SettingsSelect),
        extraPaginationAttrs: {
          pagerCount: this.$store.getters.isMobile ? 5 : 7
        },
        selectionFixed: 'left',
        columns: ['status', 'username', 'name', 'email', 'groups', 'existing'],
        columnsMeta: {
          ...getStatusColumnMeta('status'),
          username: { label: this.$t('Username'), minWidth: 150 },
          name: { label: this.$t('Name'), minWidth: 140 },
          email: { label: this.$t('Email'), minWidth: 190 },
          groups: {
            label: this.$t('UserGroups'),
            minWidth: 150,
            formatter: (row) => row.groups?.join(' | ')
          },
          existing: { label: this.$t('Existing'), width: 110 },
          actions: { has: false }
        }
      }
    }
  },
  computed: {
    canSync() {
      return this.$hasPerm('settings.change_auth')
    },
    canImport() {
      return [
        'settings.change_auth',
        'users.add_user',
        'users.change_user',
        'users.invite_user'
      ].every((permission) => this.$hasPerm(permission))
    },
    showOrgSelect() {
      return this.$store.getters.hasValidLicense
    }
  },
  methods: {
    async getMetadata(url) {
      const metadata = await this.$store.dispatch('common/getUrlMeta', { url })
      return {
        ...metadata,
        filters: {
          ...metadata.filters,
          existing: { label: this.$t('Existing'), type: 'boolean', operators: ['exact'] }
        }
      }
    },
    async fetchUsers(url, config) {
      const initial = this.initialLoad
      this.initialLoad = false
      this.listReady = false
      const load = () => this.$axios.get(url, { ...config, disableFlashErrorMsg: true })
      try {
        if (this.syncing) await this.syncing
        let response
        try {
          response = await load()
        } catch (error) {
          // A synchronized directory can legitimately be empty, as can a filtered page.
          if (
            !initial ||
            !this.canSync ||
            config.signal.aborted ||
            error.response?.status !== 400 ||
            error.response?.data?.code !== 'ldap_users_not_synchronized'
          ) {
            throw error
          }
          await this.syncUsers()
          config.signal.throwIfAborted()
          response = await load()
        }
        if (!config.signal.aborted) this.listReady = true
        return response
      } catch (error) {
        if (!config.signal.aborted) {
          this.$message.error(error.response?.data?.detail || error.message)
        }
        throw error
      }
    },
    syncUsers() {
      if (!this.syncing) {
        this.syncing = syncLdapUsers(this.category).finally(() => {
          this.syncing = null
        })
      }
      return this.syncing
    },
    async refreshUsers() {
      if (this.pending || this.syncing || !this.canSync) return
      this.listReady = false
      try {
        await this.syncUsers()
        this.$refs.listTable?.reloadTable()
      } catch (error) {
        if (this.$refs.listTable) this.$message.error(error.message)
      }
    },
    async importUsers(action) {
      if (this.pending || this.syncing || !this.listReady || !this.canImport) return
      if (!this.orgIds?.length) return this.$message.error(this.$t('UnselectedOrg'))
      if (action === 'selected' && !this.selectedRows.length) return
      const payload = {
        msg_type: 'import_user',
        org_ids: [...this.orgIds],
        username_list: action === 'all' ? ['*'] : this.selectedRows.map((row) => row.id)
      }
      this.pending = action
      try {
        const data = await requestLdap(this.category, payload)
        if (data.msg) this.$message.success(data.msg)
        this.$refs.listTable?.reloadTable()
      } catch (error) {
        this.$message.error(error.message)
      } finally {
        this.pending = ''
      }
    }
  }
}
</script>

<style lang="scss">
.tag-search-field-popper.ldap-import-filter-popper .el-cascader-menu {
  min-width: 136px;

  & + .el-cascader-menu {
    min-width: 88px;
  }
}

.el-dialog.dialog.settings-dialog.ldap-import-dialog {
  --settings-action-font-weight: 400;

  .list-table {
    flex: 1 1 clamp(240px, 56dvh, 520px);
    min-height: 0;
  }

  .table-action__toolbar .search.right {
    display: grid;
    grid-template-columns: 1fr;
    grid-auto-flow: column;
    flex: 1;
    gap: 8px;
  }

  .ldap-import-dialog__sync {
    justify-self: start;
    height: 30px;
    min-height: 30px;
    padding: 8px 12px;
    font-size: 13px;
    line-height: 1;

    .el-icon {
      font-size: 14px;
    }
  }

  .table-content {
    flex: 1;
    min-height: 0;

    > .el-card {
      border: 0;
    }

    > .el-card,
    .el-card__body,
    .auto-data-table,
    .auto-data-table__content {
      height: 100%;
    }

    .el-data-table__surface {
      flex: 1;
    }
  }

  .el-table-column--selection .el-checkbox__inner {
    border-radius: var(--list-corner-radius, 4px) !important;
  }

  .el-select__wrapper:not(.is-disabled) {
    background: var(--el-bg-color);
  }

  .dialog-footer,
  .ldap-import-dialog__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    min-width: 0;
  }

  .dialog-footer {
    width: 100%;
    justify-content: space-between;
  }

  .ldap-import-dialog__actions {
    margin-inline-start: auto;
    justify-content: flex-end;

    .el-button {
      margin: 0;
      max-width: 100%;
      height: auto;
      white-space: normal;
    }
  }

  @media (max-width: 600px) {
    .table-action__toolbar .search.right:has(.action-search:not(.is-folded)) {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-auto-flow: row;

      .action-search {
        grid-row: 2;
        grid-column: 1 / -1;
        width: 100%;
        min-width: 0;
        margin: 0;
      }
    }
    .ldap-import-dialog__actions {
      gap: 6px;

      .el-button {
        padding-inline: 7px;
      }
    }

    .el-data-table .el-pagination {
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px 0;
      padding: 0 8px 12px;

      .el-pagination__total {
        flex: 1 0 calc(100% - 120px);
      }
    }
  }

  @media (max-height: 520px) {
    > .el-dialog__body {
      overflow: auto;
      > div {
        min-height: 280px;
      }
    }
  }
}
</style>
