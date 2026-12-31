<template>
  <div :class="grouped ? 'el-button-group' : 'el-button-ungroup'" class="layout">
    <template v-for="action in iActions" :key="action.name">
      <el-dropdown
        v-if="action.dropdown"
        :ref="(dropdown) => (action.menuInstance = dropdown)"
        v-button-tooltip="action.tip || (!action.title && action.ariaLabel)"
        v-show="
          action.dropdown.length > 0 || (action.split && typeof action.callback === 'function')
        "
        :class="[action.name, action.class, { grouped: action.grouped }]"
        :popper-class="action.popperClass"
        :popper-options="action.popperOptions"
        :show-arrow="action.showArrow"
        :show-timeout="action.showTimeout ?? 150"
        :size="action.size"
        :split-button="!!action.split"
        :type="action.type"
        :trigger="action.trigger || 'click'"
        class="action-item"
        max-height="60vh"
        :placement="action.placement || 'bottom-start'"
        @click="handleClick(action)"
        @command="handleDropdownCallback"
        @visible-change="(visible) => visible && action.onDropdownOpen?.()"
      >
        <span
          v-if="action.split"
          class="action-content"
          :style="{ cursor: action.disabled ? 'not-allowed' : 'pointer' }"
        >
          <Icon v-if="action.icon" :icon="action.icon" class="pre-icon" />
          <Icon v-else-if="action.compactIcon" :icon="action.compactIcon" class="compact-icon" />
          <span class="action-label">{{ action.title }}</span>
        </span>
        <el-button
          v-bind="{ ...cleanButtonAction(action), icon: '' }"
          v-else
          :ref="(button) => (action.triggerElement = button?.$el)"
          :aria-label="action.ariaLabel"
          :class="[action.name, action.buttonClass]"
          :size="size"
          class="more-action"
          @keydown.esc="closeMenuOnEscape($event, action.menuInstance)"
        >
          <Icon v-if="action.icon" :icon="action.icon" class="pre-icon" />
          <span v-if="action.title" class="action-label">
            {{ action.title }}<el-icon class="el-icon--right"><arrow-down /></el-icon>
          </span>
        </el-button>

        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item v-if="action.split && !action.dropdown.length" disabled>
              {{ action.dropdownEmptyText || $t('Empty') }}
            </el-dropdown-item>
            <li
              v-if="action.dropdownTitle"
              role="presentation"
              class="dropdown-menu-title more-batch-processing"
            >
              {{ action.dropdownTitle }}
            </li>
            <template v-for="option in action.dropdown" :key="option.name">
              <div v-if="option.group" class="dropdown-menu-title">
                {{ option.group }}
              </div>
              <el-dropdown-item
                v-bind="{
                  ...option,
                  title: undefined,
                  icon: '',
                  iconSrc: undefined,
                  checked: undefined
                }"
                :command="[option, action]"
                class="dropdown-item"
              >
                <div
                  v-button-tooltip="!option.showHelp && !option.showOverflowTooltip && option.tip"
                  class="dropdown-item__content"
                >
                  <span v-if="actionsHasIcon(action.dropdown)" class="pre-icon">
                    <PlatformIcon
                      v-if="option.iconSrc"
                      :src="option.iconSrc"
                      class="dropdown-item__icon"
                    />
                    <Icon v-else-if="option.icon" :icon="option.icon" />
                  </span>
                  <span
                    v-button-tooltip.overflow="
                      !option.showHelp && option.showOverflowTooltip && option.title
                    "
                    class="dropdown-item__label"
                    >{{ option.title }}</span
                  >
                  <span v-if="option.suffix" class="dropdown-item__suffix">{{
                    option.suffix
                  }}</span>
                  <svg-icon
                    v-if="typeof option.checked === 'boolean'"
                    class="dropdown-item__check"
                    :class="{ 'is-checked': option.checked }"
                    icon-class="tree-check"
                  />
                  <span
                    v-if="option.showHelp && option.tip"
                    v-button-tooltip="option.tip"
                    class="dropdown-item__help"
                    @click.stop
                  >
                    <Icon icon="fa-question-circle-o" />
                  </span>
                </div>
              </el-dropdown-item>
            </template>
          </el-dropdown-menu>
        </template>
      </el-dropdown>

      <el-button
        v-else-if="action.iconOnly && action.icon"
        v-button-tooltip="action.tip || action.title"
        v-bind="cleanButtonAction(action)"
        :aria-label="action.ariaLabel || action.title || action.tip"
        :class="[action.name, action.buttonClass]"
        :size="size"
        class="action-item is-icon-only"
        @click="handleClick(action, $event)"
      >
        <Icon :icon="action.icon" class="pre-icon" />
      </el-button>

      <el-button
        v-bind="{ ...cleanButtonAction(action), icon: '' }"
        v-else
        :aria-label="action.ariaLabel || action.title || action.tip"
        v-button-tooltip="action.tip"
        :class="[action.name, { grouped: action.grouped }]"
        :size="size"
        class="action-item"
        @click="handleClick(action, $event)"
      >
        <div class="action-content">
          <Icon v-if="action.icon" :icon="action.icon" class="pre-icon" />
          <span v-if="action.title" class="action-label">
            {{ action.title }}
          </span>
        </div>
      </el-button>
    </template>
  </div>
</template>

<script>
import { toSentenceCase } from '@/utils/common/index'
import Icon from '@/components/Widgets/Icon/index.vue'
import { useCopyFeedback } from '@/components/Common/CopyButton/useCopyFeedback'
import { closeMenuOnEscape } from '@/components/Table/actionMenu'

export default {
  name: 'DataActions',
  components: {
    Icon
  },
  setup: useCopyFeedback,
  props: {
    grouped: {
      type: Boolean,
      default: false
    },
    size: {
      type: String,
      default: 'small'
    },
    type: {
      type: String,
      default: ''
    },
    actions: {
      type: Array,
      default: () => []
    }
  },
  computed: {
    iActions() {
      return this.cleanActions(this.actions)
    }
  },
  methods: {
    closeMenuOnEscape,
    actionsHasIcon(actions) {
      return actions.some((action) => action.icon || action.iconSrc)
    },
    hasIcon(action, type = '') {
      const icon = action.icon
      if (!icon) {
        return false
      }
      if (type) {
        return icon.startsWith(type)
      }
      return true
    },
    handleDropdownCallback(command) {
      const [option, dropdown] = command
      if (option.disabled) {
        return
      }
      const defaultCallback = () => this.$log.debug('No callback found: ', option, dropdown)
      let callback = option.callback
      if (!callback) {
        callback = dropdown.callback
      }
      if (!callback) {
        callback = defaultCallback
      }
      const invoke = () => callback(option, dropdown.triggerElement)
      return option.isCopy ? this.runCopy(invoke) : invoke()
    },
    toSentenceCase(s) {
      return toSentenceCase(s)
    },
    handleClick(action, event) {
      if (action.disabled) {
        return
      }
      if (event?.detail > 0) {
        event.currentTarget?.blur?.()
      }
      if (action && action.callback) {
        const invoke = () => action.callback(action, event?.currentTarget)
        if (action.isCopy) this.runCopy(invoke)
        else invoke()
      } else {
        this.$log.debug('No callback found')
      }
      this.$emit('actionClick', action)
    },
    checkItem(item, attr, defaults) {
      if (!item) {
        return true
      }
      let ok = item[attr]
      if (ok && typeof ok === 'function') {
        ok = ok(item)
      } else if (ok == null) {
        ok = defaults === undefined ? true : defaults
      }
      return ok
    },
    cleanButtonAction(action) {
      // 只保留 el-button 接受的属性,避免非法 prop 传入导致 validator 报错
      const { type, size, disabled, plain, round, circle, link, loading } = action
      return { type, size, disabled, plain, round, circle, link, loading }
    },
    cleanActions(actions) {
      const cleanedActions = []
      const cloneActions = actions.map((v) => (v ? { ...v } : v))
      for (const v of cloneActions) {
        if (!v) {
          continue
        }
        const action = { ...v }
        // 是否拥有这个action
        const has = this.checkItem(action, 'has')
        delete action['has']
        if (!has) {
          continue
        }
        // 是否有分割线
        action.divided = this.checkItem(action, 'divided', false)

        // 是否是disabled
        const can = this.checkItem(action, 'can')
        if (typeof can === 'string') {
          action.disabled = true
          action.tip = can
        } else {
          action.disabled = !can
        }
        delete action['can']

        if (!action.size) {
          action.size = 'small'
        }

        if (action.dropdown) {
          action.popperClass = [action.popperClass, 'action-dropdown'].filter(Boolean).join(' ')
          const options = this.cleanActions(action.dropdown)
          action.dropdown = action.prepareDropdown ? action.prepareDropdown(options) : options
        }
        if (this.copied && (action.isCopy || action.dropdown?.some((item) => item.isCopy))) {
          action.icon = 'tree-check'
          if (action.isCopy) action.title = this.$t('CopySuccess')
        }
        cleanedActions.push(action)
      }
      return cleanedActions
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.dropdown-item__icon {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.dropdown-item__check {
  flex: none;
  width: 16px;
  height: 16px;
  margin-left: auto;
  color: var(--el-color-primary);

  &:not(.is-checked) {
    visibility: hidden;
  }
}

// 通用
.layout {
  display: inline-flex;
  align-items: center;
  gap: var(--data-actions-gap, 1px);

  &.el-button-group {
    gap: 0;
  }

  // 确保所有按钮都使用 flex 布局，内容垂直居中
  :deep(.el-button) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;

    // 确保按钮内部内容垂直居中
    > span {
      display: inline-flex;
      align-items: center;
      line-height: 1;
    }

    > span > .action-content {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }
  }

  .pre-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }

  .action-label {
    display: inline-flex;
    align-items: center;
    line-height: 1;
  }

  .compact-icon {
    display: none;
  }

  @container list-toolbar (width < 360px) {
    .compact-icon {
      display: inline-flex;
      font-size: 14px;
    }

    // Retain the split button's accessible name when only the icon fits.
    .compact-icon + .action-label {
      position: absolute;
      clip-path: inset(50%);
    }
  }

  .dropdown-item__help {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-left: 2px;
    color: var(--el-text-color-placeholder);
    cursor: help;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  .action-item {
    margin-left: 0;

    .action-content,
    .action-content .pre-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }

    .pre-icon + span {
      margin-left: 2px;
    }
  }
}

// 主要是左侧 LeftSide
.layout.header-action {
  :deep(.action-item.el-button),
  :deep(.action-item.el-dropdown > .el-button),
  :deep(.action-item.el-dropdown .el-button-group .el-button) {
    min-height: 30px;
    padding: 8px var(--data-actions-padding-x, 12px);
    font-size: 12px;
    line-height: 1.3;
  }

  :deep(.action-item.el-button.actionCreate) {
    padding-right: var(--data-actions-padding-x, 16px);
  }

  // Element Plus omits the type class for ordinary buttons.
  :deep(
    .el-button:not(
      .el-button--primary,
      .el-button--danger,
      .el-button--warning,
      .el-button--success,
      .el-button--info,
      .is-link,
      .is-text
    )
  ) {
    @include mixin.table-action-button;
  }

  :deep(.action-item.el-button.el-button--primary.is-plain),
  :deep(.action-item.el-dropdown > .el-button.el-button--primary.is-plain),
  :deep(.action-item.el-dropdown .el-button-group .el-button.el-button--primary.is-plain) {
    &:hover:not(.is-disabled),
    &:focus:not(.is-disabled),
    &:active:not(.is-disabled) {
      color: #fff;
      background-color: var(--color-primary) !important;
      border-color: var(--color-primary) !important;
      box-shadow: none !important;
      outline: none;
    }
  }

  :deep(.action-item.el-button.el-button--primary.is-plain :is(.pre-icon, .el-icon)),
  :deep(.action-item.el-dropdown > .el-button.el-button--primary.is-plain :is(.pre-icon, .el-icon)),
  :deep(
    .action-item.el-dropdown
      .el-button-group
      .el-button.el-button--primary.is-plain
      :is(.pre-icon, .el-icon)
  ) {
    color: inherit;
  }

  .action-item.el-dropdown {
    font-size: 12px;

    :deep(.el-button-group) {
      display: inline-flex;
      align-items: stretch;
    }

    .more-action.el-button--default {
      :deep(.el-icon-arrow-down.el-icon--right) {
        color: var(--color-icon-primary) !important;
      }
    }

    .el-button--primary {
      :deep(.el-icon-arrow-down.el-icon--right) {
        color: inherit !important;
      }

      &.el-dropdown-selfdefine {
        border: none;
      }
    }
  }
}

// 下拉分组标题（如「数据库类型」）与下拉项的文字对齐，分组上方加分隔线，
// 文字垂直居中、次要色，区别于可点击项。
:global(.action-dropdown.el-dropdown__popper .dropdown-menu-title) {
  display: flex;
  align-items: center;
  height: 30px;
  margin-top: 6px;
  padding: 0 calc(20px - var(--dropdown-inset));
  font-size: 12px;
  color: var(--color-text-secondary, #909399);
  border-top: 1px solid var(--el-border-color-lighter, #e4e7ed);
}

:global(.action-dropdown.el-dropdown__popper .dropdown-menu-title:first-child) {
  margin-top: 0;
  border-top: none;
}

// 「批量处理(选中 N 项)」是分组标题:文字在上、分割线在其下方,与下方操作项分隔。
:global(.action-dropdown.el-dropdown__popper .more-batch-processing) {
  margin-bottom: 4px;
  color: var(--color-text-primary);
  cursor: default;
  border-bottom: 1px solid var(--el-border-color-lighter, #e4e7ed);
}
</style>
