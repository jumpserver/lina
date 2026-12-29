<template>
  <div>
    <el-link
      v-if="isUpdate(this)"
      underline="never"
      type="default"
      @click="goToAssetAccountsPage()"
    >
      {{ $t('InAssetDetail') }}
    </el-link>
    <div v-else class="accounts el-data-table">
      <el-table :data="accounts" class="el-table--fit el-table--border">
        <el-table-column :label="$tc('Name')" prop="name">
          <template #default="{ row }">
            <CellActions :value="row.name" :copy="!!row.name" />
          </template>
        </el-table-column>
        <el-table-column :label="$tc('Username')" prop="username">
          <template #default="{ row }">
            <CellActions :value="row.username" :copy="!!row.username" />
          </template>
        </el-table-column>
        <el-table-column :label="$tc('Privileged')" prop="privileged">
          <template #default="scope">
            <ChoicesFormatter :cell-value="scope.row.privileged" />
          </template>
        </el-table-column>
        <el-table-column :label="$tc('TemplateAdd')" prop="template">
          <template #default="scope">
            <ChoicesFormatter :cell-value="!!scope.row.template" />
          </template>
        </el-table-column>
        <el-table-column
          :label="$tc('Actions')"
          align="center"
          class-name="buttons action-column"
          fixed="right"
          width="135"
        >
          <template #header><ActionColumnHeader /></template>
          <template #default="scope">
            <el-button
              v-if="!scope.row.template"
              v-button-tooltip="$t('Edit')"
              :aria-label="$t('Edit')"
              class="table-action-btn"
              size="small"
              @click="onEditClick(scope.row)"
            >
              <template #icon><svg-icon icon-class="action-edit" /></template>
            </el-button>
            <el-button
              v-button-tooltip="$t('Remove')"
              :aria-label="$t('Remove')"
              class="table-action-btn"
              size="small"
              @click="removeAccount(scope.row)"
            >
              <template #icon><svg-icon icon-class="action-remove" /></template>
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="actions">
        <el-button size="small" type="primary" @click="onAddClick">
          {{ $t('Add') }}
        </el-button>
        <el-button
          v-if="$hasLicense() || $route.name !== 'Applets'"
          :disabled="!$hasPerm('accounts.view_accounttemplate')"
          size="small"
          type="success"
          @click="onAddFromTemplateClick"
        >
          {{ $t('TemplateAdd') }}
        </el-button>
      </div>
      <AddAccountDialog
        v-model:visible="addAccountDialogVisible"
        :account="account"
        :accounts="accounts"
        :asset="asset"
        :platform="platform"
      />
      <AccountTemplateDialog
        v-if="templateDialogVisible"
        v-model:visible="templateDialogVisible"
        :accounts="accounts"
        :asset="platform"
      />
    </div>

    <Drawer
      v-model:visible="drawerVisible"
      :component-props="drawerComponentProps"
      :title="$t('Account')"
      :component="drawerComponent"
      :has-footer="false"
      class="detail-drawer"
    />
  </div>
</template>

<script setup>
import CellActions from '@/components/Table/CellActions.vue'
import ChoicesFormatter from '@/components/Table/TableFormatters/ChoicesFormatter.vue'
import ActionColumnHeader from '@/components/Table/ActionColumnHeader.vue'
</script>

<script>
import Drawer from '@/components/Drawer/index.vue'
import AccountTemplateDialog from './AccountTemplateDialog'
import AddAccountDialog from './AddAccountDialog'

export default {
  name: 'AssetAccounts',
  components: {
    Drawer,
    AddAccountDialog,
    AccountTemplateDialog
  },
  props: {
    asset: {
      type: Object,
      default: null
    },
    accountsDrawer: {
      type: Object,
      default: null
    },
    platform: {
      type: Object,
      default: () => ({})
    },
    value: {
      type: [Array],
      default: () => []
    },
    isUpdate: {
      type: Function,
      default: (vm) => {
        const action = vm.$context.get('action')
        return (!action || action === 'update') && vm.$context.get('id')
      }
    }
  },
  data() {
    const accounts = this.value || []

    return {
      accounts: accounts,
      drawerRefName: null,
      account: {},
      drawerVisible: false,
      drawerComponentProps: {},
      initial: false,
      addAccountDialogVisible: false,
      templateDialogVisible: false,
      drawerComponent: () => import('@/views/assets/Asset/AssetDetail')
    }
  },
  watch: {
    accounts: {
      handler(value) {
        if (value.length > 0 || this.initial) {
          this.$emit('input', value)
        }
        if (value) {
          this.initial = true
        }
      },
      immediate: true,
      deep: true
    }
  },
  methods: {
    removeAccount(account) {
      this.accounts = this.accounts.filter((item) => item !== account)
    },
    onEditClick(account) {
      this.account = account
      setTimeout(() => {
        this.addAccountDialogVisible = true
      })
    },
    onAddClick() {
      this.account = null
      setTimeout(() => {
        this.addAccountDialogVisible = true
      })
    },
    onAddFromTemplateClick() {
      this.templateDialogVisible = true
    },
    onSelectTemplate() {},
    goToAssetAccountsPage() {
      const assetId = this.$context.get('id')
      if (this.accountsDrawer) {
        const {
          component,
          componentProps = {},
          id = assetId,
          routeName = this.$route.name || '',
          tab = 'Accounts'
        } = this.accountsDrawer
        this.drawerComponent = component || this.drawerComponent
        this.drawerComponentProps = {
          ...componentProps,
          initialActiveMenu: tab,
          drawerContext: {
            isDrawer: true,
            action: 'detail',
            row: {},
            col: {},
            id,
            params: { id },
            query: { tab },
            routeName
          }
        }
        this.drawerVisible = true
        return
      }
      // todo: 临时解决方案，后续需要优化 发布机的组织是 system，所以需要判断一下，否则
      // 会跳转到其他组织的资产详情页，而不是发布机详情页
      if (this.$router.currentRoute.name === 'AppletHostUpdate') {
        this.$router.push({
          name: 'AppletHostDetail',
          params: { id: assetId },
          query: {
            tab: 'Accounts'
          }
        })
        return
      }

      this.drawerComponentProps = {
        drawerContext: {
          isDrawer: true,
          action: 'detail',
          row: {},
          col: {},
          id: assetId,
          params: { id: assetId },
          query: {},
          routeName: this.$route.name || ''
        }
      }
      this.drawerVisible = true
    }
  }
}
</script>

<style lang="scss" scoped>
.el-data-table :deep(.el-table) {
  .table {
    margin-top: 15px;
  }

  .el-table__row {
    &.selected-row {
      background-color: #f5f7fa;
    }

    & > td {
      line-height: 1.5;
      padding: 6px 0;
      font-size: 13px;
      border-right: none;

      * {
        vertical-align: middle;
      }

      .el-checkbox {
        vertical-align: super;
      }

      & > div > span {
        text-overflow: ellipsis;
        overflow: hidden;
        white-space: nowrap;
      }
    }
  }

  .el-table__header > thead > tr > th {
    padding: 6px 0;
    background-color: var(--el-table-header-bg-color, var(--panel-background-color, #fff));
    font-size: 13px;
    line-height: 1.5;
    border-right: none;

    .cell {
      white-space: nowrap !important;
      overflow: hidden;
      text-overflow: ellipsis;

      &:hover {
        border-right: 2px solid #ebeef5;
      }
    }
  }
}

.el-data-table :deep(.el-table .el-table__header > thead > tr .is-sortable) {
  padding: 5px 0;

  .cell {
    padding-top: 3px !important;
  }
}

:deep(.page.tab-page) {
  .page-heading .el-row--flex {
    flex-wrap: wrap;

    .page-heading-left .el-button {
      display: none;
    }
  }

  .tab-page-content {
    overflow: visible;
    height: auto;
  }
}

.detail-drawer {
  :deep(.el-drawer__header) {
    border-bottom: none;
    padding-bottom: 1px;
  }
}

.actions {
  margin-top: 12px;

  :deep(.el-button) {
    height: 25px;
    min-height: 25px;
    padding: 7px 15px;
    font-size: 0.7rem;
    font-weight: 400;
    line-height: 15px;
  }

  :deep(.el-button > span) {
    font-size: 0.7rem;
    line-height: 15px;
  }
}
</style>
