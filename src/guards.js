/* eslint-disable no-unused-vars */
import router from './router'
import { lunaDestination } from '@/utils/lunaWorkbench'
import { getBasePath } from '@/utils/storage'
import { ElMessageBox } from 'element-plus'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import 'nprogress/nprogress.css' // progress bar style
import { activateView, loadOpenSettings, startup } from '@/utils/startup'
import { waitForWebSessionUnlock } from '@/composables/useWebSessionLock'
import store from '@/store'
import { isSameView } from '@/utils/jms/index'
import { isJobConsolePath } from '@/utils/jms/opsWorkspace'
import { toSentenceCase } from '@/utils/common/index'
import { scopedLocalStorage as localStorage } from '@/utils/storage'
import i18n from '@/i18n/i18n'
import { isPageLoadError } from '@/libs/errors/page-load'
import { message } from '@/utils/vue/message'
import { withoutTransientTree } from '@/utils/vue/treeQuery'

let pendingRoute

router.onError(async (error, to, from) => {
  console.error('Route navigation error:', error)
  if (!isPageLoadError(error)) return
  if (!store.getters.isMobile || !from.matched.length) {
    message.error(i18n.t('PageLoadErrorMsg'))
    return
  }
  // Ignore a failed import after the user selected another page.
  if (pendingRoute !== to) return
  try {
    await ElMessageBox.confirm(i18n.t('PageLoadErrorMsg'), i18n.t('LoadFailed'), {
      confirmButtonText: i18n.t('Refresh'),
      cancelButtonText: i18n.t('Cancel'),
      type: 'warning'
    })
  } catch {
    return
  }
  if (pendingRoute !== to || router.currentRoute.value !== from) return
  // WebKit remembers a failed dynamic import for the lifetime of the document.
  // Only reload on explicit confirmation, at the requested URL including its tab.
  router.options.history.push(to.fullPath)
  window.location.reload()
})

function beforeRouteChange(to, from) {
  localStorage.setItem('activeTab', '')
}

router.beforeEach(async (to, from) => {
  // Refresh and browser Back both revisit the history entry written by
  // the tree. Pasted links have no such marker and retain their filters.
  const page = withoutTransientTree(to)
  if (page) return page
  pendingRoute = to
  try {
    // Public branding may load while locked, but must not delay an unlocked session.
    void loadOpenSettings()
    await waitForWebSessionUnlock()
    // 仅在真正切换页面(path/name 变化)时清理抽屉 meta 并关闭抽屉。
    // 同路由的 query/hash 变化(如抽屉详情内 TabPage 点 tab 触发的 $router.replace({query:{tab}}))
    // 不应被视为离开页面,否则会误关抽屉。
    const isSameRouteQueryChange = to.path === from.path && to.name === from.name
    if (!isSameRouteQueryChange) {
      await store.dispatch('common/cleanDrawerActionMeta')
    }
    const startupResult = await startup({ to, from, isCurrent: () => pendingRoute === to })
    if (startupResult !== undefined && startupResult !== true) {
      return startupResult
    }
    // Resolve legacy redirects and first-login checks before handing the page to Luna.
    const destination = lunaDestination(to, getBasePath() || location.pathname.split('/ui/')[0])
    if (destination) {
      window.location.replace(destination)
      return false
    }
    // Resolve the URL before any page in the workspace mounts.
    if (isJobConsolePath(to.path)) {
      const workspaceResult = await store.dispatch('opsWorkspace/enter', { to, from })
      if (workspaceResult !== true) return workspaceResult
    }
    if (to.name && from.name && to.name !== from.name) {
      await beforeRouteChange(to, from)
    }
    return true
  } catch (e) {
    const msg = 'Start service error: ' + e
    console.log(msg)
    return false
  }
})

function generateViewRoutesIfChange({ to, from }) {
  const { routes, currentViewRoute } = store.state.permission
  // Regenerating permission routes replaces even the current view's menu.
  if (!isSameView(to, from) || !routes.includes(currentViewRoute)) {
    return store.dispatch('permission/generateViewRoutes', { to, from })
  }
}

function setPageTitle() {
  const currentRoute = router.currentRoute?.value || router.currentRoute
  const loginTitle = store.getters.publicSettings?.INTERFACE?.login_title
  const rawTitle = currentRoute?.meta?.title
  // meta.title 是在路由模块加载时用 i18n.t(...) 求值的，那时后端多语言尚未拉取，
  // 值会被冻结成英文 key；这里在运行时（翻译已就绪后）再翻译一次，保证 tab 标题被正确翻译。
  const routeTitle = rawTitle ? toSentenceCase(i18n.global.t(rawTitle)) : ''
  if (routeTitle) {
    document.title = loginTitle ? routeTitle + ' - ' + loginTitle : routeTitle
  }
}

router.afterEach(async (to, from, failure) => {
  if (
    !failure ||
    pendingRoute === to ||
    isNavigationFailure(failure, NavigationFailureType.duplicated)
  ) {
    pendingRoute = null
  }
  if (failure) return
  // Update the menu in the same render as the new page.
  activateView(to)
  if (to.meta.workspaceRef) store.dispatch('opsWorkspace/activate', to.meta)
  setPageTitle()
  await generateViewRoutesIfChange({ to, from })
  try {
    const view = store.state?.permission?.currentViewRoute?.meta?.view
    if (view) {
      console.log('generateViewRoutes done:', view)
    } else {
      console.log('generateViewRoutes done: no currentViewRoute yet')
    }
  } catch (e) {
    console.log('log currentViewRoute failed', e)
  }
  // NProgress.done()
})
