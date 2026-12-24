<template>
  <el-select
    ref="select"
    :aria-label="$t('ChangeOrganization')"
    :disabled="$route.meta?.disableOrgsChange === true"
    :model-value="currentOrgId"
    :placeholder="$tc('Select')"
    :suffix-icon="OrganizationChevron"
    class="org-select"
    popper-class="switch-org"
    @pointerdown="toggleOnMousePress"
    @click.capture="skipMouseClick"
    @change="changeOrg"
    @visible-change="handleVisibility"
  >
    <template #prefix>
      <svg-icon :icon-class="orgIcon(currentOrg)" />
    </template>
    <template v-if="showOrgSearch" #header>
      <span class="org-menu-width" aria-hidden="true">{{ organizationLabels }}</span>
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
      </el-option>
    </el-option-group>
  </el-select>
</template>

<script>
import { mapGetters } from 'vuex'
import OrganizationChevron from './OrganizationChevron.vue'
import orgUtil from '@/utils/jms/org'

const orgIcons = {
  global: 'language-globe',
  system: 'nav-system-org',
  default: 'nav-default-org',
  regular: 'nav-buildings'
}
const orgNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function orgType(org) {
  if (org.is_root || org.id === orgUtil.GLOBAL_ORG_ID) return 'global'
  if (org.is_system || org.id === orgUtil.SYSTEM_ORG_ID) return 'system'
  if (org.is_default || org.id === orgUtil.DEFAULT_ORG_ID) return 'default'
  return 'regular'
}

export default {
  setup() {
    return { OrganizationChevron }
  },
  data() {
    return {
      query: '',
      handledMousePress: false
    }
  },
  computed: {
    ...mapGetters(['currentOrg', 'usingOrgs', 'currentViewRoute']),
    showOrgSearch() {
      return this.usingOrgs.length >= 5
    },
    // Keep the menu width stable while the list is filtered.
    organizationLabels() {
      return this.usingOrgs.map((org) => org.name).join('\n')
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
            icon: 'list-settings',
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
      const groups = { global: [], system: [], default: [], selected: [], regular: [] }
      const currentId = this.currentOrgId
      for (const org of this.usingOrgs) {
        const type = orgType(org)
        const group = type === 'regular' && org.id === currentId ? 'selected' : type
        groups[group].push(org)
      }
      groups.regular.sort((a, b) => orgNameCollator.compare(a.name, b.name))
      return {
        label: this.currentViewRoute.name === 'workbench' ? '' : this.$t('ChangeOrganization'),
        options: [
          ...groups.global,
          ...groups.system,
          ...groups.default,
          ...groups.selected,
          ...groups.regular
        ]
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
    showOrgSearch(visible) {
      if (!visible) this.query = ''
    },
    query() {
      // A filtered list may be shorter than the previous keyboard selection.
      this.$refs.select.states.hoveringIndex = -1
    }
  },
  methods: {
    // Toggle on press, then skip the matching click. Touch and keyboard keep native activation.
    toggleOnMousePress(event) {
      this.handledMousePress = event.pointerType === 'mouse' && event.button === 0 && !event.ctrlKey
      if (!this.handledMousePress) return
      event.preventDefault()
      this.$refs.select.toggleMenu()
    },
    skipMouseClick(event) {
      if (this.handledMousePress && event.detail) event.stopPropagation()
      this.handledMousePress = false
    },
    handleVisibility(open) {
      if (!open) {
        this.query = ''
      } else if (!this.$hideButtonTooltips) {
        this.$nextTick(() => (this.$refs.search || this.$refs.select)?.focus())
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
      return org ? orgIcons[orgType(org)] : orgIcons.regular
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
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

$height: var(--nav-control-height, 28px);

.org-menu-width {
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  white-space: pre;
  font-size: 12px;
  padding-inline: 31px;
}

.org-action-arrow {
  flex: none;
  font-size: 16px;
  visibility: hidden;
  opacity: 0.65;

  .el-select-dropdown__item:hover & {
    visibility: visible;
  }
}

.org-select {
  display: flex;
  width: fit-content;
  min-width: min(100%, var(--organization-min-width, 150px));
  max-width: 100%;
  align-items: center;
  line-height: $height;

  :deep(.el-select__wrapper) {
    width: 100%;
    display: inline-flex;
    height: $height;
    padding: 0 10px;
    gap: 10px;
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

  :deep(.el-select__prefix .svg-icon) {
    font-size: 15px;
  }

  :deep(.el-select__selection) {
    min-width: 0;
  }

  :deep(.el-select__placeholder) {
    position: static;
    transform: none;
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

  :deep(.el-select__caret) {
    font-size: 14px;
    transform: none;
  }
}

.el-select-dropdown.switch-org {
  border-radius: 4px;

  .option-group {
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
      height: var(--org-menu-row-height);
      line-height: 16px;
      font-size: 12px;

      &.is-selected {
        @include mixin.sidebar-row-active;
        font-weight: 400;
      }

      &:not(.is-disabled):is(:active, .is-hovering:not(.is-selected), .is-hovering:hover) {
        @include mixin.sidebar-row-background(var(--dropdown-item-bg));
      }
    }
  }
}
</style>
