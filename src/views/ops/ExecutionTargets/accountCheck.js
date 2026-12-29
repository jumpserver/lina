import { watch } from 'vue'
import { INVENTORIES_URL } from '../../../utils/jms/targets.js'

// Called on mount. Vue stops the watcher and cancels its current request on unmount.
export function watchAccounts(axios, assignments, report) {
  // Keep unchanged warnings visible while another row is being checked.
  let invalid = new Map()
  return watch(
    () => JSON.stringify(assignments()),
    (signature, _, onCleanup) => {
      const targets = JSON.parse(signature)
      const current = new Map(targets.map(({ id, account }) => [id, account]))
      for (const [id, account] of invalid) {
        if (current.get(id) !== account) invalid.delete(id)
      }
      const retained = new Set(invalid.keys())
      report(retained, false)
      if (!targets.length) return
      const controller = new AbortController()
      const timer = setTimeout(async () => {
        try {
          const { unavailable } = await axios.post(
            INVENTORIES_URL + 'check-accounts/',
            { targets },
            { signal: controller.signal, disableFlashErrorMsg: true }
          )
          if (controller.signal.aborted) return
          const ids = new Set(unavailable)
          invalid = new Map(unavailable.map((id) => [id, current.get(id)]))
          report(ids, false)
        } catch {
          if (!controller.signal.aborted) report(retained, true)
        }
      }, 350)
      onCleanup(() => {
        clearTimeout(timer)
        controller.abort()
      })
    },
    { immediate: true }
  )
}
