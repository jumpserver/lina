import { ElDrawer } from 'element-plus'
import {
  defineComponent,
  h,
  mergeProps,
  nextTick,
  onBeforeUnmount,
  onDeactivated,
  ref,
  shallowRef,
  useId,
  watch
} from 'vue'

// Drawers can be siblings in Vue (for example a list's copy form and its detail
// drawer). Keep the visual stack independent of the CRUD action/route stack.
export function createDrawerLayer() {
  const stack = shallowRef([])

  return defineComponent({
    name: 'DrawerLayer',
    inheritAttrs: false,
    props: {
      modelValue: Boolean,
      direction: { type: String, default: 'rtl' },
      size: [Number, String],
      expanded: Boolean,
      resizable: { type: Boolean, default: undefined },
      modalClass: String,
      appendToBody: Boolean,
      closeOnPressEscape: { type: Boolean, default: true }
    },
    emits: ['update:modelValue', 'resize-end'],
    setup(props, { attrs, slots, expose, emit }) {
      const drawer = ref(null)
      const id = useId()
      const layerWidth = ref(null)
      const nested = ref(false)
      const drag = ref(null)
      const panel = () => document.querySelector(`[data-drawer-layer="${id}"]`)
      const layer = { panel }
      let observer
      let previousFocus

      function enter() {
        if (props.direction !== 'rtl' || stack.value.includes(layer)) return
        const parent = stack.value.at(-1)?.panel()
        if (parent) {
          nested.value = true
          previousFocus = parent.contains(document.activeElement)
            ? document.activeElement
            : parent.querySelector('[aria-expanded="true"]')
          // The saved width can differ from the rendered one (CSS limits, a
          // drag, a full-screen detail or a tablet rotating while a form is open).
          const measure = () => {
            const width = parent.getBoundingClientRect().width
            if (width) layerWidth.value = width
          }
          measure()
          observer = new ResizeObserver(measure)
          observer.observe(parent)
        }
        stack.value = [...stack.value, layer]
      }

      function stopFollowingParent() {
        observer?.disconnect()
        observer = null
      }

      function finishResize(event, width) {
        if (!nested.value) {
          emit('resize-end', event, width)
          return
        }
        // A nested resize belongs to this opening only. It must not reach the
        // form/detail persistence handlers or change the width of a covered panel.
        stopFollowingParent()
        layerWidth.value = width
      }

      function startDrag(event) {
        const handle = event.target
        if (
          props.direction !== 'rtl' ||
          (!nested.value && event.pointerType === 'mouse') ||
          !event.isPrimary ||
          event.button !== 0 ||
          drag.value ||
          !handle.classList.contains('el-drawer__dragger') ||
          handle.parentElement !== event.currentTarget
        ) {
          return
        }

        // Keep Element Plus mouse resizing for standalone drawers. A nested
        // drawer must not retain Element Plus's last drag across open cycles.
        event.preventDefault()
        handle.setPointerCapture(event.pointerId)
        drag.value = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: event.currentTarget.getBoundingClientRect().width,
          width: null
        }
      }

      function moveDrag(event) {
        const current = drag.value
        if (!current || current.pointerId !== event.pointerId) return
        const delta = current.startX - event.clientX
        if (current.width === null && Math.abs(delta) < 3) return
        const minimum = Math.min(current.startWidth, Math.max(100, window.innerWidth * 0.2))
        current.width = Math.round(
          Math.min(window.innerWidth, Math.max(minimum, current.startWidth + delta))
        )
      }

      function endDrag(event) {
        const current = drag.value
        if (!current || current.pointerId !== event.pointerId) return
        if (event.type === 'pointerup') {
          moveDrag(event)
          if (current.width !== null) finishResize(event, current.width)
        }
        drag.value = null
      }

      function leave() {
        const items = stack.value
        if (!items.includes(layer)) return
        const wasTop = items.at(-1) === layer
        stack.value = items.filter((item) => item !== layer)
        stopFollowingParent()
        drag.value = null
        layerWidth.value = null
        nested.value = false
        const parent = stack.value.at(-1)
        const trigger = previousFocus
        previousFocus = null
        if (!wasTop || !parent) return
        nextTick(() => {
          if (stack.value.at(-1) !== parent) return
          const target = parent.panel()
          if (!target || target.contains(document.activeElement)) return
          const focus = target.contains(trigger)
            ? trigger
            : target.querySelector('.el-drawer__sr-focus')
          focus?.focus({ preventScroll: true })
        })
      }

      // An initially visible ElDrawer skips its open event. Do not unmask a
      // parent on a request to close: a dirty form may still veto that request.
      watch(
        () => props.modelValue,
        (open) => {
          if (open) enter()
        },
        { immediate: true }
      )
      onDeactivated(() => {
        if (!stack.value.includes(layer)) return
        leave()
        emit('update:modelValue', false)
      })
      onBeforeUnmount(leave)
      expose({ handleClose: () => drawer.value?.handleClose() })
      return () => {
        const covered = stack.value.includes(layer) && stack.value.at(-1) !== layer
        const modalClass = [
          props.modalClass,
          covered && 'drawer-layer-covered',
          nested.value && 'drawer-layer-nested'
        ]
          .filter(Boolean)
          .join(' ')
        return h(
          ElDrawer,
          mergeProps(attrs, {
            ref: drawer,
            modelValue: props.modelValue,
            direction: props.direction,
            size: props.expanded ? '100%' : (drag.value?.width ?? layerWidth.value ?? props.size),
            resizable: !props.expanded && (props.resizable ?? nested.value),
            class: { 'is-dragging': !!drag.value },
            onPointerdown: startDrag,
            onPointermove: moveDrag,
            onPointerup: endDrag,
            onPointercancel: endDrag,
            onLostpointercapture: endDrag,
            onResizeEnd: finishResize,
            appendToBody: props.appendToBody || nested.value,
            modalClass,
            'data-drawer-layer': id,
            inert: covered,
            closeOnPressEscape: !covered && props.closeOnPressEscape,
            'onUpdate:modelValue': (value) => emit('update:modelValue', value),
            onClosed: leave
          }),
          slots
        )
      }
    }
  })
}
