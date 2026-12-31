// import getPageTitle from '@/utils/get-page-title'
import store from '@/store'
import router, { addDynamicRoute, constantRoutes, resetRouter, viewRoutes } from '@/router'
import { message } from '@/utils/vue/message'
import i18n from '@/i18n/i18n'
import { isPageLoadError } from '@/libs/errors/page-load'
import orgUtil from '@/utils/jms/org'
import orgs from '@/api/orgs'
import { getProfile } from '@/api/users'
import { viewOrganizations } from '@/store/modules/users'
import { getPropView, isSameView, isViewHasOrgs } from '@/utils/jms/index'
import { LOGIN_PATH } from '@/utils/env'
import { jsCookie, preferenceStorage as localStorage } from '@/utils/storage'

const whiteList = ['/login', LOGIN_PATH] // no redirect whitelist
const autoEnterOrgs = [
  '00000000-0000-0000-0000-000000000004',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000'
]

function reject(msg) {
  return new Promise((resolve, reject) => reject(msg))
}

async function beforeGoToLogin() {
  // remove currentOrg: System org item
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith('currentOrg:')) {
      continue
    }
    let value = localStorage.getItem(key)
    try {
      value = JSON.parse(value)
    } catch {
      continue
    }
    if (!value?.is_system) {
      continue
    }
    localStorage.removeItem(key)
  }
  if (store.getters.currentOrg?.autoEnter) {
    await store.dispatch('users/setCurrentOrg', store.getters.preOrg)
  }
}

async function checkLogin({ to, from }) {
  if (whiteList.indexOf(to.path) !== -1) {
    return true
  }

  try {
    return await store.dispatch('users/getProfile')
  } catch (e) {
    console.error(e)
    await beforeGoToLogin()
    return reject('No profile get: ' + e)
  }
}

let loadingOpenSettings = false

export async function loadOpenSettings() {
  if (loadingOpenSettings || store.getters.publicSettings?.INTERFACE) return
  loadingOpenSettings = true
  try {
    await store.dispatch('settings/getPublicSettings', true)
  } catch (error) {
    console.warn('Failed to load public settings', error)
  } finally {
    loadingOpenSettings = false
  }
}

async function changeCurrentOrgIfNeed({ to, from }) {
  await store.dispatch('users/getProfile')

  const usingOrgs = store.getters.usingOrgs
  if (!usingOrgs || usingOrgs.length === 0) {
    console.debug('No using orgs, return: ', usingOrgs)
    return
  }
  const org = await orgs.getCurrentOrg()
  if (!org?.id) throw new Error('Missing current organization')
  const storedOrg = store.getters.currentOrg
  // If local storage is unavailable, only restore a cookie selection from this user's list.
  const savedId = storedOrg?.id || jsCookie.get('X-JMS-ORG')
  const previousOrg = storedOrg?.id ? storedOrg : usingOrgs.find((item) => item.id === savedId)
  // Root and system views keep the locally selected organization and autoEnter timestamp.
  const currentOrg = autoEnterOrgs.includes(org.id) ? previousOrg : org
  const globalOrgPath = [
    '/console/perms/acls/login-acls',
    '/console/users/roles',
    '/console/perms/acls/connect-method-acls',
    '/settings'
  ]
  if (autoEnterOrgs.includes(currentOrg?.id) && currentOrg.autoEnter) {
    const delta = new Date().getTime() - currentOrg.autoEnter
    const notNeedChange = globalOrgPath.find((path) => to.path.indexOf(path) === 0)
    if (!notNeedChange && delta > 3000) {
      await orgUtil.change2PropOrg()
    }
    return
  }
  if (!currentOrg?.id || !usingOrgs.some((item) => item.id === currentOrg.id)) {
    // changeOrg resets startup and reloads the page. Do not keep switching if the
    // server still reports an unavailable org after we selected a valid one.
    if (usingOrgs.some((item) => item.id === previousOrg?.id)) {
      throw new Error('Current organization is unavailable')
    }
    return orgUtil.change2PropOrg()
  }
  if (currentOrg !== storedOrg) {
    await store.dispatch('users/setCurrentOrg', currentOrg)
  }
}

export async function generatePageRoutes({ to, permissions }) {
  // determine whether the user has obtained his permission roles through getProfile
  resetRouter()

  try {
    // try get user profile
    // generate accessible routes map based on roles
    const accessRoutes = await store.dispatch('permission/generateRoutes', {
      constantRoutes,
      viewRoutes,
      permissions
    })
    // dynamically add accessible routes
    console.debug(
      'All routes:',
      accessRoutes.reduce((acc, cur) => {
        acc[cur.name] = cur
        return acc
      }, {})
    )
    // vue-router 5 不允许父子路由同名,递归去重:如果父 name 和某个后代重名,去掉父的 name
    function deduplicateRouteNames(routes, ancestorNames = new Set()) {
      for (const route of routes) {
        if (route.name && ancestorNames.has(route.name)) {
          // 子路由 name 与祖先重名,去掉子的(保留祖先的,子用 path 匹配)
          delete route.name
        }
        if (route.children && route.children.length > 0) {
          const childNames = new Set()
          for (const child of route.children) {
            if (child.name) childNames.add(child.name)
          }
          // 如果父 name 和某个 child name 相同,去掉父的 name(父只是容器)
          if (route.name && childNames.has(route.name)) {
            delete route.name
          }
          const newAncestors = new Set(ancestorNames)
          if (route.name) newAncestors.add(route.name)
          deduplicateRouteNames(route.children, newAncestors)
        }
      }
    }
    deduplicateRouteNames(accessRoutes)

    accessRoutes.forEach((route) => {
      try {
        addDynamicRoute(route)
      } catch (e) {
        console.warn('addRoute failed:', route.name || route.path, e.message)
      }
    })

    // Resolve again against the new routes. Only afterEach updates the active menu.
    return { path: to.path, query: to.query, hash: to.hash, replace: true }
  } catch (error) {
    // remove token and go to login page to re-login
    // await store.dispatch('user/resetToken')
    message.error(
      isPageLoadError(error) ? i18n.t('PageLoadErrorMsg') : error?.message || error || 'Has Error'
    )
    console.error('Error occur: ', error)
  }
}

async function regenerateMissingRoute({ to, from }) {
  await store.dispatch('users/getProfile', true)
  const pageRoutesResult = await generatePageRoutes({ to, from })
  const resolvedRoute = router.resolve({ path: to.path, query: to.query, hash: to.hash })
  if (['404', 'NotFound'].includes(resolvedRoute?.name)) {
    return true
  }
  // A path outside every accessible view has no catch-all route and would render blank.
  if (!resolvedRoute.matched.length) {
    return { name: '404', replace: true }
  }
  return pageRoutesResult
}

export async function checkUserFirstLogin({ to, from, next }) {
  // 防止递归调用
  if (to.path === '/profile/improvement') return true
  if (store.state.users.profile.is_first_login) {
    return {
      name: 'Improvement',
      replace: true,
      query: { _t: Date.now() } // 添加时间戳，防止 from 一样 next 不触发 guard.js router.beforeEach逻辑
    }
  } else {
    const nextRoute = localStorage.getItem('next')
    if (nextRoute) {
      localStorage.removeItem('next')
      return nextRoute.replace('#', '')
    }
  }
  return true
}

export async function changeCurrentViewIfNeed({ to, from }) {
  let viewName = to.path.split('/')[1]
  if (viewName === 'settings') {
    const perms = store.getters.currentOrgPerms || []
    // The console has an independent permission. Its route checks the EE flag and role.
    if (['/settings/jumpgate', '/settings/jumpwaf'].includes(to.path)) return true
    const hasSettingsPerm = perms.includes('settings.view_setting')

    if (!hasSettingsPerm) {
      const preferView = getPropView()
      // 如果没有可用视图，直接放行，避免无限重定向
      if (!preferView || preferView === viewName) {
        return true
      }
      await store.dispatch('app/reset')
      return `/${preferView}`
    }
    return true
  }
  // 这几个是需要检测的, 切换视图组织时，避免 404, 这里不能加 settings, 因为 默认没有返回 setting 组织(System) 的管理权限
  if (['console', 'audit', 'pam', 'workbench', 'jobs', 'tickets', ''].indexOf(viewName) === -1) {
    console.debug('Current view no need check', viewName)
    return
  }

  const has = isViewHasOrgs(viewName)
  console.debug('Change has current view, has perm: ', viewName, '=>', has)
  if (has) {
    await store.dispatch('users/changeToView', viewName)
    return true
  }
  const preferView = getPropView()
  // 如果没有可用视图，直接放行，避免无限重定向
  if (!preferView || preferView === viewName) {
    return true
  }
  viewName = preferView
  // Next 之前要重置 init 状态，否则这些路由守卫就不走了
  await store.dispatch('app/reset')
  return `/${viewName}`
}

// Vue Router preserves the original navigation across redirects, including
// the second match after installing the destination's permission routes.
const pendingViews = new WeakMap()

async function prepareView(to, from, isCurrent) {
  const view = to.path.split('/')[1]
  if (!['console', 'workbench', 'jobs', 'audit', 'pam'].includes(view)) return
  const navigation = to.redirectedFrom || to
  const pending = pendingViews.get(navigation)
  if (pending?.view === view) {
    // A second lookup must use the destination's permissions, including for missing routes.
    if (pending.profile && (!to.matched.length || to.name === 'NotFound')) {
      return { name: '404', replace: true }
    }
    return
  }
  const orgs = viewOrganizations(store.state.users, view)
  const { currentOrg, preOrg } = store.getters
  const previous = currentOrg?.autoEnter ? preOrg : currentOrg
  const org = orgs.find((item) => item.id === previous?.id) || orgUtil.getPropOrg(orgs)
  if (!org) return

  // Fetch permissions in the destination scope without touching the visible
  // page, its cache key, or its organization-dependent watchers.
  const leavingSettings = from.meta.view === 'settings'
  const [profile] = await Promise.all([
    org.id !== currentOrg?.id ? getProfile({ orgId: org.id }) : null,
    leavingSettings && store.dispatch('settings/getPublicSettings', false)
  ])
  if (
    profile &&
    (!Array.isArray(profile.perms) ||
      !profile[`${view === 'jobs' ? 'workbench' : view}_orgs`]?.some((item) => item.id === org.id))
  ) {
    return false
  }
  // A slower response from an earlier click must not replace the current routes.
  if (!isCurrent()) return false
  pendingViews.set(navigation, { view, org, profile })
  if (profile || leavingSettings) {
    return generatePageRoutes({ to, permissions: profile?.perms })
  }
}

export function activateView(to) {
  const navigation = to.redirectedFrom || to
  const pending = pendingViews.get(navigation)
  pendingViews.delete(navigation)
  if (!pending || pending.view !== to.meta.view) return
  const { profile, org, view } = pending
  if (profile) store.commit('users/SET_PROFILE', profile)
  store.dispatch('users/changeToView', view)
  if (store.getters.currentOrg?.id !== org.id) store.commit('users/SET_CURRENT_ORG', org)
}

export async function startup({ to, from, isCurrent = () => true }) {
  if (store.getters.inited) {
    if (from.matched.length && !isSameView(to, from)) {
      const result = await prepareView(to, from, isCurrent)
      if (result !== undefined) return result
      // The workspace guard needs the destination organization before activateView runs.
      if (to.meta.view === 'jobs') {
        to.meta.workspaceOrg = pendingViews.get(to.redirectedFrom || to)?.org
      }
    }
    if (['404', 'NotFound'].includes(to?.name) || !to.matched.length) {
      return regenerateMissingRoute({ to, from })
    }
    // 页面初始化后也需要检测
    const firstLoginResult = await checkUserFirstLogin({ to, from })
    if (firstLoginResult && firstLoginResult !== true) {
      return firstLoginResult
    }
    return true
  }

  try {
    await store.dispatch('app/init')

    await checkLogin({ to, from })
    // Authenticated settings include the interface even when the public request failed.
    await store.dispatch('settings/getPublicSettings', false)
    const viewResult = await changeCurrentViewIfNeed({ to, from })
    if (viewResult && viewResult !== true) return viewResult
    const organizationResult = await changeCurrentOrgIfNeed({ to, from })
    if (organizationResult && organizationResult !== true) return organizationResult
    const pageRoutesResult = await generatePageRoutes({ to, from })
    if (!router.resolve({ path: to.path }).matched.length) {
      return { name: '404', replace: true }
    }
    if (pageRoutesResult && pageRoutesResult !== true) return pageRoutesResult
    const firstLoginResult = await checkUserFirstLogin({ to, from })
    if (firstLoginResult && firstLoginResult !== true) return firstLoginResult
    await store.dispatch('assets/getAssetCategories')
  } catch (e) {
    await store.dispatch('app/reset')
    throw e
  }
  return true
}
