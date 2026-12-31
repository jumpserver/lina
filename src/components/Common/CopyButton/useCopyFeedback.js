import { onBeforeUnmount, ref } from 'vue'

// Each trigger owns its feedback, even when two rows are copied in quick succession.
export function useCopyFeedback() {
  const copied = ref(false)
  let revision = 0
  let timer
  function resetCopy() {
    revision++
    clearTimeout(timer)
    copied.value = false
  }
  async function runCopy(operation) {
    const request = ++revision
    const isCurrent = () => request === revision
    try {
      const success = await operation(isCurrent)
      if (!isCurrent()) return
      resetCopy()
      if (success) {
        copied.value = true
        timer = setTimeout(() => {
          copied.value = false
        }, 2000)
        return true
      }
    } catch (error) {
      if (isCurrent()) resetCopy()
      // Permission and secret retrieval failures are reported by the request interceptor.
      if (!error?.isAxiosError) throw error
    }
  }
  onBeforeUnmount(resetCopy)
  return { copied, resetCopy, runCopy }
}
