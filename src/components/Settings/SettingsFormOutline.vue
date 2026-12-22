<template>
  <div ref="outline" class="settings-form-outline" :hidden="visibleSections.length < 2">
    <nav ref="links" :aria-label="$t('OnThisPage')">
      <button
        v-for="section in visibleSections"
        :key="section.headingId"
        type="button"
        :aria-controls="section.headingId"
        :aria-current="current === section.headingId ? 'location' : undefined"
        @click="jumpTo(section)"
      >
        <span>{{ section.title }}</span>
      </button>
    </nav>
  </div>
</template>

<script setup>
import {
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  shallowRef,
  watch
} from 'vue'

const props = defineProps({ sections: { type: Set, required: true } })
const outline = ref(null)
const links = ref(null)
const visibleSections = shallowRef([])
const current = ref('')
let panel, scroller, scrollTarget, observer, frame, selection
let titleHighlight

function scrollTopEdge() {
  return scroller === document.scrollingElement
    ? 0
    : scroller.getBoundingClientRect().top + scroller.clientTop
}

function updateCurrent() {
  frame = null
  if (!outline.value.offsetWidth) {
    selection = null
    return
  }
  const top = scrollTopEdge()
  const sections = visibleSections.value
  // Several short sections can be visible at once. Keep the clicked item
  // highlighted until the user scrolls away or the section disappears.
  if (selection?.scrollTop === scroller.scrollTop && sections.includes(selection.section)) return
  selection = null
  // A sticky heading can stay at the top as its section scrolls past it.
  const active = sections.findLast(
    (section) => section.$refs.heading?.getBoundingClientRect().top <= top + 1
  )
  const remaining = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
  const atEnd = scroller.scrollTop > 0 && remaining <= 1
  current.value = (atEnd ? sections.at(-1) : active || sections[0])?.headingId
}

function scheduleUpdate() {
  if (frame == null) frame = requestAnimationFrame(updateCurrent)
}

async function jumpTo(section) {
  section.expand()
  await nextTick()
  const element = section.$el
  if (!observer || !element?.getClientRects().length) return

  const viewportTop = scrollTopEdge()
  const viewportBottom = viewportTop + scroller.clientHeight
  const bounds = panel.getBoundingClientRect()
  if (bounds.top < viewportTop - 1 || bounds.bottom > viewportBottom + 1) {
    // The scrollport clamps at its natural end, keeping the last fields and
    // the action bar together. Measure the section, even if its heading is sticky.
    const inset = parseFloat(getComputedStyle(element).scrollMarginBlockStart) || 0
    scroller.scrollTop += element.getBoundingClientRect().top - viewportTop - inset
  }

  selectTarget(element)
  titleHighlight = section.highlightTitle()
}

function selectTarget(element) {
  titleHighlight?.cancel()
  const section = [...props.sections].find((item) => item.$el.contains(element))
  if (!section || !observer) return
  selection = { section, scrollTop: scroller.scrollTop }
  current.value = section.headingId
}

defineExpose({ selectTarget })

function measure() {
  // v-show hides conditional sections without unmounting them. A collapsed
  // section still has a visible heading and can be reopened from the outline.
  visibleSections.value = [...props.sections]
    .filter((section) => section.title && section.$el.getClientRects().length)
    .sort((a, b) => a.$el.getBoundingClientRect().top - b.$el.getBoundingClientRect().top)
  links.value.style.maxHeight = Math.max(0, scroller.clientHeight - 32) + 'px'
  scheduleUpdate()
}

function observeSections() {
  if (!observer) return
  observer.disconnect()
  observer.observe(scroller)
  observer.observe(panel)
  for (const section of props.sections) observer.observe(section.$el)
  measure()
}

function start() {
  // A form can finish loading in KeepAlive's detached tree. Wait for activation
  // before resolving its scroll container, or we'd bind to the document.
  if (observer || !outline.value?.isConnected) return
  panel = outline.value.closest('.settings-form-panel')
  scroller = panel.parentElement
  while (scroller && !/(auto|scroll|overlay)/.test(getComputedStyle(scroller).overflowY)) {
    scroller = scroller.parentElement
  }
  scroller ||= document.scrollingElement
  scrollTarget = scroller === document.scrollingElement ? window : scroller
  scrollTarget.addEventListener('scroll', scheduleUpdate, { passive: true })
  observer = new ResizeObserver(measure)
  observeSections()
}

function stop() {
  scrollTarget?.removeEventListener('scroll', scheduleUpdate)
  observer?.disconnect()
  observer = null
  cancelAnimationFrame(frame)
  frame = null
  selection = null
  titleHighlight?.cancel()
  titleHighlight = null
}

watch(() => [...props.sections], observeSections, { flush: 'post' })
onMounted(start)
onActivated(start)
onDeactivated(stop)
onBeforeUnmount(stop)
</script>

<style scoped>
.settings-form-outline {
  --outline-accent: var(--el-color-primary);
}

html.dark .settings-form-outline {
  /* Deployment accents can be as dark as the form panel. */
  --outline-accent: color-mix(in srgb, var(--el-color-primary), var(--el-text-color-primary));
}

.settings-form-outline:not([hidden]) {
  display: var(--settings-outline-display, none);
  position: relative;
  align-self: stretch;
  min-width: 0;
  padding-block-start: 14px;
}

.settings-form-outline::before {
  position: absolute;
  inset-block: calc(0px - var(--settings-panel-padding-top))
    calc(0px - var(--settings-panel-padding-block));
  inset-inline-start: 1px;
  width: 1px;
  background: var(--el-border-color-light);
  content: '';
}

.settings-form-outline nav {
  position: sticky;
  inset-block-start: calc(16px - var(--page-scroll-padding-top, 0px));
  overflow: auto;
  scrollbar-width: thin;
}

.settings-form-outline button {
  position: relative;
  display: block;
  width: 100%;
  padding: 1px 0;
  padding-inline-start: 14px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-text-color-regular);
  font: inherit;
  font-size: 13px;
  line-height: 22px;
  text-align: start;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.settings-form-outline button > span {
  display: block;
  padding: 6px 12px;
  padding-inline-start: 16px;
  border-radius: 8px;
}

@media (hover: hover) {
  .settings-form-outline button:hover > span {
    background-color: color-mix(in srgb, var(--outline-accent) 10%, transparent);
  }
}

.settings-form-outline button[aria-current]::after {
  position: absolute;
  content: '';
  inset-block: 50% auto;
  inset-inline-start: 0;
  width: 3px;
  height: 18px;
  border-radius: 3px;
  background: currentColor;
  transform: translateY(-50%);
}

.settings-form-outline button:is(:hover, :focus-visible) > span {
  color: var(--el-text-color-primary);
}

.settings-form-outline button[aria-current] {
  color: var(--outline-accent);
  font-weight: 500;
}

.settings-form-outline button:focus-visible {
  outline: 2px solid var(--outline-accent);
  outline-offset: -2px;
}
</style>
