<template>
  <li class="x-tree-tools__divider" role="separator" />
  <li ref="entry" class="tree-settings-submenu" :class="entryClass">
    <el-dropdown
      ref="dropdown"
      v-bind="treeDropdownProps"
      :trigger="trigger"
      :show-timeout="60"
      :hide-timeout="60"
      placement="right-start"
      max-height="calc(100dvh - 18px)"
      :popper-options="submenuPopperOptions"
      :append-to="parentMenu"
      :hide-on-click="false"
      :persistent="false"
      :popper-class="['x-tree-tools-popper tree-settings-submenu-popper', popperClass].join(' ')"
    >
      <button
        type="button"
        class="el-dropdown-menu__item tree-settings-submenu__trigger"
        :class="triggerClass"
        @pointerenter="trigger = $event.pointerType === 'mouse' ? 'hover' : 'click'"
        @mousedown.prevent
        @keydown.right.stop.prevent="dropdown?.handleOpen()"
      >
        <span class="x-tree-tools__icon"><svg-icon :icon-class="icon" /></span>
        <span>{{ title }}</span>
        <el-icon class="x-tree-tools__arrow"><ArrowRight /></el-icon>
      </button>
      <template #dropdown>
        <el-dropdown-menu
          v-bind="submenuProps"
          class="x-tree-tools__menu"
          :aria-label="title"
          @focus.self="focusCheckedOption"
        >
          <TreeSettingsGroup :toggle-icon="icon" v-bind="$attrs" :title="groupTitle || title" />
          <slot />
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </li>
</template>

<script setup>
import { computed, ref, useTemplateRef } from 'vue'
import { focusCheckedOption, treeDropdownProps, treeMenuProps } from './dropdown'
import TreeSettingsGroup from './TreeSettingsGroup.vue'

defineOptions({ inheritAttrs: false })
defineProps({
  icon: { type: String, required: true },
  title: { type: String, required: true },
  groupTitle: { type: String, default: '' },
  entryClass: { type: String, default: '' },
  triggerClass: { type: String, default: '' },
  popperClass: { type: String, default: '' }
})

// Keep the child popper beside the parent scroller. Appending to document.body
// makes the parent treat a click inside the child as an outside click.
const entry = useTemplateRef('entry')
const dropdown = useTemplateRef('dropdown')
const trigger = ref('hover')
const parentMenu = computed(() => entry.value?.closest('.el-popper'))
// A tall menu may not fit above or below its trigger on short screens.
const submenuPopperOptions = {
  modifiers: [
    ...treeDropdownProps.popperOptions.modifiers,
    { name: 'flip', options: { fallbackPlacements: ['bottom', 'top', 'left-start'] } },
    { name: 'preventOverflow', options: { padding: 8, altAxis: true, tether: false } }
  ]
}
const submenuProps = {
  ...treeMenuProps,
  onKeydownCapture(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'Escape') {
      return treeMenuProps.onKeydownCapture(event)
    }
    event.preventDefault()
    event.stopPropagation()
    dropdown.value?.handleClose()
    entry.value?.querySelector('button')?.focus({ preventScroll: true })
  }
}
</script>

<style lang="scss">
// Keep the submenu open across the 12px popper offset and its border.
.tree-settings-submenu-popper {
  &[data-popper-placement^='right']::before,
  &[data-popper-placement^='left']::before {
    content: '';
    position: absolute;
    inset-block: 0;
    width: 13px;
  }

  &[data-popper-placement^='right']::before {
    right: 100%;
  }

  &[data-popper-placement^='left']::before {
    left: 100%;
  }
}
</style>

<style lang="scss" scoped>
.x-tree-tools__divider {
  opacity: 0.65;

  @media (min-resolution: 2dppx) {
    transform: scaleY(0.5);
    transform-origin: top;
  }
}

.tree-settings-submenu {
  list-style: none;

  :deep(.el-dropdown) {
    width: 100%;
  }

  .tree-settings-submenu__trigger {
    border: 0;

    &[aria-expanded='true'] {
      background: var(--dropdown-item-bg);
    }
  }
}
</style>
