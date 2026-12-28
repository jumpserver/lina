<template>
  <span>
    <span
      v-if="iValue === '0'"
      class="risk-handler"
      :class="{ 'risk-handler--labeled': showLabels }"
    >
      <el-dropdown
        :disabled="rows?.length === 0"
        trigger="click"
        popper-class="action-dropdown"
        @command="handleDropdown"
        @visible-change="handleVisibleChange"
      >
        <el-button
          v-button-tooltip="!showLabels && $t('Actions')"
          :aria-label="$t('Actions')"
          :disabled="rows?.length === 0"
          class="confirm action"
          size="small"
          :type="showLabels ? 'primary' : ''"
        >
          <svg-icon
            icon-class="tree-check"
            class="action-leading-icon"
            :class="{ 'action-leading-icon--compact': !showLabels }"
          />
          <span v-if="showLabels">{{ $t('Actions') }}</span>
          <svg-icon v-if="showLabels" icon-class="tree-chevron" class="dropdown-indicator" />
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="item of actions"
              :key="item.name"
              :command="item.name"
              :disabled="item.disabled"
            >
              {{ item.label }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button
        v-button-tooltip="$tc('IgnoreAlert')"
        class="ignore action"
        :aria-label="$tc('IgnoreAlert')"
        size="small"
        :disabled="rows?.length === 0 || !$hasPerm('accounts.change_accountrisk')"
        @click="handleDropdown('ignore')"
      >
        <svg-icon icon-class="action-disable" />
        <span v-if="showLabels">{{ $t('Ignore') }}</span>
      </el-button>
    </span>
    <el-button
      v-else
      class="platform-status"
      v-button-tooltip="iLabel"
      size="small"
      link
      :aria-label="iLabel"
      @click="showDetail"
    >
      <span class="detail-icon">
        <svg-icon v-if="iValue === '1'" icon-class="action-activate" class="color-primary" />
        <svg-icon v-else icon-class="action-disable" />
      </span>
    </el-button>
    <ReviewDraw
      v-model:visible="reviewDrawer"
      :row="row"
      :rows="rows"
      :show-buttons="reviewButtons"
      @handle="handleDrawerEvent"
    />
    <ProcessingDialog :visible="processing" />
  </span>
</template>
<script>
import ProcessingDialog from '@/components/Dialog/ProcessingDialog.vue'
import BaseFormatter from '@/components/Table/TableFormatters/base.vue'
import { sleep } from '@/utils/common/time'
import ReviewDraw from '@/views/accounts/RiskDetect/RiskHandlerFormatter/ReviewDrawer.vue'
import { riskActions } from './const'
import * as _ from 'lodash-es'

export default {
  name: 'RiskSummaryFormatter',
  components: { ProcessingDialog, ReviewDraw },
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default: () => ({})
    },
    rows: {
      type: Array,
      default: null
    },
    showLabels: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      processing: false,
      reviewDrawer: false,
      reviewButtons: true,
      showViewSecretDialog: false,
      account: {},
      secretUrl: '',
      actions: [],
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    iActions() {
      return this.getActions()
    },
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
    }
  },
  watch: {
    rows() {
      this.actions = []
    }
  },
  methods: {
    async handleDrawerEvent(payload) {
      const action = payload.action
      delete payload.action
      await this.handleCommon(action, payload)
      this.reviewDrawer = false
    },
    showDetail() {
      this.reviewDrawer = true
    },
    showReview() {
      if (this.rows ? !this.rows.length : !this.row.id) {
        return this.$message.warning(this.$t('PleaseSelectTheDataYouWantToCheck'))
      }
      this.reviewDrawer = true
    },
    async handleCommon(cmd, payload) {
      const rows = this.rows ?? [this.row]
      if (!rows.length) {
        return this.$message.warning(this.$t('PleaseSelectTheDataYouWantToCheck'))
      }
      const action = riskActions.find((item) => item.name === cmd)
      if (!action || (await this.checkDisabled(action))) {
        this.$message.error(this.$t('BadRoleErrorMsg'))
        return
      }
      this.processing = true
      for (const row of rows) {
        const data = {
          username: row.username,
          asset: row.asset.id,
          risk: row.risk.value,
          action: cmd,
          ...payload
        }
        const previousStatus = row.status
        row.status = { value: '3', label: this.$t('Processing') }
        let risk = {}
        try {
          risk = await this.$axios.post(`/api/v1/accounts/account-risks/handle/`, data)
        } catch (e) {
          row.status = previousStatus
          this.$emit('processDone', { row })
          // Cancelling secondary authentication must stop the whole batch.
          if (e.response?.status === 412) break
          continue
        }
        await sleep(100)
        if (risk.status) {
          Object.assign(row, risk)
        } else {
          if (cmd !== 'ignore') {
            row.status = { value: '1', label: this.$t('Confirmed') }
          } else {
            row.status = { value: '2', label: this.$t('Ignored') }
          }
        }
        this.$emit('processDone', { row })
      }
      setTimeout(() => {
        this.processing = false
      }, 500)
    },
    handleDropdown(cmd) {
      if (cmd === 'review') {
        this.showReview()
      } else {
        this.handleCommon(cmd)
      }
    },
    async checkDisabled(action) {
      let disabled = action.disabled === undefined ? false : action.disabled
      if (typeof disabled === 'function') {
        disabled = await action.disabled.call(this)
      }
      return disabled
    },
    async handleVisibleChange(visible) {
      if (!visible) {
        return false
      }
      if (this.actions.length === 0) {
        const rows = this.rows
        const actions = await this.getActions()
        if (this.rows !== rows) return false
        this.actions = actions
      }
      return this.actions.length > 0
    },
    async checkHas(action) {
      const has = action.has === undefined ? false : action.has
      if (typeof has === 'function') {
        return await action.has.call(this)
      }
      if (Array.isArray(has)) {
        return has.includes(this.row.risk.value) || action.name === 'review'
      }
      return false
    },
    async getActions() {
      const actions = _.cloneDeep(riskActions)
      const filteredActions = []
      for (const action of actions) {
        action.disabled =
          (await this.checkDisabled(action)) ||
          (action.name !== 'review' && this.$store.getters.currentOrgIsRoot)
        const has = await this.checkHas(action)
        if (has) {
          filteredActions.push(action)
        }
      }
      return filteredActions
    }
  }
}
</script>

<style lang="scss" scoped>
.risk-handler {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.action-leading-icon--compact {
  font-size: 14px;
}

.action.el-button--small {
  cursor: pointer;
  padding: 1px 4px;

  &.confirm {
    .svg-icon {
      color: var(--color-primary);
    }
  }

  &.remove {
    .svg-icon {
      color: var(--color-danger);
    }
  }
}

.risk-handler--labeled {
  gap: 8px;

  .action.el-button--small {
    min-width: 72px;
    min-height: 30px;
    height: 30px;
    padding: 8px 12px;
    border-radius: 2px;
    font-size: 12px;
    font-weight: 400;
    line-height: 1;

    &.confirm {
      .svg-icon {
        color: var(--el-color-white);
      }

      .action-leading-icon {
        margin-right: 6px;
      }

      .dropdown-indicator {
        margin-left: 6px;
        font-size: 8px;
        transform: rotate(90deg);
      }
    }
  }
}

.detail-icon {
  margin-right: 3px;

  .svg-icon {
    font-size: 14px;
  }
}

.draw-body {
  padding: 20px;
  font-size: 13px;
}
</style>
