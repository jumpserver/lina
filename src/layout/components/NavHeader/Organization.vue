<template>
  <el-select
    ref="select"
    v-button-tooltip.verbatim="{ content: organizationTooltip }"
    :class="{ 'is-compact': compact }"
    :aria-label="$t('ChangeOrganization')"
    :disabled="disabled"
    :model-value="currentOrgId"
    :placeholder="$tc('Select')"
    :suffix-icon="TreeChevron"
    :show-arrow="false"
    :offset="menuOffset"
    placement="bottom-start"
    class="org-select"
    popper-class="switch-org"
    @pointerdown="toggleOnMousePress"
    @click.capture="skipMouseClick"
    @keydown.capture="followNavigation"
    @change="handleSelection"
    @visible-change="handleVisibility"
  >
    <template #prefix>
      <svg-icon :icon-class="orgIcon(currentOrg)" />
    </template>
    <template #label="{ label }">
      <span ref="orgName" class="org-select-name">{{ label }}</span>
    </template>
    <template #header>
      <span class="org-menu-width" aria-hidden="true">
        <span class="org-label-width">{{ organizationLabels }}</span>
        <span v-if="showOrgSearch">{{ $t('SearchAndSwitchOrganization') }}</span>
        <span v-for="action in orgActions" :key="action.route" class="org-label-width">
          {{ action.label }}
        </span>
      </span>
      <el-input
        v-if="showOrgSearch"
        ref="search"
        v-model="query"
        :aria-label="$t('SearchAndSwitchOrganization')"
        :placeholder="$t('SearchAndSwitchOrganization')"
        :clearable="!!query"
        @keydown="handleSearchKeydown"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
    </template>
    <el-option-group
      v-if="filteredOrgs.length"
      ref="choices"
      class="org-choices"
      :style="{ '--org-min-rows': Math.min(filteredOrgs.length, 3) }"
      role="group"
      :aria-label="$t('ChangeOrganization')"
    >
      <el-option
        v-for="item in filteredOrgs"
        :key="item.id"
        class="org-option"
        :disabled="item.disabled"
        :label="item.name"
        :value="item.id"
        @mouseleave="clearOptionHover"
      >
        <svg-icon class="org-option-icon" :icon-class="item.icon || orgIcon(item)" />
        <span
          v-button-tooltip.overflow="{ content: item.name, hideOnScroll: true }"
          class="text-overflow"
        >
          {{ item.name }}
        </span>
        <svg-icon
          v-if="item.id === currentOrgId"
          class="org-check"
          icon-class="tree-check"
          aria-hidden="true"
        />
      </el-option>
    </el-option-group>
    <el-option-group
      v-if="!searchTerm && orgActions.length"
      class="org-actions"
      role="group"
      :aria-label="$t('QuickActions')"
    >
      <el-option
        v-for="action in orgActions"
        :key="action.route"
        class="org-action"
        :value="action.route"
        :label="action.label"
        :disabled="action.disabled"
        @mouseleave="clearOptionHover"
      >
        <svg-icon class="org-option-icon" :icon-class="action.icon" aria-hidden="true" />
        <span>{{ action.label }}</span>
        <svg-icon class="org-action-arrow" icon-class="nav-back" aria-hidden="true" />
      </el-option>
    </el-option-group>
  </el-select>
</template>

<script>
import { mapGetters } from 'vuex'
import orgUtil from '@/utils/jms/org'
import TreeChevron from '@/components/Tree/TreeChevron.vue'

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
  props: {
    compact: Boolean,
    menuOffset: { type: Number, default: 4 }
  },
  setup() {
    return { TreeChevron }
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
    disabled() {
      return this.$route.meta?.disableOrgsChange === true
    },
    orgActions() {
      if (this.currentViewRoute.name !== 'console') return []
      // Parent permissions can also exclude a destination from the router.
      const actions = [
        {
          route: 'OrganizationCreate',
          icon: 'nav-building-plus',
          disabled: !this.$router.hasRoute('OrganizationCreate'),
          label: this.$t('OrganizationCreate')
        },
        {
          route: 'OrganizationList',
          icon: 'list-settings',
          disabled: !this.$router.hasRoute('OrganizationList'),
          label: this.$t('OrganizationManage')
        }
      ]
      return actions.every((item) => item.disabled) ? [] : actions
    },
    orderedOrgs() {
      const groups = { global: [], system: [], default: [], selected: [], regular: [] }
      const currentId = this.currentOrgId
      for (const org of this.usingOrgs) {
        const type = orgType(org)
        const group = type === 'regular' && org.id === currentId ? 'selected' : type
        groups[group].push(org)
      }
      groups.regular.sort((a, b) => orgNameCollator.compare(a.name, b.name))
      return [
        ...groups.global,
        ...groups.system,
        ...groups.default,
        ...groups.selected,
        ...groups.regular
      ]
    },
    searchTerm() {
      return this.query.trim().toLowerCase()
    },
    filteredOrgs() {
      if (!this.searchTerm) return this.orderedOrgs
      return this.orderedOrgs.filter((org) => org.name.toLowerCase().includes(this.searchTerm))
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
    query: {
      // Wait for the filtered options to register before picking the first enabled result.
      flush: 'post',
      handler() {
        const select = this.$refs.select
        select.states.hoveringIndex = -1
        if (!select.expanded) return
        this.$refs.choices?.$el.scrollTo(0, 0)
        if (this.searchTerm) select.navigateOptions('next')
      }
    }
  },
  methods: {
    organizationTooltip() {
      if (this.compact) return this.currentOrg?.name
      const label = this.$refs.orgName
      return label && label.scrollWidth > label.clientWidth ? label.textContent : ''
    },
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
        return
      }
      this.$refs.choices?.$el.scrollTo(0, 0)
      if (!this.$hideButtonTooltips) {
        this.$nextTick(() => (this.$refs.search || this.$refs.select)?.focus())
      }
    },
    clearOptionHover(event) {
      // Element Plus shares the hover index with keyboard navigation.
      const select = this.$refs.select
      if (select.hoverOption?.$el === event.currentTarget) select.states.hoveringIndex = -1
    },
    followNavigation(event) {
      // Both groups share one keyboard order, but only the organization list scrolls.
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) return
      requestAnimationFrame(() => {
        const select = this.$refs.select
        if (select?.expanded) select.hoverOption?.$el?.scrollIntoView({ block: 'nearest' })
      })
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
        this.followNavigation(event)
      }
    },
    orgIcon(org) {
      return org ? orgIcons[orgType(org)] : orgIcons.regular
    },
    handleSelection(value) {
      const action = this.orgActions.find((item) => item.route === value)
      if (action) {
        this.$router.push({ name: action.route })
        return
      }
      const org = this.usingOrgs.find((item) => item.id === value)
      if (org) orgUtil.changeOrg(org, true, this)
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

$height: var(--nav-control-height, 28px);

.org-select {
  --org-control-bg: rgb(255 255 255 / 8%);
  --org-control-hover-bg: rgb(255 255 255 / 14%);

  display: flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  line-height: $height;

  :deep(.el-select__wrapper) {
    width: 100%;
    height: $height;
    padding: 0 10px;
    gap: 10px;
    border-radius: var(--nav-control-radius, 2px);
    background: var(--org-control-bg);
    box-shadow: none;
    transition: background-color 0.2s ease;
  }

  :deep(.el-select__wrapper.is-hovering:not(.is-disabled)),
  :deep(.el-select__wrapper.is-focused) {
    background: var(--org-control-hover-bg);
    box-shadow: none;
  }

  :deep(.el-select__wrapper.is-disabled) {
    opacity: 0.7;
    box-shadow: none;
  }

  :deep(.el-select__prefix .svg-icon) {
    font-size: 15px;
  }

  :deep(.el-select__selection) {
    min-width: 0;
  }

  :deep(.el-select__placeholder) {
    position: static;
    z-index: auto;
    transform: none;
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #fff;
  }

  .org-select-name {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  :deep(.el-select__caret) {
    @include mixin.menu-chevron;

    color: #fff;
    font-size: 12px;
    transform: none;
    // Match the label immediately. Only the SVG rotates.
    transition: none;
  }

  :deep(.el-select__caret.is-reverse > svg) {
    transform: rotate(-90deg);
  }
}

.org-choices {
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: calc(var(--org-min-rows) * var(--org-menu-row-height));
  max-height: calc(7 * var(--org-menu-row-height));
}

.org-actions {
  flex: none;
}

html:not(.dark) .switch-org .org-option:not(.is-disabled) .text-overflow {
  color: color-mix(in srgb, var(--el-text-color-primary) 30%, var(--el-text-color-regular));
}

.org-choices + .org-actions::before {
  content: '';
  display: block;
  height: 1px;
  margin-block: var(--org-section-gap);
  margin-inline: var(--org-inset);
  background-color: var(--panel-border-color);
}

// Measure the unfiltered labels so the menu stays the same width while typing.
.org-menu-width {
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  white-space: pre;
  font-size: 12px;
  padding-inline: var(--org-field-padding);

  > span {
    display: block;
    padding-inline-end: var(--org-column-step);
  }

  .org-label-width {
    padding-inline-start: var(--org-column-step);
  }
}

.el-select-dropdown.switch-org .el-select-dropdown__item {
  display: grid;
  grid-template-columns: var(--org-icon-size) minmax(0, 1fr) var(--org-icon-size);
  align-items: center;
  text-align: start;
  gap: var(--org-gap);
  padding-inline: var(--org-row-padding)
    calc(var(--org-row-padding) - var(--org-scrollbar-width, 0px));
  height: var(--org-menu-row-height);
  line-height: 16px;
  font-size: 12px;
  background: transparent;

  &.org-action {
    min-height: var(--org-menu-row-height);
    height: auto;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .org-action-arrow {
    justify-self: center;
    transform: rotate(180deg);
    opacity: 0.7;
  }

  &.is-selected {
    color: var(--el-text-color-regular);
    font-weight: 400;
  }

  .org-check {
    justify-self: center;
    font-size: var(--org-check-size);
    color: var(--el-text-color-regular);
  }

  &.is-selected,
  &:not(.is-disabled):is(:hover, :active, .is-hovering) {
    @include mixin.sidebar-row-background(var(--dropdown-item-bg));
  }
}
</style>
