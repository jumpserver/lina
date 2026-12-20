<template>
  <div ref="root" class="edge-panel" :class="{ 'is-floating': floating, 'is-open': open }">
    <button
      v-if="floating"
      ref="trigger"
      class="edge-panel__toggle"
      type="button"
      :aria-controls="id"
      :aria-expanded="open"
      :aria-label="label"
      @click="toggle"
    >
      <svg-icon :icon-class="icon" aria-hidden="true" />
      <span class="edge-panel__label" aria-hidden="true">{{ label }}</span>
    </button>
    <div
      :id="id"
      ref="surface"
      class="edge-panel__surface"
      :inert="floating && !open"
      :role="floating ? 'region' : undefined"
      :aria-label="floating ? label : undefined"
    >
      <slot />
    </div>
  </div>
</template>

<script setup>
import { onDeactivated, onBeforeUnmount, ref, useId, watch } from 'vue'

// A folded side panel: a narrow rail that opens its content over the page on click.
const props = defineProps({
  floating: Boolean,
  // With room to dock the content, the rail asks the owner to expand it in place.
  expandInline: Boolean,
  icon: { type: String, required: true },
  label: { type: String, required: true }
})
const emit = defineEmits(['expand'])
const id = useId()
const root = ref()
const surface = ref()
const trigger = ref()
const open = ref(false)

function close() {
  open.value = false
}

function toggle() {
  if (props.expandInline) {
    close()
    return emit('expand')
  }
  open.value = !open.value
}

// Selects, context menus and confirmations are teleported outside the panel.
function isChildOverlay(target) {
  const layer = target?.closest?.(
    '.el-overlay, .el-popper, .el-message-box__wrapper, [role="menu"]'
  )
  return layer && !layer.contains(root.value)
}

function outside(event) {
  if (!root.value.contains(event.target) && !isChildOverlay(event.target)) close()
}

function escape(event) {
  if (event.key !== 'Escape' || event.isComposing || isChildOverlay(event.target)) return
  if (
    surface.value.querySelector(
      '[aria-expanded="true"][aria-haspopup], .el-select[aria-expanded="true"], .el-select [aria-expanded="true"]'
    )
  ) {
    return
  }
  event.stopPropagation()
  event.preventDefault()
  close()
  trigger.value?.focus({ preventScroll: true })
}

watch(open, (visible, _, onCleanup) => {
  if (!visible) return
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('keydown', escape, true)
  onCleanup(() => {
    document.removeEventListener('pointerdown', outside, true)
    document.removeEventListener('keydown', escape, true)
  })
})
watch(() => [props.floating, props.expandInline], close)
onDeactivated(close)
onBeforeUnmount(close)
</script>

<style lang="scss" scoped>
.edge-panel,
.edge-panel__surface {
  display: contents;
}

.edge-panel.is-floating {
  --edge-size: 24px;
  position: relative;
  display: block;
  flex: none;
  width: var(--edge-size);
  margin-left: var(--tree-edge-offset, 0);
  margin-right: 6px;
  z-index: 12;
  pointer-events: none;

  .edge-panel__toggle {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    padding: 10px 0;
    box-sizing: border-box;
    color: var(--el-text-color-regular);
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color);
    border-radius: 0 6px 6px 0;
    box-shadow: 0 2px 6px rgb(0 0 0 / 6%);
    cursor: pointer;
    font: inherit;
    pointer-events: auto;

    .svg-icon {
      width: 16px;
      height: 16px;
    }

    &:hover,
    &:focus-visible,
    &[aria-expanded='true'] {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      border-color: var(--el-color-primary-light-5);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }
  }

  .edge-panel__label {
    writing-mode: vertical-rl;
    line-height: 1;
    font-size: 12px;
    white-space: nowrap;
    max-height: 100px;
    text-overflow: ellipsis;
    overflow: hidden;
  }

  // Keep the dropdown anchor in place until its teleported menu finishes closing.
  .edge-panel__surface {
    display: block;
    visibility: hidden;
    opacity: 0;
    pointer-events: none;
    position: absolute;
    box-sizing: border-box;
    top: 0;
    left: calc(100% - 1px);
    width: min(310px, 100cqw - var(--edge-size));
    height: 100%;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-light);
    border-radius: 7px;
    box-shadow: 0 4px 18px rgb(0 0 0 / 14%);
    overflow: hidden;
    overscroll-behavior: contain;
  }

  &.is-open {
    z-index: 13;

    .edge-panel__toggle {
      z-index: 1;
    }

    .edge-panel__surface {
      visibility: visible;
      opacity: 1;
      pointer-events: auto;
    }
  }
}
</style>
