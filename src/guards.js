/* eslint-disable no-unused-vars */
import router from './router'
import { lunaDestination, isLunaSurface } from '@/utils/lunaWorkbench'
import { getBasePath } from '@/utils/storage'
import 'nprogress/nprogress.css' // progress bar style
import { loadOpenSettings, startup } from '@/utils/startup'
import { waitForWebSessionUnlock } from '@/composables/useWebSessionLock'
import store from '@/store'
import { isSameView } from '@/utils/jms/index'
import { isJobConsolePath } from '@/utils/jms/opsWorkspace'
import { toSentenceCase } from '@/utils/common/index'
import { scopedLocalStorage as localStorage } from '@/utils/storage'
import i18n from '@/i18n/i18n'
import { isPageLoadError } from '@/libs/errors/page-load'
import { message } from '@/utils/vue/message'

router.onError((error) => {
  console.error('Route navigation error:', error)
  if (isPageLoadError(error)) {
    message.error(i18n.t('PageLoadErrorMsg'))
  }
})

function beforeRouteChange(to, from) {
  localStorage.setItem('activeTab', '')
}

router.beforeEach(async (to, from) => {
  // start progress bar
  // NProgress.start()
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
    // Internal editor navigation may omit its context. Preserve it across refreshes.
    if (isLunaSurface(to.path) && isJobConsolePath(to.path) && isJobConsolePath(from.path)) {
      const query = { ...to.query }
      for (const key of ['oid', 'workspace']) {
        if (!(key in query) && from.query[key]) query[key] = from.query[key]
      }
      if (Object.keys(query).length !== Object.keys(to.query).length) {
        return { path: to.path, query, hash: to.hash, replace: true }
      }
    }
    const startupResult = await startup({ to, from })
    if (startupResult && startupResult !== true) {
      return startupResult
    }
    // Resolve legacy redirects and first-login checks before handing the page to Luna.
    const destination = lunaDestination(to, getBasePath() || location.pathname.split('/ui/')[0])
    if (destination) {
      window.location.replace(destination)
      return false
    }
    // Job console pages run in the workspace chosen in its sidebar; `?workspace=` links
    // select one, like `?oid=` names the organization.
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
  const sameView = isSameView(to, from)
  console.log('sameView', sameView)
  // On first load, after startup's replace navigation, from/to may be same view.
  // Ensure we still set currentViewRoute if it hasn't been set.
  const hasCurrent = !!store.state?.permission?.currentViewRoute?.meta?.view
  if (!sameView || !hasCurrent) {
    console.log('generateViewRoutesIfChange', to, from)
    return store.dispatch('permission/generateViewRoutes', { to: to, from: from })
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
  if (failure) return
  // finish progress bar
  await setPageTitle()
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
