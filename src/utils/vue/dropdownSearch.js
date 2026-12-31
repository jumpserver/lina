import { nextTick } from 'vue'

// A stable sort keeps the catalogue order within both groups.
export const checkedFirst = (a, b) => Number(b.checked) - Number(a.checked)

// Reordering a keyed list can detach its focused button. Keep keyboard users
// on the same option without moving focus back from another control.
export async function keepDropdownFocus(list) {
  const focused = document.activeElement
  if (!list?.contains(focused)) return
  await nextTick()
  if (!focused.isConnected || !list.contains(focused)) return
  if (document.activeElement !== focused && document.activeElement !== document.body) return
  focused.focus({ preventScroll: true })
  focused.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

// Focus the visible search field once on open, without scrolling the page.
export function focusDropdownSearch(search) {
  const input = search?.input
  if (!input || input.disabled || !input.getClientRects().length) return
  input.focus({ preventScroll: true })
  if (input.value) input.select()
}

// Keep keyboard navigation inside the scrollport, including the jump
// between its first and last items.
export function moveDropdownFocus(list, selector, target, direction) {
  const rows = Array.from(list.querySelectorAll(selector))
  if (!rows.length) return
  const index = rows.indexOf(target)
  const next =
    index < 0
      ? direction === 1
        ? 0
        : rows.length - 1
      : (index + direction + rows.length) % rows.length
  rows[next].focus({ preventScroll: true })
  rows[next].scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
