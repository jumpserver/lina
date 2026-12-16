<template>
  <el-dropdown
    ref="dropdown"
    :popper-class="['nav-header-dropdown', 'header-menu-popper', popperClass]"
    :trigger="triggerAction ? 'hover' : menuTrigger"
    :show-timeout="50"
    :hide-timeout="150"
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
import { ref } from 'vue'

const props = defineProps({
  label: { type: String, required: true },
  popperClass: { type: String, default: '' },
  triggerAction: { type: Function, default: null }
})

const dropdown = ref(null)
const trigger = ref(null)
const menuTrigger = ref('hover')

function handleClose() {
  dropdown.value.handleClose()
}

function focusTrigger() {
  trigger.value.focus({ preventScroll: true })
}

function handleTriggerClick() {
  if (props.triggerAction) {
    handleClose()
    props.triggerAction()
    return
  }
  // Element Plus only applies its hover delays with a single hover trigger.
  if (menuTrigger.value !== 'hover') return
  if (trigger.value.getAttribute('aria-expanded') === 'true') {
    handleClose()
  } else {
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
/* Cover the popper's 12px offset and its 1px border during pointer travel. */
.header-menu-popper::before {
  content: '';
  position: absolute;
  inset-inline: 0;
  height: 13px;
}

.header-menu-popper[data-popper-placement^='bottom']::before {
  bottom: 100%;
}

.header-menu-popper[data-popper-placement^='top']::before {
  top: 100%;
}
</style>
