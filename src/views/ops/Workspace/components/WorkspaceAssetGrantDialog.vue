<template>
  <Dialog
    :visible="visible"
    :title="$t('OpsWorkspace.AddAssets')"
    :show-cancel="false"
    :show-confirm="false"
    width="760px"
    @update:visible="$emit('update:visible', $event)"
  >
    <el-alert type="info" :closable="false" class="ops-workspace-grant__intro">
      {{ $t('OpsWorkspace.AddAssetsHelp') }}
    </el-alert>
    <GenericCreateUpdateForm v-bind="form" :on-perform-success="onSuccess" />
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import NodeSelect from '@/components/Form/FormFields/NodeSelect'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect'
import { GenericCreateUpdateForm } from '@/layout/components'
import AccountFormatter from '@/views/perms/AssetPermission/components/AccountFormatter.vue'
import { ALL_ACCOUNTS, buildGrantPayload, relatedIds } from '../payloads'

const URL = '/api/v1/ops/workspace-asset-grants/'

/**
 * Administrators add assets and nodes to the pool of a team workspace directly,
 * with the accounts (or all accounts) jobs may use on them.
 */
export default {
  name: 'WorkspaceAssetGrantDialog',
  components: { Dialog, GenericCreateUpdateForm },
  props: {
    visible: { type: Boolean, default: false },
    workspace: { type: Object, required: true }
  },
  emits: ['update:visible', 'added'],
  data() {
    return {
      form: {
        url: URL,
        submitMethod: 'post',
        getUrl: () => URL,
        hasSaveContinue: false,
        hasReset: false,
        fields: [['', ['assets', 'nodes', 'accounts', 'actions', 'date_expired', 'comment']]],
        initial: { assets: [], nodes: [], accounts: [ALL_ACCOUNTS], actions: ['execute'] },
        fieldsMeta: {
          assets: {
            type: 'resourceSelect',
            component: ResourceSelect,
            rules: [{ required: false }],
            el: {
              value: [],
              url: '/api/v1/assets/assets/?fields_size=mini',
              resourceName: this.$t('Assets'),
              nodeFilter: {
                treeUrl: '/api/v1/assets/nodes/children/tree/?asset_amount=0&all=all',
                typeTreeUrl: '/api/v1/assets/nodes/category/tree/?count_resource=none',
                includeDescendants: true
              }
            }
          },
          nodes: {
            type: 'nodeSelect',
            component: NodeSelect,
            rules: [{ required: false }],
            el: {
              value: [],
              url: '/api/v1/assets/nodes/?fields_size=mini',
              treeUrl: '/api/v1/assets/nodes/children/tree/?asset_amount=0&all=all',
              resourceName: this.$t('Nodes')
            }
          },
          accounts: {
            type: 'input',
            component: AccountFormatter,
            helpText: this.$t('OpsWorkspace.PoolAccountsHelp'),
            el: {
              showAddTemplate: false,
              enableVirtualAccount: false,
              assets: [],
              nodes: []
            },
            hidden: (value) => {
              // Account suggestions follow the selected assets and nodes.
              this.form.fieldsMeta.accounts.el.assets = relatedIds(value.assets)
              this.form.fieldsMeta.accounts.el.nodes = relatedIds(value.nodes)
              return false
            }
          },
          date_expired: {
            helpText: this.$t('OpsWorkspace.PoolExpirationHelp')
          }
        },
        cleanFormValue: (value) => buildGrantPayload(this.workspace.id, value)
      }
    }
  },
  methods: {
    onSuccess(grants) {
      this.$message.success(this.$t('OpsWorkspace.AssetsAdded'))
      this.$emit('update:visible', false)
      this.$emit('added', grants)
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-grant__intro {
  margin-bottom: 16px;
}
</style>
