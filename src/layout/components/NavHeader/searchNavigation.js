import i18n from '@/i18n/i18n'
import { getFirstAccessibleChildPath } from '@/utils/vue'
import { message } from '@/utils/vue/message'
import { navigateToSearchPage } from '@/views/settings/search/navigate'
import { pageTabs } from '../NavLeft/menuTabs'
import { tabIcon } from '../TabPage/tabIcons'
import { tabPlacement } from '../TabPage/tabPlacement'

export function searchPageTabs(name, vm, meta) {
  const flat = tabPlacement(vm.$store.getters.navigationLayout, meta) === 'flat'
  return pageTabs(name, vm).map(({ name, title, icon, disabled }) => ({
    name,
    title,
    flat,
    icon: icon || tabIcon(name),
    disabled
  }))
}

export function navigateSearchResult(router, target, keyboard, onReady) {
  // Resolve the same destinations as the header, including when we are already
  // inside settings and the parent route's beforeEnter would not run again.
  if (target === '/settings') target = getFirstAccessibleChildPath('/settings')
  if (target === '/tickets' && router.hasRoute('AssignedTicketList')) {
    target = { name: 'AssignedTicketList' }
  }
  if (!target || (target.name && !router.hasRoute(target.name))) {
    message.warning(i18n.t('NoPermissionVew'))
    return
  }
  return navigateToSearchPage(router, target, keyboard, onReady)
}
