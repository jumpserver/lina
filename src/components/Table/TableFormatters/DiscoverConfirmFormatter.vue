<template>
  <span class="conform-td">
    <span v-if="iValue === statusMap.pending">
      <el-dropdown trigger="click" popper-class="action-dropdown" @command="handleRisk">
        <el-button
          v-button-tooltip="$t('Actions')"
          :aria-label="$t('Actions')"
          class="table-action-btn confirm action"
          size="small"
        >
          <svg-icon icon-class="tree-check" />
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="item of iActions"
              :key="item.name"
              :class="item.class"
              :divided="item.divided"
              :command="item.name"
              :disabled="item.disabled"
            >
              {{ item.label }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button
        v-button-tooltip="$tc('Ignore')"
        :disabled="!$hasPerm('accounts.change_accountrisk')"
        :aria-label="$tc('Ignore')"
        class="table-action-btn ignore action"
        size="small"
        @click="handleRisk('ignore')"
      >
        <svg-icon icon-class="action-skip" />
      </el-button>
    </span>
    <el-tooltip v-else :content="iLabel">
      <StatusIcon
        v-if="iValue === statusMap.confirmed"
        standalone
        icon="tree-check"
        class="color-primary"
      />
      <StatusIcon v-else standalone icon="action-skip" />
    </el-tooltip>
    <ProcessingDialog :visible="processing" />
  </span>
</template>

<script>
import BaseFormatter from './base.vue'
import { prepareActionMenu } from '../actionMenu'
import StatusIcon from './StatusIcon.vue'
import ProcessingDialog from '@/components/Dialog/ProcessingDialog.vue'

const statusMap = {
  pending: '0',
  confirmed: '1',
  ignored: '2'
}
export default {
  name: 'ConfirmOrIgnoreFormatter',
  components: { ProcessingDialog, StatusIcon },
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          confirm: ({ row, cellValue }) => {},
          ignore: ({ row, cellValue }) => {},
          remove: ({ row, cellValue }) => {}
        }
      }
    }
  },
  data() {
    return {
      formatterArgs: Object.assign({}, this.formatterArgsDefault, this.col.formatterArgs),
      processing: false,
      statusMap: statusMap
    }
  },
  computed: {
    iValue() {
      if (this.cellValueIsLabelChoice()) {
        return this.cellValue.value
      } else {
        return this.cellValue
      }
    },
    iLabel() {
      if (this.cellValueIsLabelChoice()) {
        return this.cellValue.label
      } else {
        return this.cellValue
      }
    },
    iActions() {
      return prepareActionMenu(this.getActions())
    }
  },
  methods: {
    handleRemove() {
      this.formatterArgs.remove({ row: this.row, cellValue: this.cellValue })
    },
    handleRisk(cmd) {
      const data = {
        asset: this.row.asset.id,
        username: this.row.username,
        action: cmd,
        risk: ''
      }
      this.processing = true
      this.$axios
        .post(`/api/v1/accounts/account-risks/handle/`, data)
        .then(() => {
          if (cmd === 'add_account' || cmd === 'change_password_add') {
            this.row.present = true
          }
          if (cmd === 'ignore') {
            this.row.status = { value: statusMap.ignored }
          }
          if (cmd === 'delete_remote') {
            this.row.remote_present = false
          }
          this.row.status = { value: statusMap.confirmed }
        })
        .finally(() => {
          setTimeout(() => {
            this.processing = false
          }, 500)
        })
    },
    getActions() {
      const actions = [
        // {
        //   name: 'disable_account',
        //   label: this.$t('Disable remote account'),
        //   has: this.row.remote_present
        // },
        {
          name: 'delete_remote',
          label: this.$t('DeleteRemoteAccount'),
          has: this.row.remote_present,
          disabled:
            this.$store.getters.currentOrgIsRoot ||
            !this.$hasPerm('accounts.remove_account') ||
            !this.$hasPerm('accounts.change_accountrisk')
        },
        {
          name: 'add_account',
          label: this.$t('AddAccount'),
          has: !this.row.present,
          disabled:
            this.$store.getters.currentOrgIsRoot ||
            !this.$hasPerm('accounts.add_account') ||
            !this.$hasPerm('accounts.change_accountrisk')
        },
        {
          name: 'change_password_add',
          label: this.$t('AddAccountAfterChangingPassword'),
          has: !this.row.present,
          disabled:
            this.$store.getters.currentOrgIsRoot ||
            !this.$hasPerm('accounts.add_account') ||
            !this.$hasPerm('accounts.push_account') ||
            !this.$hasPerm('accounts.change_accountrisk')
        }
      ]
      return actions.filter((action) => {
        return action.has
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.action.ignore {
  margin-left: 2px;
}
</style>
