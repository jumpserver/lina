export const treeDropdownProps = {
  trigger: 'click',
  showArrow: false,
  popperOptions: {
    modifiers: [
      {
        name: 'offset',
        options: {
          // Side menus also need to clear the padding around their parent item.
          offset: ({ placement }) => [0, /^(left|right)/.test(placement) ? 12 : 4]
        }
      }
    ]
  }
}

const MENU_ROW =
  '.el-dropdown-menu__item, .x-tree-context-menu__item, .x-tree-settings__radio, .x-tree-settings__toggle .el-switch'

// Capture before Element Plus moves between ordinary items and before the
// browser changes a radio value. All visible rows share one focus order.
function navigateMenu(event) {
  const { currentTarget: menu, target, key } = event
  if (
    event.isComposing ||
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  ) {
    return
  }
  const activate = key === 'Enter' || key === ' '
  const edge = key === 'Home' || key === 'End'
  if (
    key === 'ArrowLeft' ||
    key === 'ArrowRight' ||
    (edge && !menu.classList.contains('x-tree-context-menu')) ||
    (activate && event.repeat)
  ) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (!activate && !edge && key !== 'ArrowUp' && key !== 'ArrowDown') return

  const rows = Array.from(menu.querySelectorAll(MENU_ROW)).filter(
    (row) =>
      !row.matches('.is-disabled, :disabled, [aria-disabled="true"]') && row.getClientRects().length
  )
  const current = menu.hasAttribute('data-keyboard')
    ? target.closest(MENU_ROW)
    : rows.find((row) => row.matches(':hover'))
  // Keep the keyboard event for native buttons and Element Plus commands.
  // A hovered radio or switch can still have focus on a different row.
  if (activate && current?.contains(target) && !target.matches('input')) return
  event.preventDefault()
  event.stopPropagation()
  if (!rows.length) return
  const index = rows.indexOf(current)
  if (activate) {
    if (index >= 0) current.click()
    return
  }
  let next = (index + 1) % rows.length
  if (key === 'ArrowUp') next = index <= 0 ? rows.length - 1 : index - 1
  if (key === 'Home') next = 0
  if (key === 'End') next = rows.length - 1

  const row = rows[next]
  menu.toggleAttribute('data-keyboard', true)
  const control = row.querySelector('input') || row
  control.focus({ preventScroll: true })
  row.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function usePointer({ currentTarget }) {
  currentTarget.removeAttribute('data-keyboard')
}

export const treeMenuProps = {
  onKeydownCapture: navigateMenu,
  onFocusinCapture({ currentTarget: menu, target }) {
    menu.toggleAttribute('data-keyboard', target !== menu && target.matches(':focus-visible'))
  },
  onPointermove: usePointer,
  onPointerdown: usePointer
}
