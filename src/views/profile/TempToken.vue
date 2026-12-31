<template>
  <GenericListPage
    ref="GenericListTable"
    :header-actions="headerActions"
    :help-tip="helpMessage"
    :table-config="tableConfig"
  />
</template>

<script>
import { GenericListPage } from '@/layout/components'
import { SecretViewerFormatter } from '@/components/Table/TableFormatters'

export default {
  components: {
    GenericListPage
  },
  data() {
    const ajaxUrl = '/api/v1/authentication/temp-tokens/'
    return {
      helpMessage: this.$t('TempPasswordTip'),
      tableConfig: {
        hasSelection: true,
        url: ajaxUrl,
        columns: ['username', 'secret', 'date_expired', 'date_verified', 'is_valid', 'actions'],
        columnsMeta: {
          secret: {
            label: this.$t('TempToken'),
            formatter: SecretViewerFormatter,
            formatterArgs: { showActionsOnHover: false }
          },
          expire: {
            label: this.$t('Expired') + '( s )'
          },
          actions: {
            prop: '',
            formatterArgs: {
              hasUpdate: false,
              hasClone: false,
              hasDelete: false,
              extraActions: [
                {
                  name: 'Expired',
                  title: this.$t('Expire'),
                  can: ({ row }) =>
                    row['is_valid'] && this.$hasPerm('authentication.change_temptoken'),
                  type: 'danger',
                  callback: function ({ row }) {
                    this.$axios
                      .patch(`${ajaxUrl}${row.id}/expire/`)
                      .then((res) => {
                        this.reloadTable()
                        this.$message.success(this.$tc('UpdateSuccessMsg'))
                      })
                      .catch((error) => {
                        this.$message.error(this.$tc('UpdateErrorMsg' + ' ' + error))
                      })
                  }.bind(this)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasRightActions: true,
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasBulkDelete: false,
        hasCreate: false,
        extraActions: [
          {
            name: this.$t('Create'),
            title: this.$t('Create'),
            type: 'primary',
            icon: 'plus',
            can: this.$hasPerm('authentication.add_temptoken'),
            callback: function () {
              this.$axios
                .post(`/api/v1/authentication/temp-tokens/`)
                .then((res) => {
                  this.reloadTable()
                  this.$message.success(this.$tc('UpdateSuccessMsg'))
                })
                .catch((error) => {
                  this.$message.error(this.$tc('UpdateErrorMsg' + ' ' + error))
                })
            }.bind(this)
          }
        ]
      }
    }
  },
  methods: {
    reloadTable() {
      this.$refs.GenericListTable.reloadTable()
    }
  }
}
</script>

<style scoped></style>
