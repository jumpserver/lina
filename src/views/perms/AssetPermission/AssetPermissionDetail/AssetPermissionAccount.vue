<template>
  <TwoCol>
    <AccountListTable
      ref="ListTable"
      :columns-default="columns"
      :has-clone="false"
      :has-column-actions="false"
      :has-delete-action="false"
      :has-export="false"
      :has-import="false"
      :has-left-actions="false"
      :show-quick-filters="false"
      :url="url"
    />
    <template #right>
      <ActionPanel
        icon="nav-key"
        :title="$tc('Account')"
        class="permission-account-box"
        type="primary"
      >
        <AccountFormatter
          :assets="assetIds"
          :nodes="nodeIds"
          :enable-exclude-accounts="true"
          :value="object['accounts']"
          class="checkbox-accounts"
          @change="updateAccount"
        />
      </ActionPanel>
    </template>
  </TwoCol>
</template>

<script>
import { AccountListTable } from '@/components'
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AccountFormatter from '@/views/perms/AssetPermission/components/AccountFormatter.vue'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'

export default {
  name: 'AssetPermissionAccount',
  components: {
    TwoCol,
    ActionPanel,
    AccountFormatter,
    AccountListTable
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const id = this.object.id
    const url = id ? `/api/v1/perms/asset-permissions/${id}/accounts/` : ''
    return {
      url: url,
      relation: {
        disabled: false,
        username: ''
      },
      columns: ['name', 'username', 'secret', 'asset', 'connect']
    }
  },
  computed: {
    assetIds() {
      const assets = Array.isArray(this.object.assets) ? this.object.assets : []
      return assets.map((asset) => asset.id)
    },
    nodeIds() {
      const nodes = Array.isArray(this.object.nodes) ? this.object.nodes : []
      return nodes.map((node) => node.id)
    }
  },
  methods: {
    async updateAccount(accounts) {
      const url = `/api/v1/perms/asset-permissions/${this.object.id}/`
      this.$axios.patch(url, { accounts: accounts }).then(() => {
        this.object.accounts = accounts
        this.$refs.ListTable.refresh()
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.checkbox-accounts {
  width: 100%;
  min-width: 0;
}

.permission-account-box :deep(.el-card__body) {
  overflow-x: hidden;
}

.checkbox-accounts :deep(.el-radio),
.checkbox-accounts :deep(.el-checkbox) {
  line-height: 30px;
}

.item-name {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
