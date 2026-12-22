<template>
  <Dialog
    :visible="visible"
    :title="$t('OpsWorkspace.AddMember')"
    :show-cancel="false"
    :show-confirm="false"
    width="640px"
    @update:visible="$emit('update:visible', $event)"
  >
    <GenericCreateUpdateForm v-bind="form" :on-perform-success="onSuccess" />
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import { GenericCreateUpdateForm } from '@/layout/components'
import { getRoleOptions } from './roles'

const URL = '/api/v1/ops/workspace-members/'

function relatedId(value) {
  if (Array.isArray(value)) value = value[0]
  return value && typeof value === 'object' ? value.id || value.pk || null : value || null
}

// Adds a user or a user group of the workspace organization with a workspace role.
export default {
  name: 'WorkspaceMemberDialog',
  components: { Dialog, GenericCreateUpdateForm },
  props: {
    visible: { type: Boolean, default: false },
    workspace: { type: Object, required: true }
  },
  emits: ['update:visible', 'added'],
  data() {
    // User groups can only be listed with the user group view permission.
    const canSelectGroups = this.$hasPerm('users.view_usergroup')
    const roleOptions = getRoleOptions(this.$t)
    return {
      form: {
        url: URL,
        submitMethod: 'post',
        getUrl: () => URL,
        hasSaveContinue: false,
        hasReset: false,
        fields: [['', ['member_type', 'user', 'user_group', 'role']]],
        initial: { member_type: 'user', role: 'operator' },
        fieldsMeta: {
          member_type: {
            label: this.$t('Type'),
            type: 'radio-group',
            hidden: () => !canSelectGroups,
            options: [
              { label: this.$t('User'), value: 'user' },
              { label: this.$t('UserGroup'), value: 'user_group' }
            ]
          },
          user: {
            hidden: (form) => form.member_type !== 'user',
            rules: [{ required: true, message: this.$t('OpsWorkspace.SelectMember') }],
            el: {
              multiple: false,
              ajax: {
                // Regular users can search users by name; the backend checks organization membership.
                url: '/api/v1/users/users/suggestions/',
                transformOption: (item) => ({
                  label: `${item.name}(${item.username})`,
                  value: item.id
                })
              }
            }
          },
          user_group: {
            hidden: (form) => form.member_type !== 'user_group',
            rules: [{ required: true, message: this.$t('OpsWorkspace.SelectMember') }],
            el: {
              multiple: false,
              ajax: {
                url: '/api/v1/users/groups/?fields_size=mini',
                transformOption: (item) => ({ label: item.name, value: item.id })
              }
            }
          },
          role: {
            type: 'radio-group',
            options: roleOptions,
            helpText: (value) => roleOptions.find((option) => option.value === value)?.tip || ''
          }
        },
        cleanFormValue: (value) => {
          const isUser = value.member_type !== 'user_group'
          return {
            workspace: this.workspace.id,
            role: value.role?.value || value.role,
            user: isUser ? relatedId(value.user) : null,
            user_group: isUser ? null : relatedId(value.user_group)
          }
        }
      }
    }
  },
  methods: {
    onSuccess() {
      this.$message.success(this.$t('CreateSuccessMsg'))
      this.$emit('update:visible', false)
      this.$emit('added')
    }
  }
}
</script>
