<template>
  <div :class="grouped ? 'el-button-group' : 'el-button-ungroup'" class="layout">
    <template v-for="action in iActions" :key="action.name">
      <el-dropdown
        v-if="action.dropdown"
        v-show="action.dropdown.length > 0"
        :class="[action.name, action.class, { grouped: action.grouped }]"
        :popper-class="action.popperClass"
        :show-timeout="action.showTimeout ?? 150"
        :size="action.size"
        :split-button="!!action.split"
        :type="action.type"
        :trigger="action.trigger || 'click'"
        class="action-item"
        :placement="action.placement || 'bottom-start'"
        @click="handleClick(action)"
        @command="handleDropdownCallback"
      >
        <span
          v-if="action.split"
          class="action-content"
          :style="{ cursor: action.disabled ? 'not-allowed' : 'pointer' }"
        >
          <Icon v-if="action.icon" :icon="action.icon" class="pre-icon" />
          <span class="action-label">{{ action.title }}</span>
        </span>
        <el-button
          v-bind="{ ...cleanButtonAction(action), icon: '' }"
          v-else
          :aria-label="action.ariaLabel"
          :class="action.name"
          :size="size"
          class="more-action"
        >
          <Icon v-if="action.icon" :icon="action.icon" class="pre-icon" />
          <span v-if="action.title" class="action-label">
            {{ action.title }}<el-icon class="el-icon--right"><arrow-down /></el-icon>
          </span>
        </el-button>

        <template #dropdown>
          <el-dropdown-menu style="overflow: auto; max-height: 60vh">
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
                v-bind="{ ...option, icon: '', iconSrc: undefined }"
                :command="[option, action]"
                :title="$hideButtonTooltips ? undefined : option.tip"
                class="dropdown-item"
                @mouseenter="option.showOverflowTooltip && checkLabelOverflow($event, option)"
              >
                <el-tooltip
                  :content="option.showOverflowTooltip ? option.title : option.tip"
                  :disabled="
                    option.showHelp ||
                    ($hideButtonTooltips && !option.showOverflowTooltip) ||
                    (option.showOverflowTooltip ? overflowLabel !== option.name : !option.tip)
                  "
                  :popper-class="option.showOverflowTooltip ? 'dropdown-label-tooltip' : ''"
                  :show-after="500"
                  :placement="option.showOverflowTooltip ? 'right' : 'top'"
                  :fallback-placements="
                    option.showOverflowTooltip ? ['left', 'top', 'bottom'] : undefined
                  "
                >
                  <div class="dropdown-item__content">
                    <span v-if="actionsHasIcon(action.dropdown)" class="pre-icon">
                      <img
                        v-if="option.iconSrc"
                        :src="option.iconSrc"
                        alt=""
                        class="dropdown-item__icon"
                      />
                      <Icon v-else-if="option.icon" :icon="option.icon" />
                    </span>
                    <span class="dropdown-item__label">{{ option.title }}</span>
                    <span v-if="option.suffix" class="dropdown-item__suffix">{{
                      option.suffix
                    }}</span>
                    <el-tooltip
                      v-if="option.showHelp && option.tip"
                      :content="option.tip"
                      :show-after="300"
                      placement="right"
                    >
                      <span class="dropdown-item__help" @click.stop>
                        <Icon icon="fa-question-circle-o" />
                      </span>
                    </el-tooltip>
                  </div>
                </el-tooltip>
              </el-dropdown-item>
            </template>
          </el-dropdown-menu>
        </template>
      </el-dropdown>

      <el-tooltip
        v-else-if="action.iconOnly && action.icon"
        :disabled="$hideButtonTooltips"
        :content="action.tip || action.title"
        :trigger="['hover', 'focus']"
        :trigger-keys="[]"
        :show-after="300"
        placement="top"
      >
        <el-button
          v-bind="cleanButtonAction(action)"
          :aria-label="action.ariaLabel || action.title || action.tip"
          :class="action.name"
          :size="size"
          class="action-item is-icon-only"
          @click="handleClick(action, $event)"
        >
          <Icon :icon="action.icon" class="pre-icon" />
        </el-button>
      </el-tooltip>

      <el-button
        v-bind="{ ...cleanButtonAction(action), icon: '' }"
        v-else
        :aria-label="action.ariaLabel || action.title || action.tip"
        :class="[action.name, { grouped: action.grouped }]"
        :size="size"
        class="action-item"
        @click="handleClick(action, $event)"
      >
        <component
          :is="tableTooltip || 'el-tooltip'"
          :content="action.tip"
          :disabled="$hideButtonTooltips || !action.tip"
          :show-after="500"
          :placement="tableTooltip ? 'bottom-end' : 'top'"
        >
          <div class="action-content">
            <Icon v-if="action.icon" :icon="action.icon" class="pre-icon" />
            <span v-if="action.title" class="action-label">
              {{ action.title }}
            </span>
          </div>
        </component>
      </el-button>
    </template>
  </div>
</template>

<script>
import { toSentenceCase } from '@/utils/common/index'
import Icon from '@/components/Widgets/Icon/index.vue'

export default {
  name: 'DataActions',
  inject: { tableTooltip: { default: null } },
  components: {
    Icon
  },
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
  data() {
    return { overflowLabel: null }
  },
  computed: {
    iActions() {
      return this.cleanActions(this.actions)
    }
  },
  methods: {
    checkLabelOverflow(event, option) {
      const label = event.currentTarget.querySelector('.dropdown-item__label')
      this.overflowLabel = label && label.scrollWidth > label.clientWidth ? option.name : null
    },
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
      return callback(option)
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
        action.callback(action)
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
          action.dropdown = this.cleanActions(action.dropdown)
        }
        cleanedActions.push(action)
      }
      return cleanedActions
    }
  }
}
</script>

<style lang="scss" scoped>
:global(.dropdown-label-tooltip) {
  max-width: min(380px, calc(100vw - 32px));
  overflow-wrap: anywhere;
}

.dropdown-item__icon {
  width: 100%;
  height: 100%;
  object-fit: contain;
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

    > span > .el-tooltip__trigger {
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

  html.dark & {
    :deep(.el-button--primary:not(.is-plain, .is-link, .is-text, .is-dashed)) {
      &:not(.is-disabled, .is-loading):is(:hover, :focus-visible, :active) {
        background-color: var(--el-color-primary-light-3) !important;
      }
    }
  }

  :deep(.action-item.el-dropdown > .el-button.more-action),
  :deep(.action-item.el-dropdown .el-button-group .el-button.more-action) {
    --el-button-hover-text-color: var(--color-primary) !important;
    --el-button-hover-bg-color: var(--color-primary-light-3, #e8f7f4) !important;
    --el-button-hover-border-color: var(--color-primary-light, #bae8df) !important;
    --el-button-active-text-color: var(--color-primary) !important;
    --el-button-active-bg-color: var(--color-primary-light-3, #e8f7f4) !important;
    --el-button-active-border-color: var(--color-primary-light, #bae8df) !important;
  }

  :deep(.action-item.el-button.el-button--default),
  :deep(.action-item.el-dropdown > .el-button.el-button--default),
  :deep(.action-item.el-dropdown .el-button-group .el-button.el-button--default) {
    --el-button-hover-text-color: var(--color-primary);
    --el-button-hover-bg-color: var(--color-primary-light-3, #e8f7f4);
    --el-button-hover-border-color: var(--color-primary-light, #bae8df);
    --el-button-active-text-color: var(--color-primary);
    --el-button-active-bg-color: var(--color-primary-light-3, #e8f7f4);
    --el-button-active-border-color: var(--color-primary-light, #bae8df);

    &:hover,
    &:focus,
    &:active {
      color: var(--color-primary);
      background-color: var(--color-primary-light-3, #e8f7f4) !important;
      border-color: var(--color-primary-light, #bae8df) !important;
      box-shadow: none !important;
      outline: none;
    }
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

  :deep(.action-item.el-button.el-button--default :is(.pre-icon, .el-icon)),
  :deep(.action-item.el-dropdown > .el-button.el-button--default :is(.pre-icon, .el-icon)),
  :deep(
    .action-item.el-dropdown .el-button-group .el-button.el-button--default :is(.pre-icon, .el-icon)
  ) {
    color: var(--color-icon-primary);
  }

  :deep(
    .action-item.el-button.el-button--default:is(:hover, :focus, :active) :is(.pre-icon, .el-icon)
  ),
  :deep(
    .action-item.el-dropdown
      > .el-button.el-button--default:is(:hover, :focus, :active)
      :is(.pre-icon, .el-icon)
  ),
  :deep(
    .action-item.el-dropdown
      .el-button-group
      .el-button.el-button--default:is(:hover, :focus, :active)
      :is(.pre-icon, .el-icon)
  ) {
    color: var(--color-primary);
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

// 下拉分组标题（如「数据库类型」）：与下拉项同样 0 20px 的左右内边距，分组上方加分隔线，
// 文字垂直居中、次要色，区别于可点击项。
:global(.action-dropdown.el-dropdown__popper .dropdown-menu-title) {
  display: flex;
  align-items: center;
  height: 30px;
  margin-top: 6px;
  padding: 0 20px;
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
