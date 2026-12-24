<template>
  <div ref="toolbar" class="settings-action-strip">
    <div ref="items" class="settings-action-strip__items settings-form-actions">
      <slot />
    </div>
    <span
      ref="more"
      class="settings-action-strip__more"
      :style="{ insetInlineStart: moreOffset + 'px' }"
    >
      <el-dropdown
        v-if="overflow.length"
        ref="dropdown"
        placement="top-start"
        trigger="click"
        @command="runAction"
        @keydown.esc="closeMenu"
      >
        <el-button
          v-button-tooltip="$t('MoreActions')"
          size="small"
          class="settings-reset-action"
          :aria-label="$t('MoreActions')"
        >
          <el-icon><MoreFilled /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu @keydown.capture.esc="closeMenu">
            <el-dropdown-item
              v-for="action in overflow"
              :key="action.index"
              :command="action.button"
              :disabled="action.button.disabled"
            >
              <span v-button-tooltip="action.hint">{{ action.label }}</span>
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </span>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

const toolbar = ref(null)
const items = ref(null)
const more = ref(null)
const dropdown = ref(null)
const overflow = shallowRef([])
const moreOffset = ref(0)
let sizeObserver, contentObserver

function measure() {
  const available = toolbar.value?.getBoundingClientRect().width
  if (!available) return

  // Keep the original actions mounted and measurable. Some own dialogs or
  // pending requests, and disabled buttons can be wrapped in a tooltip.
  const controls = [...items.value.children].filter(
    (el) => el.matches('button, .form-action-hint') && el.getClientRects().length
  )
  const gap = parseFloat(getComputedStyle(items.value).columnGap)
  const needsMenu = items.value.getBoundingClientRect().width > available
  const limit = available - more.value.offsetWidth - gap
  const hidden = []
  let used = 0
  let moveFocus = false
  for (const [index, el] of controls.entries()) {
    const end = used + (index ? gap : 0) + el.getBoundingClientRect().width
    const hide = needsMenu && (hidden.length > 0 || end > limit)
    if (hide && el.contains(document.activeElement)) moveFocus = true
    el.toggleAttribute('data-overflowed', hide)
    if (hide) {
      const button = el.matches('button') ? el : el.querySelector('button')
      hidden.push({
        index,
        button,
        label: button.getAttribute('aria-label') || button.textContent.trim(),
        hint:
          el.getAttribute('data-action-hint') ||
          el.getAttribute('title') ||
          (el !== button ? el.getAttribute('aria-label') : '')
      })
    } else {
      used = end
    }
  }
  moreOffset.value = used ? used + gap : 0
  overflow.value = hidden
  if (moveFocus) nextTick(() => more.value?.querySelector('button')?.focus())
}

function runAction(button) {
  if (items.value.contains(button) && !button.disabled) button.click()
}

function closeMenu() {
  dropdown.value?.handleClose()
  more.value?.querySelector('button')?.focus()
}

onMounted(() => {
  sizeObserver = new ResizeObserver(measure)
  sizeObserver.observe(toolbar.value)
  sizeObserver.observe(items.value)
  contentObserver = new MutationObserver(measure)
  contentObserver.observe(items.value, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['disabled', 'aria-label', 'data-action-hint', 'title', 'class', 'style']
  })
  measure()
})
onBeforeUnmount(() => {
  sizeObserver?.disconnect()
  contentObserver?.disconnect()
})
</script>

<style scoped>
.settings-action-strip {
  --settings-action-padding-inline: 16px;
  --settings-action-font-size: 13px;
  position: relative;
  display: flex;
  align-items: center;
  flex: 0 1 auto;
  min-width: 0;
  overflow: clip;
  overflow-clip-margin: 2px;
}
.settings-action-strip__items {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: none;
  width: max-content;
}
.settings-action-strip__items :deep([data-overflowed]) {
  visibility: hidden;
  transition: none;
}
.settings-action-strip__more {
  position: absolute;
  display: flex;
  width: 30px;
}
.settings-action-strip__more .el-button {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: var(--list-corner-radius, 4px);
}
@container settings-card (max-width: 350px) {
  .settings-action-strip__items {
    gap: 12px;
  }
}
</style>
