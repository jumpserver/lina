// Focus the visible search field once on open, without scrolling the page.
export function focusDropdownSearch(search) {
  const input = search?.input
  if (!input || input.disabled || !input.getClientRects().length) return
  input.focus({ preventScroll: true })
  if (input.value) input.select()
}
