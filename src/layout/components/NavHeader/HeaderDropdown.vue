<template>
  <el-dropdown
    v-bind="rowActionMenuProps"
    ref="dropdown"
    :popper-class="['nav-header-dropdown', 'header-menu-popper', popperClass]"
    :trigger="menuTrigger"
    :show-timeout="50"
    :hide-timeout="150"
    @visible-change="handleVisibleChange"
  >
    <button
      ref="trigger"
      type="button"
      class="el-dropdown-link header-menu-trigger"
      :aria-label="label"
      @pointerenter="menuTrigger = $event.pointerType === 'mouse' ? 'hover' : 'click'"
      @click="handleTriggerClick"
    >
      <slot />
    </button>
    <template #dropdown><slot name="dropdown" /></template>
  </el-dropdown>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { rowActionMenuProps } from '@/components/Table/actionMenu'

defineProps({
  label: { type: String, required: true },
  popperClass: { type: String, default: '' }
})

const dropdown = ref(null)
const trigger = ref(null)
const menuTrigger = ref('hover')

function handleClose() {
  dropdown.value.handleClose()
}

// WebKit may skip the click after a tap on non-interactive content.
function closeOnOutsideTouch({ pointerType, target }) {
  if (pointerType !== 'touch' || trigger.value.contains(target)) return
  const menu = dropdown.value.contentRef?.closest('.header-menu-popper')
  if (!menu?.contains(target)) handleClose()
}

function handleVisibleChange(visible) {
  if (visible) document.addEventListener('pointerdown', closeOnOutsideTouch, true)
  else document.removeEventListener('pointerdown', closeOnOutsideTouch, true)
}

onBeforeUnmount(() => handleVisibleChange(false))

function focusTrigger() {
  trigger.value.focus({ preventScroll: true })
}

function handleTriggerClick() {
  // Mouse clicks only open the menu. Element Plus handles tap-to-toggle on touchscreens.
  if (menuTrigger.value === 'hover' && trigger.value.getAttribute('aria-expanded') !== 'true') {
    dropdown.value.handleOpen()
  }
}

defineExpose({ handleClose, focusTrigger })
</script>

<style scoped>
.header-menu-trigger {
  position: relative;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
}
</style>

<style>
/* Cover the action menu's 4px offset and 1px border during pointer travel. */
.header-menu-popper::before {
  content: '';
  position: absolute;
  inset-inline: 0;
  height: 5px;
}

.header-menu-popper[data-popper-placement^='bottom']::before {
  bottom: 100%;
}

.header-menu-popper[data-popper-placement^='top']::before {
  top: 100%;
}
</style>
