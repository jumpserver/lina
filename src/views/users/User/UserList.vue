<template>
  <div>
    <GenericListPage
      ref="GenericListPage"
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :quick-filters="quickFilters"
      :table-config="tableConfig"
    />
    <GenericUpdateFormDialog
      v-if="updateSelectedDialogSetting.visible"
      v-model:visible="updateSelectedDialogSetting.visible"
      :form-setting="updateSelectedDialogSetting.formSetting"
      :selected-rows="updateSelectedDialogSetting.selectedRows"
      :target-resource-setting="updateSelectedDialogSetting.targetResourceSetting"
      @update="handleDialogUpdate"
    />
    <InviteUsersDialog :setting="InviteDialogSetting" @close="handleInviteDialogClose" />
  </div>
</template>

<script lang="jsx">
import MFAMethodSelect from '@/components/Form/FormFields/MFAMethodSelect.vue'
import { createSourceIdCache } from '@/api/common'
import AmountFormatter from '@/components/Table/TableFormatters/AmountFormatter.vue'
import DetailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import StatusIcon from '@/components/Table/TableFormatters/StatusIcon.vue'
import { choiceIcon, choiceLogo, mfaLevelIcons } from '@/components/Table/TagSearch/fieldIcon'
import { ResourceSelect } from '@/components/Form/FormFields'
import { GenericListPage, GenericUpdateFormDialog } from '@/layout/components'
import { getDayFuture } from '@/utils/common/time'
import { mapGetters } from 'vuex'
import { MFASystemSetting } from '../const'
import InviteUsersDialog from './components/InviteUsersDialog'
export default {
  components: {
    InviteUsersDialog,
    GenericListPage,
    GenericUpdateFormDialog
  },
  data() {
    const vm = this
    const mfaLevel = {
      showText: true,
      faChoices: mfaLevelIcons,
      classChoices: { 0: 'is-muted', 1: 'text-primary', 2: 'text-primary' },
      choiceLabels: {
        0: this.$t('OverviewMFADisabled'),
        1: this.$t('Enable'),
        2: this.$t('MFALevelEnforced')
      }
    }
    const canEditUser = (row) => vm.currentUserIsSuperAdmin || row.is_superuser === false
    const canBulkUpdate = ({ selectedRows }) =>
      selectedRows.length > 0 && vm.$hasPerm('users.change_user')
    const guardBulkAction = (action, callback) => (context) => {
      const blocked = context.selectedRows.filter((row) => !canEditUser(row))
      if (!blocked.length) return callback(context)

      const users = blocked
        .filter((row) => row.is_superuser)
        .map((row) => `${row.name} (${row.username})`)
        .join(', ')
      const message = users
        ? vm.$t('SystemAdminsInSelection', { users, action: vm.$t(action) })
        : vm.$t('NoPermission')
      vm.$message.error(message)
    }
    const hasDelete = () => {
      return vm.$hasPerm('users.delete_user')
    }
    const hasRemove = () => {
      if (!vm.publicSettings['XPACK_LICENSE_IS_VALID']) {
        return false
      }
      return !vm.currentOrgIsRoot
    }
    return {
      createDrawer: () => import('./UserCreateUpdate.vue'),
      detailDrawer: () => import('./UserDetail/index.vue'),
      quickFilters: [
        {
          label: this.$t('QuickFilter'),
          options: [
            {
              label: this.$t('Invalid'),
              help: this.$t('QuickFilterHelp.UserInvalid'),
              filter: {
                is_valid: false
              }
            },
            {
              label: this.$t('Disabled'),
              help: this.$t('QuickFilterHelp.UserDisabled'),
              conflicts: { is_valid: true },
              filter: {
                is_active: false
              }
            },
            {
              label: this.$t('DetailHeading.Expired'),
              help: this.$t('QuickFilterHelp.UserExpired'),
              conflicts: { is_valid: true },
              filter: {
                is_expired: true
              }
            },
            {
              label: this.$t('DetailHeading.NeverLoggedIn'),
              help: this.$t('QuickFilterHelp.UserNeverLoggedIn'),
              filter: {
                is_never_login: true
              }
            }
          ]
        },
        {
          label: this.$t('Auth'),
          options: [
            {
              label: this.$t('PasswordExpired'),
              help: this.$t('QuickFilterHelp.UserPasswordExpired'),
              filter: {
                is_password_expired: true
              }
            },
            {
              label: this.$t('NoMFA'),
              help: this.$t('QuickFilterHelp.UserNoMfa'),
              filter: {
                mfa_level: 0
              }
            },
            {
              label: this.$t('LoginBlocked'),
              help: this.$t('QuickFilterHelp.UserLoginBlocked'),
              filter: {
                is_login_blocked: true
              }
            }
          ]
        },
        {
          label: this.$t('NotLoggedInForMoreThan'),
          options: [30, 60, 90, 180].map((days) => ({
            label: `${days} ${this.$t('Days')}`,
            help: this.$t('QuickFilterHelp.UserInactive', { days }),
            filter: { is_long_time_no_login: true, no_login_days: days }
          }))
        }
      ],
      tableConfig: {
        url: '/api/v1/users/users/',
        permissions: {
          resource: 'user'
        },
        columnsExclude: [
          'password',
          'password_strategy',
          'public_key',
          'mfa_force_enabled',
          'is_service_account',
          'avatar_url'
        ],
        columnsShow: {
          min: ['name', 'username', 'actions'],
          default: ['name', 'username', 'email', 'groups', 'is_valid', 'actions']
        },
        columnsMeta: {
          name: {
            formatter: DetailFormatter,
            formatterArgs: {
              routeQuery: {
                tab: 'Basic'
              },
              getRoute: ({ row }) => {
                return {
                  name: 'UserDetail',
                  params: {
                    id: row.id
                  }
                }
              }
            }
          },
          mfa_level: {
            minWidth: '130px',
            formatterArgs: mfaLevel,
            formatter: (row) => {
              const policy = this.publicSettings.SECURITY_MFA_AUTH
              const allUsers = policy === MFASystemSetting.allUsers
              const admins =
                policy === MFASystemSetting.onlyAdminUsers && (row.is_superuser || row.is_org_admin)
              const level = allUsers || admins ? 2 : (row.mfa_level?.value ?? row.mfa_level)
              const icon = mfaLevel.faChoices[level]
              if (!icon) return row.mfa_level?.label || '-'
              const reason = allUsers
                ? this.$t('MFAAllUsers')
                : admins
                  ? this.$t('MFAOnlyAdminUsers')
                  : ''
              return (
                <span class="user-list-choice" v-button-tooltip={reason}>
                  <StatusIcon icon={icon} class={mfaLevel.classChoices[level]} aria-hidden="true" />
                  {mfaLevel.choiceLabels[level]}
                </span>
              )
            }
          },
          allowed_mfa_types: {
            showOverflowTooltip: true,
            formatter: ({ allowed_mfa_types: methods }) => {
              if (!Array.isArray(methods)) return '-'
              if (!methods.length) return this.$t('MFAFollowSystem')
              return methods
                .map(
                  (method) =>
                    method?.label ||
                    this.mfaMethodLabels.get(method?.value ?? method) ||
                    this.$t('Unknown')
                )
                .join(', ')
            }
          },
          source: {
            minWidth: '120px',
            collapsible: false,
            formatter: (row) => {
              const value = typeof row.source === 'object' ? row.source?.value : row.source
              if (!value || value === '-') return row.source?.label || '-'
              const field = { value: 'source' }
              const logo = choiceLogo(field, value)
              return (
                <span class="user-list-choice">
                  {logo ? (
                    <img src={logo} alt="" width="14" height="14" />
                  ) : (
                    <StatusIcon
                      icon={choiceIcon(field, value)}
                      class="is-muted"
                      aria-hidden="true"
                    />
                  )}
                  {row.source?.label || value}
                </span>
              )
            }
          },
          email: {
            minWidth: '220px',
            shrinkToFit: true,
            showOverflowTooltip: true
          },
          wecom_id: {
            width: '120px'
          },
          username: {
            shrinkToFit: true,
            showOverflowTooltip: true,
            formatter: (row) => {
              return row['username'].replace(' ', '*')
            }
          },
          groups: {
            formatter: AmountFormatter,
            formatterArgs: {
              routeQuery: {
                tab: 'UserDetail'
              }
            }
          },
          system_roles: {
            formatter: (row) => {
              return row['system_roles'].map((item) => item['display_name']).join(', ') || '-'
            },
            filters: [],
            columnKey: 'system_roles'
          },
          org_roles: {
            formatter: (row) => {
              return row['org_roles'].map((item) => item['display_name']).join(', ') || '-'
            },
            filters: [],
            columnKey: 'org_roles',
            has: () => {
              return this.$store.getters.hasValidLicense && !this.currentOrgIsRoot
            }
          },
          orgs_roles: {
            columnKey: 'orgs_roles',
            has: () => {
              return this.$store.getters.currentOrgIsRoot
            },
            formatter: AmountFormatter,
            filters: [],
            formatterArgs: {
              getItem(item) {
                return item.key + ': ' + item.value.join(', ')
              }
            }
          },
          phone: {
            width: '120px',
            formatter: (row) => {
              const phoneObj = row.phone
              return phoneObj?.phone ? (
                <div>
                  {phoneObj?.code}
                  {phoneObj?.phone}
                </div>
              ) : (
                ''
              )
            }
          },
          login_blocked: {
            width: '120px',
            formatterArgs: {
              showFalse: false
            }
          },
          is_first_login: {
            formatterArgs: {
              showFalse: false
            }
          },
          can_public_key_auth: {
            width: '230px',
            formatterArgs: {
              showFalse: false
            }
          },
          date_password_last_updated: {
            width: '230px'
          },
          need_update_password: {
            width: '200px',
            formatterArgs: {
              showFalse: false
            }
          },
          is_expired: {
            formatterArgs: {
              showFalse: false
            }
          },
          actions: {
            width: '96px',
            formatterArgs: {
              hasDelete: hasDelete,
              canUpdate: ({ row }) => this.$hasPerm('users.change_user') && canEditUser(row),
              extraActions: [
                {
                  title: this.$t('Remove'),
                  name: 'remove',
                  type: 'warning',
                  has: hasRemove,
                  can: vm.$hasPerm('users.remove_user'),
                  callback: this.removeUserFromOrg
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasLabelSearch: true,
        hasBulkDelete: hasDelete,
        canCreate: this.$hasPerm('users.add_user'),
        extraActions: [
          {
            name: this.$t('InviteUser'),
            title: this.$t('InviteUser'),
            has: () => {
              return !this.currentOrgIsRoot && this.publicSettings.XPACK_LICENSE_IS_VALID
            },
            can: () => vm.$hasPerm('users.invite_user'),
            callback: () => {
              this.InviteDialogSetting.InviteDialogVisible = true
            }
          }
          // {
          // name: this.$t('Roles'),
          // title: this.$t('Roles'),
          // has: () => {
          // return this.publicSettings.XPACK_LICENSE_IS_VALID &&
          // this.$hasPerm(['rbac.view_orgrole | rbac.view_systemrole'],)
          // },
          // callback: () => {
          // this.$router.push({ name: 'RoleList' })
          // }
          // }
        ],
        hasBulkUpdate: true,
        canBulkUpdate,
        handleBulkUpdate: guardBulkAction('UpdateSelected', ({ selectedRows }) => {
          vm.updateSelectedDialogSetting.selectedRows = selectedRows
          vm.updateSelectedDialogSetting.visible = true
        }),
        extraMoreActions: [
          {
            title: this.$t('RemoveSelected'),
            name: 'RemoveSelected',
            has: hasRemove,
            icon: 'action-remove',
            can: ({ selectedRows }) => selectedRows.length > 0 && vm.$hasPerm('users.remove_user'),
            callback: guardBulkAction('RemoveSelected', this.bulkRemoveCallback)
          },
          {
            name: 'BatchDisable',
            title: this.$t('DisableSelected'),
            icon: 'action-disable',
            can: canBulkUpdate,
            callback: guardBulkAction('DisableSelected', ({ selectedRows, reloadTable }) =>
              vm.bulkActionCallback(selectedRows, reloadTable, 'disable')
            )
          },
          {
            name: 'BatchActivate',
            title: this.$t('ActivateSelected'),
            icon: 'action-activate',
            can: canBulkUpdate,
            callback: guardBulkAction('ActivateSelected', ({ selectedRows, reloadTable }) =>
              vm.bulkActionCallback(selectedRows, reloadTable, 'activate')
            )
          }
        ]
      },
      updateSelectedDialogSetting: {
        selectedRows: [],
        visible: false,
        targetResourceSetting: {
          canSelect: canEditUser,
          label: this.$t('User'),
          url: '/api/v1/users/users/?fields_size=mini',
          resourceName: this.$t('Users')
        },
        formSetting: {
          initial: {
            allowed_mfa_types: [],
            date_expired: getDayFuture(36500, new Date()).toISOString()
          },
          fields: ['groups', 'allowed_mfa_types', 'date_expired', 'comment'],
          hasSaveContinue: false,
          url: '/api/v1/users/users/',
          fieldsMeta: {
            groups: {
              type: 'resourceSelect',
              component: ResourceSelect,
              label: this.$t('UserGroups'),
              el: {
                disabled: vm.$store.getters.currentOrgIsRoot,
                url: '/api/v1/users/groups/?fields_size=mini&order=name',
                resourceName: this.$t('UserGroups'),
                value: []
              }
            },
            allowed_mfa_types: { component: MFAMethodSelect, type: 'mfa-method-select' },
            date_expired: {
              label: this.$t('DateExpired'),
              hidden: () => false
            },
            comment: {
              label: this.$t('Comment'),
              hidden: () => false
            }
          }
        }
      },
      InviteDialogSetting: {
        InviteDialogVisible: false
      }
    }
  },
  computed: {
    ...mapGetters([
      'currentOrgIsRoot',
      'currentUser',
      'publicSettings',
      'device',
      'currentOrgIsDefault',
      'currentUserIsSuperAdmin'
    ]),
    mfaMethodLabels() {
      const methods = this.publicSettings.MFA_METHODS_STATUS || []
      return new Map(methods.map(({ value, label }) => [value, label]))
    }
  },
  methods: {
    removeUserFromOrg({ row, reload }) {
      this.$confirm(this.$t('RemoveWarningMsg') + ' ' + row.name + ' ?', this.$tc('Info'), {
        type: 'warning'
      })
        .then(() => {
          const url = `/api/v1/users/users/${row.id}/remove/`
          this.$axios.post(url).then(() => {
            reload()
            this.$message.success(this.$tc('RemoveSuccessMsg'))
          })
        })
        .catch(() => {})
    },
    async bulkRemoveCallback({ selectedRows, reloadTable }) {
      const ids = selectedRows.map((v) => {
        return v.id
      })
      const data = await createSourceIdCache(ids)
      const url = `${this.tableConfig.url}remove/?spm=` + data.spm
      this.$axios.post(url).then(() => {
        reloadTable()
        this.$message.success(this.$tc('RemoveSuccessMsg'))
      })
    },
    reloadTable() {
      this.$refs.GenericListPage.reloadTable()
    },
    bulkActionCallback(selectedRows, reloadTable, actionType) {
      const msgs = {
        disable: 'DisableSuccessMsg',
        activate: 'ActivateSuccessMsg',
        remove: 'RemoveSuccessMsg',
        delete: 'DeleteSuccessMsg'
      }
      const vm = this
      const url = '/api/v1/users/users/'
      const data = selectedRows.map((row) => {
        return {
          id: row.id,
          is_active: actionType === 'activate'
        }
      })
      if (data.length === 0) return
      this.$axios.patch(url, data).then(() => {
        reloadTable()
        vm.$message.success(vm.$t(msgs[actionType]))
      })
    },
    handleInviteDialogClose() {
      this.InviteDialogSetting.InviteDialogVisible = false
      this.reloadTable()
    },
    handleDialogUpdate() {
      this.updateSelectedDialogSetting.visible = false

      // 此处必须显示重新赋值才能在更新用户时使得 Groups 数据重新刷新
      this.tableConfig.columnsMeta.groups = {
        formatter: AmountFormatter,
        formatterArgs: {
          routeQuery: {
            tab: 'UserDetail'
          }
        }
      }
      this.reloadTable()
    }
  }
}
</script>

<style>
.user-list-choice {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  vertical-align: middle;
}

.user-list-choice img {
  flex: none;
  object-fit: contain;
}
</style>
