<template>
  <span class="risk-handler" :class="{ 'risk-handler--labeled': showLabels }">
    <template v-if="iValue === '0'">
      <el-button
        v-button-tooltip="!showLabels && $t('Ignore')"
        class="ignore action"
        :class="{ 'table-action-btn is-neutral-action': !showLabels }"
        :aria-label="$t('Ignore')"
        :aria-busy="ignoring || undefined"
        size="small"
        :disabled="disabled || loadingMenu || !$hasPerm('accounts.change_accountrisk')"
        @click="handleCommon('ignore')"
      >
        <span v-if="ignoring" class="action-spinner" aria-hidden="true" />
        <svg-icon v-else icon-class="action-skip" />
        <span v-if="showLabels">{{ $t('Ignore') }}</span>
      </el-button>
      <el-dropdown
        ref="moreDropdown"
        v-bind="rowActionMenuProps"
        :disabled="disabled"
        :persistent="false"
        :trigger="[]"
        :trigger-keys="[]"
        :show-timeout="0"
        class="table-action-dropdown"
        max-height="60vh"
        popper-class="action-dropdown table-row-action-dropdown"
        @command="handleDropdown"
      >
        <el-button
          v-button-tooltip="!showLabels && $t('More')"
          :aria-label="showLabels ? $t('Actions') : $t('More')"
          :aria-busy="morePending || undefined"
          :aria-disabled="loadingMenu || undefined"
          :disabled="disabled"
          class="confirm action"
          :class="{ 'table-action-btn more-action': !showLabels }"
          size="small"
          :type="showLabels ? 'primary' : ''"
          @click="toggleMenu"
          @keydown.down.prevent="toggleMenu"
          @keydown.esc="closeMenu"
          @blur="menuRequest = null"
        >
          <span v-if="morePending" class="action-spinner" aria-hidden="true" />
          <svg-icon v-else :icon-class="showLabels ? 'tree-check' : 'action-more'" />
          <span v-if="showLabels">{{ $t('Actions') }}</span>
          <svg-icon v-if="showLabels" icon-class="tree-chevron" class="dropdown-indicator" />
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="item in actions"
              :key="item.name"
              :class="item.class"
              :divided="item.divided"
              :command="item.name"
              :disabled="item.disabled"
            >
              <div class="dropdown-item__content">
                <span class="pre-icon"><svg-icon :icon-class="item.icon" /></span>
                <span class="dropdown-item__label">{{ item.label }}</span>
              </div>
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </template>
    <el-button
      v-else-if="iValue !== '3'"
      class="table-action-btn risk-detail"
      v-button-tooltip="$t('Detail')"
      size="small"
      :aria-label="$t('Detail')"
      :disabled="!!pendingAction"
      @click="reviewDrawer = true"
    >
      <svg-icon icon-class="action-view" />
    </el-button>
    <ReviewDraw
      v-model:visible="reviewDrawer"
      :row="row"
      :rows="reviewRows"
      :show-buttons="$hasPerm('accounts.change_accountrisk')"
      :pending-action="pendingAction"
      @handle="handleDrawerEvent"
    />
  </span>
</template>

<script>
import BaseFormatter from '@/components/Table/TableFormatters/base.vue'
import * as actionMenu from '@/components/Table/actionMenu'
import ReviewDraw from './ReviewDrawerHost.vue'
import { riskActions } from './const'

// Drop cached results with the list rows when the table refreshes.
const accountExists = new WeakMap()

export default {
  name: 'RiskSummaryFormatter',
  components: { ReviewDraw },
  extends: BaseFormatter,
  props: {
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
      rowActionMenuProps: actionMenu.rowActionMenuProps,
      pendingAction: '',
      actions: [],
      menuRequest: null,
      reviewDrawer: false,
      reviewRows: null
    }
  },
  computed: {
    iValue() {
      const status = this.row.status ?? this.cellValue
      return status?.value ?? status
    },
    disabled() {
      return !!this.pendingAction || this.rows?.length === 0
    },
    loadingMenu() {
      return !!this.menuRequest
    },
    ignoring() {
      return !this.reviewDrawer && this.pendingAction === 'ignore'
    },
    morePending() {
      return this.loadingMenu || (!this.reviewDrawer && !!this.pendingAction && !this.ignoring)
    }
  },
  methods: {
    async toggleMenu(event) {
      if (this.disabled || this.loadingMenu) return
      const button = event.currentTarget
      if (button.getAttribute('aria-expanded') === 'true') {
        this.$refs.moreDropdown.handleClose()
        return
      }
      // Wait for any account checks before showing the menu, even when only review is available.
      button.focus({ preventScroll: true })
      const { row, rows } = this
      const request = Symbol()
      this.menuRequest = request
      try {
        const candidates = riskActions.filter(
          ({ has }) => has === true || (Array.isArray(has) && has.includes(row.risk.value))
        )
        let managed
        if (
          this.$hasPerm('accounts.view_account') &&
          candidates.some((item) => item.requiresAccount !== undefined)
        ) {
          managed = true
          for (const risk of rows ?? [row]) {
            if (!accountExists.has(risk)) {
              const accounts = await this.$axios.get('/api/v1/accounts/accounts/', {
                params: { username: risk.username, asset: risk.asset.id }
              })
              if (
                this.menuRequest !== request ||
                row !== this.row ||
                rows !== this.rows ||
                !button.isConnected
              ) {
                return
              }
              accountExists.set(risk, accounts.length > 0)
            }
            if (!accountExists.get(risk)) {
              managed = false
              break
            }
          }
        }
        const actions = candidates
          .filter((item) => item.requiresAccount === undefined || item.requiresAccount === managed)
          .map((item) => ({
            ...item,
            disabled:
              this.checkDisabled(item) ||
              (item.name !== 'review' && this.$store.getters.currentOrgIsRoot)
          }))
        this.actions = actionMenu.prepareActionMenu(actions)
        this.$refs.moreDropdown.handleOpen()
      } catch (error) {
        // The HTTP client reports lookup failures. Keep the button available for retry.
        if (!error?.response) console.warn('Failed to load risk actions', error)
      } finally {
        if (this.menuRequest === request) this.menuRequest = null
      }
    },
    closeMenu(event) {
      if (this.loadingMenu) {
        event.stopPropagation()
        this.menuRequest = null
        return
      }
      actionMenu.closeMenuOnEscape(event, this.$refs.moreDropdown)
    },
    handleDrawerEvent({ action, ...payload }) {
      return this.handleCommon(action, payload)
    },
    async handleCommon(cmd, payload) {
      if (this.pendingAction || this.loadingMenu) return false
      const rows = this.rows ?? [this.row]
      if (!rows.length) {
        this.$message.warning(this.$t('PleaseSelectTheDataYouWantToCheck'))
        return false
      }
      this.pendingAction = cmd
      try {
        const action = riskActions.find((item) => item.name === cmd)
        if (!action || this.checkDisabled(action)) {
          this.$message.error(this.$t('BadRoleErrorMsg'))
          return false
        }
        let success = true
        for (const row of rows) {
          const data = {
            username: row.username,
            asset: row.asset.id,
            risk: row.risk.value,
            action: cmd,
            ...payload
          }
          try {
            const risk = await this.$axios.post('/api/v1/accounts/account-risks/handle/', data)
            if (risk.status) {
              Object.assign(row, risk)
            } else if (cmd === 'ignore') {
              row.status = { value: '2', label: this.$t('Ignored') }
            } else if (cmd === 'reopen') {
              row.status = { value: '0', label: this.$t('Pending') }
            } else {
              row.status = { value: '1', label: this.$t('Confirmed') }
            }
          } catch (e) {
            success = false
            // Cancelling secondary authentication must stop the whole batch.
            if (e.response?.status === 412) break
          } finally {
            this.$emit('processDone', { row })
          }
        }
        return success
      } finally {
        this.pendingAction = ''
      }
    },
    handleDropdown(cmd) {
      if (cmd === 'review') {
        // The batch table deselects processed rows. Keep their history on screen,
        // while handleCommon still uses the current pending selection for retries.
        this.reviewRows = this.rows?.slice() ?? null
        this.reviewDrawer = true
      } else {
        return this.handleCommon(cmd)
      }
    },
    checkDisabled(action) {
      return typeof action.disabled === 'function' ? action.disabled.call(this) : !!action.disabled
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.risk-handler {
  display: inline-grid;
  grid-template-columns: repeat(2, var(--table-row-action-size));
  align-items: center;
  gap: 4px;
  vertical-align: middle;

  .risk-detail {
    grid-column: 2;
  }

  .action-spinner {
    @include treeToolbar.loading-ring;
    display: inline-flex;
    width: var(--table-row-action-icon-size, 14px);
    height: var(--table-row-action-icon-size, 14px);
    color: var(--el-button-text-color);
  }

  .action[aria-busy='true'] {
    --el-button-disabled-text-color: var(--el-button-text-color);
    cursor: progress;
  }
}

.risk-handler--labeled {
  display: inline-flex;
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
  }

  .action-spinner,
  .svg-icon:not(.dropdown-indicator) {
    margin-right: 6px;
  }

  .dropdown-indicator {
    margin-left: 6px;
    font-size: 8px;
    transform: rotate(90deg);
  }
}
</style>
