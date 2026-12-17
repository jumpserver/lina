import { nextTick } from 'vue'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { clearSettingHighlight, highlightSetting } from '@/components/Settings/highlight'
import i18n from '@/i18n/i18n'
import { getRouter } from '@/router/registry'
import { message } from '@/utils/vue/message'
import { loadSettingsIndex } from './index'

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
  const tab = entry.type === 'tab'
  const atTop = tab || entry.type === 'page'
  const target = atTop
    ? (tab && root.closest('.tab-page')?.querySelector('[role="tab"][aria-selected="true"]')) ||
      root.closest('.page')?.querySelector('.page-title-wrap')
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
  let inlineOutset = 4
  if (keyboard) {
    // Preserve the existing tab order of management buttons and tab headers.
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
      target.tabIndex = -1
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
    }
    target.focus({ preventScroll: true })
    // The native focus ring follows the label box, not the highlight shadow.
    if (!atTop && target.matches('span, h3, h4, .settings-catalog-card__title')) {
      target.classList.add('settings-search-focus')
      target.addEventListener('blur', () => target.classList.remove('settings-search-focus'), {
        once: true
      })
      inlineOutset = 0
    }
  }
  highlightSetting(target, { hold: 1200, inlineOutset })
}

function contentReady(root, entry) {
  if (entry.type === 'tab' || entry.type === 'page') return true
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
  const unwatch = router.afterEach((_to, _from, failure) => {
    if (!failure) cancel()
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
    if (!contentReady(root, entry)) return
    observer.disconnect()
    reveal(root, entry)
    // Let the section expand and the responsive grid finish measuring.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        cancel()
        if (!root.isConnected) return
        pane?.dispatchEvent(new Event('reveal-tab'))
        showTarget(root, entry, keyboard)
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

export async function navigateToSetting(entry, keyboard, onReady) {
  cancelSettingsNavigation()
  const request = currentRequest
  const router = getRouter()
  const from = router.currentRoute.value
  const index = await loadSettingsIndex().catch((error) => {
    // Losing the whole settings view is the same as losing one destination.
    if (error?.response?.status === 403) return []
    throw error
  })
  if (request !== currentRequest || router.currentRoute.value !== from) return 'ok'
  const target = index.find((item) => item.id === entry.id)
  if (!target) return unavailable()

  // The initial/remembered tab may be active without ?tab. In that case even a
  // query-only navigation would trip the draft guard and add unwanted history.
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
    // SettingsDataForm's existing route guard highlights the dirty card or save bar.
    if (isNavigationFailure(failure, NavigationFailureType.aborted)) {
      message.warning(i18n.t('SettingsSearch.Blocked'))
      return 'blocked'
    }
    if (router.currentRoute.value.path !== target.route) return unavailable()
  }
  await nextTick()
  if (request === currentRequest) locateWhenReady(router, target, keyboard, onReady)
  return 'ok'
}
