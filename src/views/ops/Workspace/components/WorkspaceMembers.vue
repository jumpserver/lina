<template>
  <div>
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <WorkspaceMemberDialog
      v-if="showAddDialog"
      v-model:visible="showAddDialog"
      :workspace="workspace"
      @added="onChanged"
    />
  </div>
</template>

<script lang="jsx">
import GenericListTable from '@/layout/components/GenericListTable'
import { getRoleOptions } from './roles'
import WorkspaceMemberDialog from './WorkspaceMemberDialog.vue'

// Members of a team workspace. Owners (and organization administrators) manage them.
export default {
  name: 'WorkspaceMembers',
  components: { GenericListTable, WorkspaceMemberDialog },
  props: {
    workspace: { type: Object, required: true },
    canManage: { type: Boolean, default: false }
  },
  emits: ['updated'],
  data() {
    const vm = this
    const roleOptions = getRoleOptions(this.$t)
    return {
      showAddDialog: false,
      tableConfig: {
        url: `/api/v1/workspaces/members/?workspace=${this.workspace.id}`,
        permissions: { app: 'workspaces', resource: 'workspacemember' },
        columns: ['member', 'role', 'created_by', 'date_created', 'actions'],
        columnsShow: {
          min: ['member', 'role', 'actions'],
          default: ['member', 'role', 'created_by', 'date_created', 'actions']
        },
        columnsMeta: {
          member: {
            label: this.$t('OpsWorkspace.Member'),
            minWidth: '200px',
            formatter: (row) => {
              if (row.user) {
                return (
                  <span>
                    <svg-icon icon-class="nav-user" /> {row.user.name}({row.user.username})
                  </span>
                )
              }
              return (
                <span>
                  <svg-icon icon-class="nav-user-group" /> {row.user_group?.name}
                </span>
              )
            }
          },
          role: {
            width: '180px',
            formatter: (row) => {
              if (!vm.canManage) return <span>{row.role?.label}</span>
              return (
                <el-select
                  modelValue={row.role?.value}
                  size="small"
                  style="width: 140px"
                  aria-label={vm.$t('Role')}
                  onChange={(value) => vm.updateRole(row, value)}
                >
                  {roleOptions.map((option) => (
                    <el-option key={option.value} label={option.label} value={option.value} />
                  ))}
                </el-select>
              )
            }
          },
          actions: {
            formatterArgs: {
              hasUpdate: false,
              hasClone: false,
              hasDelete: this.canManage,
              canDelete: this.canManage,
              afterDelete: () => vm.$emit('updated')
            }
          }
        }
      },
      headerActions: {
        hasCreate: this.canManage,
        // Member permissions are not RBAC permissions: the workspace role decides.
        canCreate: this.canManage,
        createTitle: this.$t('OpsWorkspace.AddMember'),
        onCreate: () => {
          vm.showAddDialog = true
        },
        hasBulkDelete: false,
        hasMoreActions: false,
        hasImport: false,
        hasExport: false
      }
    }
  },
  methods: {
    reloadTable() {
      this.$refs.list?.reloadTable?.()
    },
    onChanged() {
      this.reloadTable()
      this.$emit('updated')
    },
    async updateRole(row, role) {
      try {
        await this.$axios.patch(`/api/v1/workspaces/members/${row.id}/`, { role })
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } finally {
        // Reload on failure too, so the select shows the saved role again.
        this.onChanged()
      }
    }
  }
}
</script>
