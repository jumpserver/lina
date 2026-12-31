import { nextTick } from 'vue'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { clearSettingHighlight, highlightSetting } from '@/components/Settings/highlight'
import { focusFromShortcut } from '@/components/Settings/inputModality'
import i18n from '@/i18n/i18n'
import { message } from '@/utils/vue/message'

let currentRequest = 0
let cancelLocation

const activePane = () => document.querySelector('.app-main .tab-page-content')
const visible = (element) => element?.getClientRects().length > 0
const headingSelector = [
  '.settings-form-section__title',
  '.settings-card__heading h3',
  '.settings-disclosure__toggle > span',
  '.settings-divider h4',
  '.subscription-group__toggle',
  '.settings-catalog__group-toggle > span:first-child'
].join(', ')

function unavailable() {
  message.warning(i18n.t('SettingsSearch.Unavailable'))
  return 'unavailable'
}

function fieldElement(root, name) {
  if (!name) return
  const id = CSS.escape(name)
  return root.querySelector(`[data-setting-field="${id}"], [data-message-type="${id}"]`)
}

function sectionHeading(root, entry) {
  const title = entry.type === 'section' ? entry.title : entry.section
  if (!title) return
  const anchor = fieldElement(root, entry.anchorField)
  const headings = [...root.querySelectorAll(headingSelector)].filter(
    (heading) => visible(heading) && heading.textContent.trim() === title
  )
  if (headings.length === 1) return headings[0]
  return headings.find((heading) =>
    heading.closest('.settings-form-section, .settings-card, .subscription-group')?.contains(anchor)
  )
}

function reveal(root, entry) {
  if (entry.card) {
    root
      .querySelector('.settings-catalog')
      ?.dispatchEvent(new CustomEvent('reveal-setting', { detail: entry.card }))
    return
  }
  const field = entry.type === 'section' ? entry.anchorField : entry.variable
  if (!field) return
  const element = fieldElement(root, field)
  const owner =
    element?.closest('.subscription-group') ||
    root.querySelector('.settings-form-grid')?.closest('.settings-data-form')
  owner?.dispatchEvent(new CustomEvent('reveal-setting', { detail: field }))
}

function findTarget(root, entry) {
  if (entry.type === 'section') {
    const heading = sectionHeading(root, entry)
    if (heading) return heading
  }
  // Compact catalogs may omit headings when only one card is visible.
  if (entry.card) {
    const card = root.querySelector(
      `[data-setting-card="${CSS.escape(entry.card)}"] .settings-catalog-card__title`
    )
    if (visible(card)) return card
  } else {
    const field = fieldElement(root, entry.variable)
    if (visible(field)) {
      return (
        field.querySelector('.el-form-item__label > span, .subscription-rule__event-name') || field
      )
    }
  }
  // A provider-specific target can be absent from the active form. Reuse
  // the search hint without selecting another control or changing the draft.
  if (entry.condition) {
    message.info(entry.condition)
    return null
  }
  message.warning(i18n.t('SettingsSearch.NotFound'))
  return sectionHeading(root, entry)
}

function showTarget(root, entry, keyboard) {
  const atTop = entry.type === 'tab' || entry.type === 'page'
  const heading = root.closest('.page')?.querySelector('.page-heading-left')
  const target = atTop
    ? heading?.querySelector('.detail-heading__title, .tab-page-more__trigger.is-active') ||
      heading?.querySelector(
        '[role="tab"][aria-selected="true"], .page-title-trigger, .page-title-wrap'
      )
    : findTarget(root, entry)
  if (atTop || !target) {
    root.scrollTop = 0
  } else {
    // Measure the section, not its sticky heading. The scrollport clamps the
    // result at both ends, including short pages and the final card.
    const anchor = target.closest('.settings-section-heading')?.parentElement || target
    root.scrollTop +=
      anchor.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientHeight / 3
    target
      .closest('.settings-data-form')
      ?.dispatchEvent(new CustomEvent('select-setting-section', { detail: target }))
  }
  if (!target) return
  if (keyboard) {
    // Preserve the existing tab order of management buttons and tab headers.
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
      target.tabIndex = -1
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
    }
    focusFromShortcut(target)
  }
  return target
}

function contentReady(root, entry) {
  // A resource page first renders a generic title. Measure its name after loading.
  if (entry.type === 'page') return !root.querySelector('.generic-detail-page__loading')
  if (entry.type === 'tab') return true
  if (entry.card) {
    const catalog = root.querySelector('.settings-catalog[aria-busy="false"]')
    return catalog && !catalog.querySelector('.settings-catalog__message--error')
  }
  if (entry.tab === 'Subscribe') {
    return (
      root.querySelector('.subscription-page[aria-busy="false"]') &&
      !root.querySelector('.subscription-state[role="alert"]')
    )
  }
  return root.querySelector('.settings-form-grid') || fieldElement(root, entry.variable)
}

// Only the currently selected destination is observed. A failed load keeps the
// same request alive through the page's existing Retry action until navigation.
function locateWhenReady(router, entry, keyboard, onReady) {
  const main = document.querySelector('.app-main')
  if (!main) return
  const observer = new MutationObserver(check)
  const unwatch = router.afterEach((to, from, failure) => {
    if (failure) return
    // The destination table consumes its filters and replaces the URL. This
    // completes the same visit, even if the page heading was already visible.
    if (
      from.query._globalSearch &&
      !to.query._globalSearch &&
      from.path === to.path &&
      from.query.oid === to.query.oid
    ) {
      check()
      return
    }
    cancel()
  })
  let frame
  let tabTimer
  function cancel() {
    unwatch()
    observer.disconnect()
    cancelAnimationFrame(frame)
    clearTimeout(tabTimer)
    cancelLocation = null
  }
  function check() {
    if (entry.type === 'page' && router.currentRoute.value.query._globalSearch) return
    const pane = activePane()
    // The route can change before the tab binding catches up. Give the
    // observer a chance to see the requested tab before reporting a mismatch.
    if (entry.tab && pane && pane.dataset.activeTab !== entry.tab) {
      tabTimer ??= setTimeout(() => {
        cancel()
        unavailable()
      }, 1500)
      return
    }
    clearTimeout(tabTimer)
    tabTimer = undefined
    const root = pane || (!entry.tab && main.querySelector('.wrapper-content'))
    if (!root) return
    if (
      entry.type === 'page' &&
      root.closest('.generic-detail-page') &&
      root.querySelector('.el-result')
    ) {
      return cancel()
    }
    if (!contentReady(root, entry)) return
    observer.disconnect()
    reveal(root, entry)
    // Let the section expand and the responsive grid finish measuring.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!root.isConnected) return cancel()
        const target = showTarget(root, entry, keyboard)
        cancel()
        if (target) highlightSetting(target, router)
        onReady?.()
      })
    })
  }
  cancelLocation = cancel
  observer.observe(main, {
    childList: true,
    subtree: true,
    attributeFilter: ['aria-busy', 'data-active-tab']
  })
  check()
}

export function cancelSettingsNavigation() {
  currentRequest++
  cancelLocation?.()
  clearSettingHighlight()
}

// Menu and resource results share the same focus, cancellation and highlight lifecycle.
export async function navigateToSearchPage(router, target, keyboard, onReady) {
  cancelSettingsNavigation()
  const request = currentRequest
  const failure = await router.push(target)
  if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) return
  await nextTick()
  const current = router.currentRoute.value
  if (request !== currentRequest || (target.name && target.name !== current.name)) return
  if (typeof target === 'string') {
    const { path } = router.resolve(target)
    if (current.path !== path && !current.path.startsWith(path + '/')) return
  }
  locateWhenReady(router, { type: 'page' }, keyboard, onReady)
}

export async function navigateToSetting(router, entry, keyboard, onReady) {
  cancelSettingsNavigation()
  const request = currentRequest
  const from = router.currentRoute.value
  const { loadSettingsIndex } = await import('./index')
  const index = await loadSettingsIndex().catch((error) => {
    // Losing the whole settings view is the same as losing one destination.
    if (error?.response?.status === 403) return []
    throw error
  })
  if (request !== currentRequest || router.currentRoute.value !== from) return 'ok'
  const target = index.find((item) => item.id === entry.id)
  if (!target) return unavailable()

  // The initial/remembered tab may be active without ?tab. Avoid adding a
  // history entry when only revealing a field on the current tab.
  const samePage = from.path === target.route
  if (!samePage || (target.tab && target.tab !== activePane()?.dataset.activeTab)) {
    const query = samePage ? { ...from.query } : {}
    if (target.tab) query.tab = target.tab
    const failure = await router.push({ path: target.route, query })
    if (
      request !== currentRequest ||
      isNavigationFailure(failure, NavigationFailureType.cancelled)
    ) {
      return 'ok'
    }
    if (isNavigationFailure(failure, NavigationFailureType.aborted)) {
      return 'blocked'
    }
    if (router.currentRoute.value.path !== target.route) return unavailable()
  }
  await nextTick()
  if (request === currentRequest) locateWhenReady(router, target, keyboard, onReady)
  return 'ok'
}
