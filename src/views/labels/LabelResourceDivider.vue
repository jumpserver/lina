<template>
  <div
    class="resource-divider"
    :class="{
      'is-dragging': drag,
      'is-collapsed': collapsed,
      'at-end': split === 100,
      'is-pointer': pointerInteraction
    }"
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="$t('ResourceSelectUnselectedResources', { resource: $t('Resource') })"
    :aria-valuenow="Math.round(split * 10) / 10"
    aria-valuemin="0"
    aria-valuemax="100"
    @pointerdown="start"
    @dblclick.prevent="resetOnDoubleClick"
    @keydown.left.prevent="step(-5)"
    @keydown.right.prevent="step(5)"
    @keydown.home.prevent="split = 0"
    @keydown.end.prevent="split = 100"
    @keydown.enter.prevent="split = 50"
    @keydown.space.prevent="split = 50"
  >
    <svg
      class="resource-divider__grip"
      width="10"
      height="30"
      viewBox="0 0 10 30"
      aria-hidden="true"
    >
      <rect x=".5" y=".5" width="9" height="29" rx="4.5" />
      <circle v-for="y in [9, 15, 21]" :key="y" cx="5" :cy="y" r="1.25" fill="currentColor" />
    </svg>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onDeactivated, shallowRef, watch } from 'vue'
import inputModality from '@/components/Settings/inputModality'

defineOptions({ mixins: [inputModality] })

const emit = defineEmits(['change'])
const split = defineModel({ type: Number, required: true })
const edgeInset = defineModel('edgeInset', { type: Number, required: true })
const collapsed = computed(() => split.value === 0 || split.value === 100)
const drag = shallowRef(null)
let wasDrag = false

// A drag can cross the midpoint repeatedly. Publish only its final width.
watch(
  () => drag.value?.initial ?? split.value,
  (value) => emit('change', value)
)

onBeforeUnmount(stop)
onDeactivated(stop)

function start(event) {
  if (event.button !== 0 || !event.isPrimary || drag.value) return
  const handle = event.currentTarget
  const panel = handle.parentElement.getBoundingClientRect()
  const grip = handle.getBoundingClientRect()
  if (panel.width <= grip.width) return
  event.preventDefault()
  handle.focus({ preventScroll: true })
  handle.setPointerCapture(event.pointerId)
  // Capture release at the window even if the browser drops pointer capture
  // when the list disappears, or the mouse is over the dialog backdrop.
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  window.addEventListener('pointermove', move, options)
  window.addEventListener('pointerup', finish, options)
  window.addEventListener('pointercancel', cancel, options)
  window.addEventListener('blur', stop, { signal: controller.signal })
  wasDrag = false
  drag.value = {
    controller,
    id: event.pointerId,
    initial: split.value,
    x: event.clientX,
    y: event.clientY,
    left: panel.left + event.clientX - grip.left,
    width: panel.width - grip.width,
    gap: grip.width
  }
}

function clamp(value) {
  return Math.max(0, Math.min(100, value))
}

function updatePosition(event, session) {
  if (event.clientX !== session.x || Math.abs(event.clientY - session.y) > 3) wasDrag = true
  if (!wasDrag) return

  const x = event.clientX - session.left
  split.value = clamp((x / session.width) * 100)
  // When the last pixel of a column disappears, the grip still has one
  // gutter to travel before it reaches its resting place outside the list.
  const overhang = Math.max(-x, x - session.width)
  edgeInset.value = overhang >= 0 ? Math.max(0, session.gap - overhang) : 0
}

function move(event) {
  const session = drag.value
  if (event.pointerId !== session?.id) return
  updatePosition(event, session)
}

function finish(event) {
  const session = drag.value
  if (event.pointerId !== session?.id) return
  updatePosition(event, session)
  if (!wasDrag && collapsed.value) split.value = 50
  stop()
}

function stop() {
  drag.value?.controller.abort()
  drag.value = null
  edgeInset.value = 0
}

function cancel(event) {
  if (event.pointerId !== drag.value?.id) return
  if (event.pointerType !== 'mouse') split.value = drag.value.initial
  stop()
}

function resetOnDoubleClick() {
  if (!wasDrag) split.value = 50
}

function step(delta) {
  if (!drag.value) split.value = clamp(split.value + delta)
}
</script>

<style lang="scss" scoped>
.resource-divider {
  grid-area: 1 / 2;
  position: relative;
  display: grid;
  place-items: center;
  cursor: col-resize;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  outline: none;

  &__grip {
    pointer-events: none;
    color: var(--el-text-color-secondary);
    transition: color 0.15s;

    rect {
      stroke: var(--el-border-color);
      fill: var(--el-fill-color-light);
      transition:
        stroke 0.15s,
        fill 0.15s;
    }
  }
  @media (any-pointer: coarse) {
    &::after {
      content: '';
      position: absolute;
      width: 24px;
      height: 54px;
    }
  }
  &.is-collapsed {
    position: absolute;
    grid-area: auto;
    top: 50%;
    left: 0;
    width: var(--resource-column-gap);
    height: 54px;
    transform: translate(calc(-100% + var(--edge-inset)), -50%);

    &.at-end {
      left: 100%;
      transform: translate(calc(-1 * var(--edge-inset)), -50%);
    }
  }
  &:is(:hover, :focus-visible:not(.is-pointer), .is-dragging) &__grip {
    color: var(--el-text-color-regular);

    rect {
      stroke: var(--el-border-color-darker);
      fill: var(--el-fill-color);
    }
  }
  &:focus-visible:not(.is-pointer) &__grip {
    border-radius: 5px;
    outline: 1px solid currentColor;
  }
}
</style>
