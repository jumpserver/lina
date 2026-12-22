<template>
  <el-select
    ref="select"
    :aria-label="$t('ChangeOrganization')"
    :disabled="$route.meta?.disableOrgsChange === true"
    :filterable="!isCollapse"
    :model-value="currentOrgId"
    :placeholder="$tc('Select')"
    :suffix-icon="TreeChevron"
    class="org-select"
    :style="{ '--org-select-width': selectWidth }"
    popper-class="switch-org"
    @change="changeOrg"
    @visible-change="handleVisibility"
  >
    <template #prefix>
      <svg-icon icon-class="organization" />
    </template>
    <template v-if="isCollapse" #header>
      <el-input
        ref="search"
        v-model="query"
        :aria-label="$t('Search')"
        :placeholder="$t('Search')"
        clearable
        @keydown="handleSearchKeydown"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
    </template>

    <el-option-group
      v-for="group in orgGroups"
      :key="group.label"
      :label="group.label"
      class="option-group"
    >
      <el-option
        v-for="item in group.options"
        :key="item.id"
        :disabled="item.disabled"
        :label="item.name"
        :value="item.id"
      >
        <svg-icon class="org-option-icon" :icon-class="item.icon || orgIcon(item)" />
        <span class="text-overflow">{{ item.name }}</span>
        <svg-icon
          v-if="item.id === 'create' || (item.id === 'list' && !item.disabled)"
          class="org-action-arrow"
          icon-class="nav-arrow-up-right"
          aria-hidden="true"
        />
        <svg-icon
          v-else-if="item.id === currentOrgId"
          class="org-option-check"
          icon-class="tree-check"
        />
      </el-option>
    </el-option-group>
  </el-select>
</template>

<script>
import { mapGetters } from 'vuex'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import orgUtil from '@/utils/jms/org'

const orgIcons = {
  global: 'language-globe',
  default: 'tree-layers',
  system: 'list-settings',
  regular: 'nav-buildings'
}

function orgType(org) {
  if (org.is_root || org.id === orgUtil.GLOBAL_ORG_ID) return 'global'
  if (org.is_default || org.id === orgUtil.DEFAULT_ORG_ID) return 'default'
  if (org.is_system || org.id === orgUtil.SYSTEM_ORG_ID) return 'system'
  return 'regular'
}

export default {
  props: {
    isCollapse: Boolean
  },
  setup() {
    return { TreeChevron }
  },
  data() {
    return {
      query: '',
      selectWidth: 'auto'
    }
  },
  computed: {
    ...mapGetters(['currentOrg', 'usingOrgs', 'currentViewRoute']),
    currentOrgDisplayName() {
      const currentOrgId = this.currentOrg?.id
      if (!currentOrgId) {
        return this.$tc('Select')
      }
      const matchedOrg = this.usingOrgs.find((item) => item.id === currentOrgId)
      if (matchedOrg?.name) {
        return matchedOrg.name
      }
      return this.currentOrg.name || this.$tc('Select')
    },
    orgActionsGroup() {
      const orgActions = {
        label: '',
        options: [
          {
            id: 'create',
            icon: 'nav-building-plus',
            disabled: !this.$hasPerm('orgs.add_organization'),
            name: this.$t('OrganizationCreate')
          },
          {
            id: 'list',
            icon: 'nav-network',
            disabled: !this.$hasPerm('orgs.view_organization'),
            name: this.$t('OrganizationManage')
          }
        ]
      }
      const hasPerms = this.$hasPerm('orgs.view_organization | orgs.add_organization')
      const isConsole = ['console'].includes(this.currentViewRoute.name)
      return hasPerms && isConsole ? orgActions : null
    },
    orgChoicesGroup() {
      const groups = { global: [], system: [], default: [], regular: [] }
      for (const org of this.usingOrgs) {
        const type = orgType(org)
        if (type === 'regular' && org.id === this.currentOrgId) {
          groups.regular.unshift(org)
        } else {
          groups[type].push(org)
        }
      }
      return {
        label: this.$t('ChangeOrganization'),
        options: [...groups.global, ...groups.system, ...groups.default, ...groups.regular]
      }
    },
    orgGroups() {
      const groups = [this.orgActionsGroup, this.orgChoicesGroup].filter(Boolean)
      const query = this.query.trim().toLowerCase()
      if (!query) return groups
      return groups
        .map(({ label, options }) => ({
          label,
          options: options.filter((item) => item.name.toLowerCase().includes(query))
        }))
        .filter((group) => group.options.length)
    },
    currentOrgId() {
      const id = this.currentOrg?.id
      return this.usingOrgs.some((org) => org.id === id) ? id : null
    }
  },
  watch: {
    query() {
      // A filtered list may be shorter than the previous keyboard selection.
      this.$refs.select.states.hoveringIndex = -1
    },
    currentOrgDisplayName() {
      this.updateWidth()
    }
  },
  mounted() {
    this.updateWidth()
  },
  methods: {
    handleVisibility(open) {
      if (!this.isCollapse) return
      if (!open) {
        this.query = ''
      } else if (!this.$hideButtonTooltips) {
        this.$nextTick(() => this.$refs.search?.focus())
      }
    },
    handleSearchKeydown(event) {
      if (event.isComposing) return
      if (event.key === 'Escape' && this.query) {
        event.stopPropagation()
        this.query = ''
      } else if (event.key === 'Tab') {
        this.$refs.select.blur()
      } else if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) {
        this.$refs.select.handleKeydown(event)
      }
    },
    orgIcon(org) {
      return orgIcons[orgType(org)]
    },
    updateWidth() {
      this.$nextTick(() => {
        // 创建临时元素来测量文本宽度
        const tempSpan = document.createElement('span')
        tempSpan.style.visibility = 'hidden'
        tempSpan.style.position = 'absolute'
        tempSpan.style.whiteSpace = 'nowrap'
        tempSpan.style.fontSize = '14px'
        tempSpan.style.fontFamily =
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
        tempSpan.style.fontWeight = 'normal'
        tempSpan.style.letterSpacing = 'normal'

        // 获取当前组织显示名称
        const orgName = this.currentOrgDisplayName

        tempSpan.textContent = orgName
        document.body.appendChild(tempSpan)

        // 测量文本宽度
        const textWidth = tempSpan.offsetWidth

        // 固定空间：左侧图标 + padding + 右侧箭头
        const iconWidth = 18
        const paddingWidth = 48
        const arrowWidth = 24
        const totalWidth = textWidth + iconWidth + paddingWidth + arrowWidth

        // 设置合理的边界
        const minWidth = 120
        const maxWidth = 360
        const finalWidth = Math.max(minWidth, Math.min(maxWidth, totalWidth))

        this.selectWidth = finalWidth + 'px'

        // 清理临时元素
        document.body.removeChild(tempSpan)
      })
    },
    changeOrg(orgId) {
      const org = this.usingOrgs.find((item) => item.id === orgId)

      switch (orgId) {
        case 'create':
          this.$router.push({ name: 'OrganizationCreate' })
          break
        case 'list':
          this.$router.push({ name: 'OrganizationList' })
          break
        default:
          if (!org) {
            return
          }
          orgUtil.changeOrg(org, true, this)
      }
      this.updateWidth()
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

$height: 28px;

.org-option-check,
.org-action-arrow {
  flex: none;
  font-size: 16px;
}

.org-action-arrow {
  visibility: hidden;
  opacity: 0.65;

  .el-select-dropdown__item:hover & {
    visibility: visible;
  }
}

.org-select {
  display: flex;
  align-items: center;
  line-height: $height;

  :deep(.el-select__wrapper) {
    width: var(--org-select-width, 180px);
    display: inline-flex;
    height: $height;
    padding: 0 12px;
    border-radius: var(--nav-control-radius, 2px);
    border: none;
    background: rgba(255, 255, 255, 0.08);
    box-shadow: none;
    transition:
      background-color 0.2s ease,
      box-shadow 0.2s ease;
  }
  :deep(.el-select__wrapper.is-hovering:not(.is-focused)) {
    .el-select__input {
      cursor: pointer;
    }
  }

  :deep(.el-select__wrapper.is-hovering:not(.is-focused)),
  :deep(.el-select__wrapper.is-focused) {
    background: rgba(255, 255, 255, 0.14);
    box-shadow: none;
    border: none;
  }

  :deep(.el-select__wrapper.is-disabled) {
    background: rgba(255, 255, 255, 0.06);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
  }

  :deep(.el-select__prefix),
  :deep(.el-select__suffix) {
    color: rgba(255, 255, 255, 0.82);
  }

  :deep(.el-select__selection) {
    min-width: 0;
  }

  :deep(.el-select__selected-item),
  :deep(.el-select__placeholder) {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #fff;
  }

  :deep(.el-select__placeholder.is-transparent) {
    color: rgba(255, 255, 255, 0.72);
  }

  :deep(.el-select__caret),
  :deep(.svg-icon) {
    color: #fff !important;
  }

  :deep(.el-select__caret > svg) {
    width: 8px;
    height: 8px;
    transform: rotate(90deg);
  }
}

.el-select-dropdown.switch-org {
  border-radius: 4px;
  left: 220px !important;
  max-width: 400px;

  .option-group {
    max-width: 400px;

    // Element Plus uses v-show to hide groups with no matching options.
    &:not([style*='display: none']) + .option-group::before {
      content: '';
      display: block;
      height: 1px;
      margin: 6px 12px 0;
      background: var(--panel-border-color);
    }

    :deep(.el-select-group__title) {
      padding: 8px 18px 4px;
      color: var(--el-text-color-primary) !important;
      opacity: 0.73;
      font-size: 11px;
      font-weight: 600;
      line-height: 18px;
      letter-spacing: 0.03em;

      &:empty {
        display: none;
      }
    }

    :deep(.el-select-dropdown__item) {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 18px;
      height: 36px;
      font-size: 12px;

      &.is-hovering:not(.is-disabled, .is-selected) {
        @include mixin.sidebar-row-background;
      }

      &.is-selected {
        @include mixin.sidebar-row-active;
        font-weight: 400;
      }
    }
  }
}

.icon {
  cursor: pointer;
}

.line {
  width: 1px;
  margin-left: 5px;
  border: 0.5px solid #fff;
  opacity: 0.4;
}
</style>
