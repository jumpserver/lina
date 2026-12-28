import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'

// Share keyboard order and focus exclusions between the sidebar and horizontal tabs.
export function adjacentTab(event, nav, items, active, moreActive = false) {
  const { key, target, altKey, ctrlKey, metaKey, shiftKey } = event
  if (altKey || ctrlKey || metaKey || shiftKey || !isVisible(nav)) {
    return
  }
  if (
    !canUseSearchShortcut(event, {
      owner: nav,
      popover: '.el-dropdown__popper, .el-select__popper, .node-search-popper'
    })
  ) {
    return
  }
  const tabs = items.filter((tab) => !tab.disabled)
  if (tabs.length < 2) return
  const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
  let index = tabs.findIndex((tab) => tab.name === active)
  if (target.matches?.('.tab-page-more__trigger') && !moreActive) {
    const firstHidden = tabs.findIndex((tab) => tab.overflow)
    if (firstHidden < 0) return
    index = direction < 0 ? firstHidden : firstHidden - 1
  }
  event.preventDefault()
  return tabs[(index + direction + tabs.length) % tabs.length]
}
