<template>
  <Dialog
    :visible="visible"
    :title="$t('OpsWorkspace.RequestAssets')"
    :show-cancel="false"
    :show-confirm="false"
    width="720px"
    @update:visible="$emit('update:visible', $event)"
  >
    <el-alert type="info" :closable="false" class="ops-workspace-request__intro">
      {{ $t('OpsWorkspace.RequestAssetsHelp') }}
    </el-alert>
    <GenericCreateUpdateForm v-bind="form" :on-perform-success="onSuccess" />
  </Dialog>
</template>

<script>
import AssetSelect from '@/components/Apps/AssetSelect'
import Dialog from '@/components/Dialog/index.vue'
import { Required } from '@/components/Form/DataForm/rules'
import { GenericCreateUpdateForm } from '@/layout/components'

const URL = '/api/v1/ops/workspace-asset-requests/'

/**
 * Owners and maintainers request assets for the pool of a team workspace.
 * Candidates come from the requester's own asset permissions, so account hints
 * are requested without the workspace header (with it they list pool accounts).
 */
export default {
  name: 'WorkspaceAssetRequestDialog',
  components: { Dialog, GenericCreateUpdateForm },
  props: {
    visible: { type: Boolean, default: false },
    workspace: { type: Object, required: true }
  },
  emits: ['update:visible', 'submitted'],
  data() {
    return {
      selectedAssets: [],
      form: {
        url: URL,
        submitMethod: 'post',
        getUrl: () => URL,
        hasSaveContinue: false,
        hasReset: false,
        fields: [['', ['assets', 'accounts', 'actions', 'date_expired', 'reason']]],
        initial: { assets: [], accounts: [], actions: ['execute'] },
        fieldsMeta: {
          assets: {
            type: 'assetSelect',
            component: AssetSelect,
            rules: [Required],
            el: {
              userAssets: true,
              baseUrl: '/api/v1/perms/users/self/assets/',
              value: []
            },
            on: {
              change: ([value]) => {
                this.selectedAssets = Array.isArray(value) ? value : []
              }
            }
          },
          accounts: {
            rules: [Required],
            helpText: this.$t('OpsWorkspace.RequestAccountsHelp'),
            el: {
              placeholder: this.$t('OpsWorkspace.RequestAccountsPlaceholder'),
              autocomplete: (query, cb) => this.suggestAccounts(query, cb)
            }
          },
          reason: {
            rules: [Required]
          }
        },
        cleanFormValue: (value) => ({ ...value, workspace: this.workspace.id })
      }
    }
  },
  methods: {
    suggestAccounts(query, cb) {
      if (!this.selectedAssets.length) {
        cb([])
        return
      }
      this.$axios
        .post(
          '/api/v1/ops/username-hints/',
          { assets: this.selectedAssets, nodes: [], query },
          { workspace: false }
        )
        .then((data) => cb((data || []).map((item) => ({ value: item.username }))))
        .catch(() => cb([]))
    },
    onSuccess(request) {
      const approved = request?.status?.value === 'approved'
      this.$message.success(
        this.$t(approved ? 'OpsWorkspace.RequestApproved' : 'OpsWorkspace.RequestSubmitted')
      )
      this.$emit('update:visible', false)
      this.$emit('submitted', request)
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-request__intro {
  margin-bottom: 16px;
}
</style>
