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
      modalClass: String,
      appendToBody: Boolean,
      closeOnPressEscape: { type: Boolean, default: true }
    },
    emits: ['update:modelValue'],
    setup(props, { attrs, slots, expose, emit }) {
      const drawer = ref(null)
      const id = useId()
      const inheritedWidth = ref(null)
      const nested = ref(false)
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
            if (width) inheritedWidth.value = width
          }
          measure()
          observer = new ResizeObserver(measure)
          observer.observe(parent)
        }
        stack.value = [...stack.value, layer]
      }

      function releaseWidth() {
        observer?.disconnect()
        observer = null
        inheritedWidth.value = null
      }

      function leave() {
        const items = stack.value
        if (!items.includes(layer)) return
        const wasTop = items.at(-1) === layer
        stack.value = items.filter((item) => item !== layer)
        releaseWidth()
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
      watch(() => props.size, releaseWidth)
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
            size: inheritedWidth.value ?? props.size,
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
