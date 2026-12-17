// Line numbers widen as the document grows. Use the same inset for the
// formatting toolbar and the focus border, including after a hidden pane opens.
export function observeGutterWidth(view, container) {
  const gutters = view.dom?.querySelector('.cm-gutters-before')
  if (!gutters) return
  const update = () => {
    container.style.setProperty(
      '--settings-editor-gutter-width',
      `${gutters.getBoundingClientRect().width}px`
    )
  }
  update()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(update)
  observer.observe(gutters, { box: 'border-box' })
  return observer
}
