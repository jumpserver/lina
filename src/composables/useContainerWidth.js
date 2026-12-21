import { ref, onBeforeUnmount, onMounted } from 'vue'

// A drawer resize or a sidebar toggle may change the available space without
// resizing the browser. Ignore zero-width samples while a cached tab is hidden.
export function useContainerWidth(container) {
  const width = ref(0)
  let observer
  onMounted(() => {
    const element = container.value?.$el || container.value
    width.value = element.clientWidth
    observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) width.value = entry.contentRect.width
    })
    observer.observe(element)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return width
}
