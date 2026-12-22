<template>
  <GenericCreateUpdatePage v-bind="config" />
</template>

<script>
import Select2 from '@/components/Form/FormFields/Select2'
import { GenericCreateUpdatePage } from '@/layout/components'
import { assetJSONSelectMeta } from '@/views/assets/const'
import { userJSONSelectMeta } from '@/views/users/const'
import {
  ALL_ACCOUNTS,
  buildAutoApprovalRulePayload,
  choiceValues,
  relatedIds
} from '@/views/ops/Workspace/payloads'
import AccountFormatter from '@/views/perms/AssetPermission/components/AccountFormatter.vue'
import { WORKSPACES_URL } from './utils'

// Requests matching every condition of an active rule are approved without an approver.
export default {
  name: 'WorkspaceAutoApprovalRuleCreateUpdate',
  components: { GenericCreateUpdatePage },
  data() {
    return {
      config: {
        url: '/api/v1/ops/workspace-asset-auto-approval-rules/',
        initial: {
          is_active: true,
          priority: 50,
          workspaces: [],
          accounts: [ALL_ACCOUNTS],
          actions: ['execute']
        },
        fields: [
          [this.$t('Basic'), ['name', 'priority']],
          [this.$t('OpsWorkspace.RuleConditions'), ['workspaces', 'users', 'assets', 'accounts']],
          [this.$t('Action'), ['actions', 'max_days']],
          [this.$t('Other'), ['is_active', 'comment']]
        ],
        fieldsMeta: {
          workspaces: {
            component: Select2,
            helpText: this.$t('OpsWorkspace.RuleWorkspacesHelp'),
            el: {
              multiple: true,
              value: [],
              ajax: {
                url: `${WORKSPACES_URL}?fields_size=mini`,
                transformOption: (item) => ({ label: item.name, value: item.id })
              }
            }
          },
          users: {
            ...userJSONSelectMeta(this),
            label: this.$t('OpsWorkspace.Applicants')
          },
          assets: assetJSONSelectMeta(this),
          accounts: {
            component: AccountFormatter,
            el: {
              showAddTemplate: false,
              enableVirtualAccount: false
            }
          },
          is_active: {
            type: 'checkbox'
          }
        },
        afterGetFormValue: (value) => ({
          ...value,
          workspaces: relatedIds(value.workspaces),
          actions: choiceValues(value.actions)
        }),
        cleanFormValue: (value) => buildAutoApprovalRulePayload(value),
        createSuccessNextRoute: { name: 'WorkspaceAutoApprovalRuleList' },
        updateSuccessNextRoute: { name: 'WorkspaceAutoApprovalRuleList' }
      }
    }
  }
}
</script>
