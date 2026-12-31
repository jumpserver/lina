<template>
  <div v-loading="loadingStatus" :class="{ 'is-compact': compact }" class="table-actions-formatter">
    <div v-if="actions.length > 0 || moreActions.length > 0" class="table-actions-group">
      <span
        v-for="(action, index) in actions"
        :key="action.name"
        v-button-tooltip="getActionTip(action)"
        class="table-action-trigger"
      >
        <el-button
          v-bind="getButtonProps(action)"
          :type="isDangerAction(action) ? 'danger' : ''"
          :class="{
            'is-text-action': !action.icon,
            'is-lead-action': index === 0 && action.icon && !action.neutral,
            'is-neutral-action': action.neutral
          }"
          class="table-action-btn"
          @click="handleActionClick(action, $event.currentTarget)"
        >
          <span
            v-if="pendingAction && pendingAction === action.name"
            class="action-spinner"
            aria-hidden="true"
          />
          <Icon
            v-else-if="action.icon"
            :icon="action.icon"
            :style="action.iconStyle"
            class="pre-icon"
          />
          <span v-else>{{ action.title }}</span>
        </el-button>
      </span>

      <el-dropdown
        ref="moreDropdown"
        v-bind="rowActionMenuProps"
        v-if="moreActions.length > 0"
        :disabled="!!pendingAction"
        :persistent="false"
        class="table-action-dropdown"
        max-height="60vh"
        popper-class="action-dropdown table-row-action-dropdown"
        trigger="click"
        @command="handleDropdownCommand"
      >
        <el-button
          ref="moreButton"
          v-bind="moreButtonProps"
          v-button-tooltip="$t('More')"
          class="table-action-btn more-action"
          @keydown.esc="closeMenuOnEscape($event, $refs.moreDropdown)"
        >
          <span v-if="morePending" class="action-spinner" aria-hidden="true" />
          <Icon v-else :icon="moreActionIcon" class="pre-icon" />
        </el-button>

        <template #dropdown>
          <el-dropdown-menu>
            <template v-for="action in moreActions" :key="action.name">
              <el-dropdown-item
                :class="action.class"
                :command="action"
                :disabled="action.disabled"
                :divided="action.divided"
              >
                <div
                  v-button-tooltip="action.disabled && action.tip"
                  class="dropdown-item__content"
                  :aria-description="action.disabled ? action.tip : undefined"
                >
                  <span v-if="action.icon" class="pre-icon">
                    <Icon :icon="action.icon" />
                  </span>
                  <span class="dropdown-item__label">{{ action.title }}</span>
                  <span
                    v-if="action.tip && !action.disabled"
                    v-button-tooltip="action.tip"
                    class="dropdown-item__help"
                    @click.stop
                  >
                    <Icon icon="nav-help" />
                  </span>
                </div>
              </el-dropdown-item>
            </template>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </div>
</template>

<script>
import BaseFormatter from './base.vue'
import * as actionMenu from '../actionMenu'
import Icon from '@/components/Widgets/Icon/index.vue'
import { useCopyFeedback } from '@/components/Common/CopyButton/useCopyFeedback'
import * as _ from 'lodash-es'

const ACTION_ICON_MAP = {
  update: 'action-edit',
  edit: 'action-edit',
  view: 'action-view',
  detail: 'action-view',
  details: 'action-view',
  diff: 'action-diff',
  usetemplate: 'nav-template',
  redeliver: 'action-retry',
  delete: 'action-delete',
  remove: 'action-remove',
  add: 'action-add',
  create: 'action-add',
  clone: 'action-clone',
  duplicate: 'action-clone',
  copy: 'action-copy',
  connect: 'action-connect',
  login: 'nav-user-login',
  execute: 'action-play',
  run: 'action-play',
  test: 'action-test',
  stop: 'action-stop-circle',
  log: 'nav-log',
  logging: 'action-output',
  showlog: 'action-output',
  output: 'action-output',
  report: 'nav-report',
  record: 'action-record',
  retry: 'action-retry',
  refresh: 'action-retry',
  sync: 'action-retry',
  download: 'action-download',
  upload: 'action-upload',
  enable: 'action-activate',
  disable: 'action-disable',
  active: 'action-activate',
  inactive: 'action-disable',
  reject: 'action-disable',
  accept: 'action-activate',
  approve: 'action-activate',
  revoke: 'action-close',
  cancel: 'action-close',
  close: 'action-close',
  reset: 'action-retry',
  clear: 'action-erase',
  unlock: 'action-unlock',
  bind: 'nav-link',
  select: 'action-activate',
  ignore: 'action-skip',
  expire: 'nav-clock',
  expired: 'nav-clock',
  invite: 'nav-user-plus',
  user: 'nav-user',
  account: 'nav-key',
  password: 'nav-key',
  secret: 'nav-key',
  permission: 'nav-lock',
  asset: 'action-connect',
  info: 'page-info',
  detail_info: 'page-info',
  more: 'action-more'
}

function inferActionIcon(action) {
  const name = String(action.name || '').trim()
  const normalized = [
    name.toLowerCase(),
    ...name
      .replace(/([a-z\d])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z\d]+/)
      .filter(Boolean)
  ]

  for (const value of normalized) {
    if (ACTION_ICON_MAP[value]) {
      return ACTION_ICON_MAP[value]
    }
  }
  return ''
}

function defaultRowActions(owner, colActions) {
  return [
    {
      name: 'update',
      title: owner.$t('Edit'),
      icon: ACTION_ICON_MAP.update,
      has: colActions.hasUpdate,
      can: colActions.canUpdate,
      callback: colActions.onUpdate,
      order: 10
    },
    {
      name: 'delete',
      title: colActions.deleteTitle || owner.$t('Delete'),
      icon: ACTION_ICON_MAP.delete,
      has: colActions.hasDelete,
      can: colActions.canDelete,
      callback: colActions.onDelete,
      order: 20
    },
    {
      name: 'clone',
      title: owner.$t('Duplicate'),
      icon: ACTION_ICON_MAP.clone,
      has: colActions.hasClone,
      can: colActions.canClone,
      callback: colActions.onClone,
      order: 30
    }
  ]
}

// Resolve permissions and row-dependent labels identically in the list and its detail drawer.
function resolveRowActions(actions, owner, params, copied = false) {
  const value = (field) => (typeof field === 'function' ? field(params) : field)
  return _.cloneDeep(actions)
    .map((action) => {
      action.has = action.has === undefined ? true : value(action.has)
      action.can = action.can === undefined ? true : value(action.can)
      const callback = action.callback
      if (callback) action.callback = (_, trigger) => callback.call(owner, { ...params, trigger })
      action.icon = value(action.icon) || inferActionIcon(action)
      action.tip = value(action.tip)
      action.title = value(action.title)
      action.isCopy = action.icon === 'action-copy'
      if (action.isCopy && copied) {
        action.icon = 'tree-check'
        action.title = owner.$t('CopySuccess')
      }
      // A localized reason in can also disables the action.
      if (typeof action.can === 'string') {
        action.tip = action.tip || action.can
        action.disabled = true
      } else {
        action.disabled = !action.can
      }
      action.order = action.order ?? 100
      return action
    })
    .filter((action) => action.has)
    .sort((a, b) => a.order - b.order)
}

const defaultPerformDelete = function ({ row, col }) {
  const id = row.id
  const url = new URL(this.url, location.origin)
  url.pathname += `${id}/`
  const deleteUrl = url.href
  return this.$axios.delete(deleteUrl)
}

const defaultUpdateCallback = function ({ row, col }) {
  const id = row.id
  let route = { params: { id: id } }
  const updateRoute = this.colActions.updateRoute

  if (typeof updateRoute === 'object') {
    route = Object.assign(route, updateRoute)
  } else if (typeof updateRoute === 'function') {
    route = updateRoute({ row, col })
  } else {
    route.name = updateRoute
  }

  this.$router.push(route)
}

const defaultViewCallback = function ({ row, col }) {
  const id = row.id
  let route = { params: { id: id } }
  const viewRoute = this.colActions.viewRoute

  if (typeof updateRoute === 'object') {
    route = Object.assign(route, viewRoute)
  } else if (typeof updateRoute === 'function') {
    route = viewRoute({ row, col })
  } else {
    route.name = viewRoute
  }

  this.$router.push(route)
}

const defaultCloneCallback = function ({ row, col }) {
  const id = row.id
  let route = { query: { clone_from: id } }
  const cloneRoute = this.colActions.cloneRoute

  if (typeof cloneRoute === 'object') {
    route = Object.assign(route, cloneRoute)
  } else if (typeof cloneRoute === 'function') {
    route = cloneRoute({ row, col })
  } else {
    route.name = cloneRoute
  }
  this.$router.push(route)
}

const defaultDeleteCallback = function ({ row, col, cellValue, reload }) {
  let msg = this.$t('DeleteWarningMsg')
  const name = row.name || row.hostname
  if (name) {
    msg += ` "${name}" `
  }
  msg += ' ?'
  const title = this.$t('Info')
  const performDelete = this.colActions.performDelete
  const afterDelete = this.colActions.afterDelete
  this.$alert(msg, title, {
    type: 'warning',
    confirmButtonClass: 'el-button--danger',
    showCancelButton: true,
    beforeClose: async (action, instance, done) => {
      if (action !== 'confirm') return done()
      instance.confirmButtonLoading = true
      try {
        await performDelete.bind(this)({ row: row, col: col })
        done()
        reload()
        if (afterDelete instanceof Function) {
          afterDelete({ row: row, col: col })
        }
        this.$message.success(this.$tc('DeleteSuccessMsg'))
      } finally {
        instance.confirmButtonLoading = false
      }
    }
  }).catch(() => {
    /* 取消*/
  })
}

export default {
  name: 'ActionsFormatter',
  getDetailActions(owner, params) {
    const args = params.col.formatterArgs || {}
    return resolveRowActions(
      [...defaultRowActions(owner, args), ...(args.extraActions || [])],
      owner,
      params
    )
  },
  components: { Icon },
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          hasUpdate: true,
          canUpdate: true,
          hasDelete: true,
          canDelete: true,
          hasClone: true,
          canClone: true,
          updateRoute: 'GroupUpdate',
          cloneRoute: 'GroupCreate',
          performDelete: defaultPerformDelete,
          onUpdate: defaultUpdateCallback,
          onView: defaultViewCallback,
          onDelete: defaultDeleteCallback,
          onClone: defaultCloneCallback,
          extraActions: []
        }
      }
    }
  },
  setup() {
    return {
      rowActionMenuProps: actionMenu.rowActionMenuProps,
      closeMenuOnEscape: actionMenu.closeMenuOnEscape,
      isDangerAction: actionMenu.isDangerAction,
      ...useCopyFeedback()
    }
  },
  watch: {
    'row.id'() {
      this.resetCopy()
    }
  },
  data() {
    const colActions = Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    return {
      colActions,
      defaultActions: defaultRowActions(this, colActions),
      extraActions: colActions.extraActions
    }
  },
  computed: {
    cleanedActions() {
      return resolveRowActions(
        [...this.defaultActions, ...this.extraActions],
        this,
        {
          reload: this.reload,
          row: this.row,
          col: this.col,
          cellValue: this.cellValue,
          tableData: this.tableData
        },
        this.copied
      )
    },
    orderedActions() {
      return actionMenu.orderRowActions(this.cleanedActions)
    },
    actions() {
      if (this.col?.actionsMenuOnly) return []
      if (this.cleanedActions.length <= 1) return this.cleanedActions
      return this.orderedActions.length === 2
        ? this.orderedActions
        : this.orderedActions.slice(0, 1)
    },
    moreActions() {
      if (this.col?.actionsMenuOnly) return actionMenu.prepareActionMenu(this.orderedActions)
      if (this.cleanedActions.length <= 2) return []
      return actionMenu.prepareActionMenu(this.orderedActions.slice(1))
    },
    pendingAction() {
      return this.colActions.getPendingAction?.(this.row) || ''
    },
    morePending() {
      return (
        !!this.pendingAction && this.moreActions.some((item) => item.name === this.pendingAction)
      )
    },
    moreActionIcon() {
      if (this.copied && this.moreActions.some((item) => item.isCopy)) return 'tree-check'
      return ACTION_ICON_MAP.more
    },
    moreButtonProps() {
      return {
        'aria-label': this.morePending ? this.$t('Processing') : this.$t('More'),
        'aria-busy': this.morePending || undefined,
        disabled: !!this.pendingAction,
        size: 'small',
        type: '',
        plain: false
      }
    },
    loadingStatus() {
      return this.col.formatterArgs.loading
    },
    compact() {
      return Boolean(this.colActions.compact)
    }
  },
  methods: {
    getButtonProps(action) {
      return {
        'aria-label': action.title,
        'aria-description': action.disabled ? action.tip : undefined,
        'aria-busy': (this.pendingAction && this.pendingAction === action.name) || undefined,
        size: 'small',
        style: action.buttonStyle,
        disabled: action.disabled || !!this.pendingAction,
        loading: action.loading
      }
    },
    getActionTip(action) {
      if (action.showTip === false) {
        return ''
      }
      if (action.tip) {
        return action.tip
      }
      if (action.icon && action.title) {
        return action.title
      }
      return ''
    },
    handleActionClick(action, trigger) {
      if (this.pendingAction || !action || action.disabled || !action.callback) {
        return
      }
      if (action.isCopy) {
        return this.runCopy(() => action.callback(action, trigger))
      }
      return action.callback(action, trigger)
    },
    handleDropdownCommand(action) {
      // The menu item unmounts immediately. Anchor any follow-up panel to the row.
      this.handleActionClick(action, this.$refs.moreButton?.$el)
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.action-spinner {
  @include treeToolbar.loading-ring;
  display: inline-flex;
  width: var(--table-row-action-icon-size, 14px);
  height: var(--table-row-action-icon-size, 14px);
  color: var(--el-button-text-color);
}

.table-actions-formatter {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: var(--table-row-action-size);
}

.table-actions-formatter.is-compact {
  --table-row-action-size: 25px;
}

.table-actions-group {
  display: inline-flex;
  align-items: center;
  min-width: max-content;
  gap: 4px;
  vertical-align: middle;
  white-space: nowrap;

  .table-action-trigger {
    display: inline-flex;
  }

  :deep(.table-action-btn) {
    &[aria-busy='true'] {
      --el-button-disabled-text-color: var(--el-button-text-color);
      cursor: progress;
    }

    &.is-text-action {
      width: auto;
      padding: 0 8px;
      font-size: 12px;
    }

    > span,
    .pre-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      font-size: inherit;
    }

    .pre-icon {
      width: 1em;
      height: 1em;

      > .svg-icon {
        width: 100%;
        height: 100%;
      }
    }
  }

  :deep(.table-action-dropdown) {
    display: inline-flex;
  }
}

:global(.action-dropdown.el-dropdown__popper .dropdown-item__help) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
  color: var(--el-text-color-placeholder);
  cursor: help;
}
</style>
