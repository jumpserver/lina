<template>
  <GenericCreateUpdatePage v-bind="config" />
</template>

<script>
import { ResourceSelect } from '@/components/Form/FormFields'
import { GenericCreateUpdatePage } from '@/layout/components'
import { buildWorkspacePayload, relatedIds } from '@/views/ops/Workspace/payloads'
import { WORKSPACES_URL } from './utils'

const USERS_URL = '/api/v1/users/users/?fields_size=mini&order=name'

// Organization administrators create team workspaces with their first owners and approvers.
export default {
  name: 'TeamWorkspaceCreateUpdate',
  components: { GenericCreateUpdatePage },
  data() {
    const isCreate = !this.$context.get('id')
    return {
      config: {
        url: WORKSPACES_URL,
        initial: {
          owners: [],
          asset_approvers: [],
          is_active: true,
          allow_operator_quick_run: false
        },
        fields: [
          [this.$t('Basic'), ['name', ...(isCreate ? ['slug', 'owners'] : [])]],
          [this.$t('OpsWorkspace.AssetPool'), ['asset_approvers']],
          [this.$t('OpsWorkspace.Settings'), ['allow_operator_quick_run']],
          [this.$t('Other'), ['is_active', 'comment']]
        ],
        fieldsMeta: {
          slug: {
            label: this.$t('OpsWorkspace.Slug'),
            helpText: this.$t('OpsWorkspace.SlugHelp'),
            el: { placeholder: 'prod-ops', maxlength: 64 }
          },
          owners: {
            type: 'resourceSelect',
            component: ResourceSelect,
            label: this.$t('OpsWorkspace.Owners'),
            helpText: this.$t('OpsWorkspace.OwnersHelp'),
            el: {
              value: [],
              url: USERS_URL,
              resourceName: this.$t('Users')
            }
          },
          asset_approvers: {
            type: 'resourceSelect',
            component: ResourceSelect,
            label: this.$t('OpsWorkspace.AssetApprovers'),
            helpText: this.$t('OpsWorkspace.AssetApproversHelp'),
            el: {
              value: [],
              url: USERS_URL,
              resourceName: this.$t('Users')
            }
          },
          allow_operator_quick_run: {
            type: 'switch',
            label: this.$t('OpsWorkspace.AllowOperatorQuickRun'),
            helpText: this.$t('OpsWorkspace.AllowOperatorQuickRunHelp')
          },
          is_active: {
            type: 'checkbox'
          }
        },
        afterGetFormValue: (value) => ({
          ...value,
          asset_approvers: relatedIds(value.asset_approvers),
          allow_operator_quick_run: Boolean(value.settings?.ops?.allow_operator_quick_run)
        }),
        cleanFormValue: (value) => buildWorkspacePayload(value, { create: isCreate }),
        createSuccessNextRoute: { name: 'TeamWorkspaceList' },
        updateSuccessNextRoute: { name: 'TeamWorkspaceList' }
      }
    }
  }
}
</script>
