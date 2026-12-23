import { createRouter, createWebHashHistory } from 'vue-router'
import Layout from '@/layout'
import i18n from '@/i18n/i18n'
/**
 * Note: sub-menu only appear when route children.length >= 1
 * Detail see: https://panjiachen.github.io/vue-element-admin-site/guide/essentials/router-and-nav.html
 *
 * hidden: true                   if set true, item will not show in the sidebar(default is false)
 * alwaysShow: true               if set true, will always show the root menu
 *                                if not set alwaysShow, when item has more than one children route,
 *                                it will becomes nested mode, otherwise not show the root menu
 * redirect: noRedirect           if set noRedirect will no redirect in the breadcrumb
 * name:'router-name'             the name is used by <keep-alive> (must set!!!)
 * meta : {
 roles: ['admin','editor']    control the page roles (you can set multiple roles)
 title: 'title'               the name show in sidebar and breadcrumb (recommend set)
 icon: 'svg-name'             the icon show in the sidebar
 breadcrumb: false            if set false, the item will hidden in breadcrumb(default is true)
 activeMenu: '/example/list'  if set path, the sidebar will highlight the path you set
 }
 */
import commonRoutes from './common'
/**
 * user routes
 * the routes that need to be dynamically loaded based on user roles
 */
// 权限路由
import consoleViewRoutes from './console'
import auditViewRoutes from './audit'
import workbenchViewRoutes from './workbench'
import jobsViewRoutes from './jobs'
import ticketsRoutes from './tickets'
import settingsRoutes from './settings'
import profileRoutes from './profile'
import pamViewRoutes from './pam'
import reportsViewRoutes from './reports'
import { getPropView } from '@/utils/jms/index'
import { hasJumpGate, openJumpGate } from '@/utils/jumpgate'
import store from '@/store'
import { setResetRouterHandler, setRouter } from './registry'

/**
 * constantRoutes
 * a base page that does not have permission requirements
 * all roles can be accessed
 */
// 全局路由
export const constantRoutes = [
  {
    path: '/',
    component: Layout,
    redirect: '/console',
    meta: {
      type: 'view',
      view: 'home',
      title: i18n.global.t('Index')
    },
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('@/views/workbench/overview/index'),
        meta: {
          icon: 'nav-home',
          title: i18n.global.t('Overview')
        },
        beforeEnter: async () => {
          const preferView = getPropView()
          if (preferView) {
            await store.dispatch('app/reset')
            return `/${preferView}`
          }
          return true
        }
      }
    ]
  },
  {
    path: '/settings/jumpgate',
    alias: '/settings/jumpwaf',
    name: 'JumpGateConsole',
    hidden: true,
    beforeEnter: async (_to, from) => {
      const { publicSettings, currentOrgPerms } = store.getters
      if (!hasJumpGate(publicSettings) || !currentOrgPerms?.includes('rbac.view_jdmc')) {
        return '/403'
      }
      const opened = await openJumpGate(Boolean(from.name), publicSettings)
      return !opened && !from.name ? '/' : false
    }
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/403'),
    hidden: true
  },
  {
    path: '/404',
    name: '404',
    component: () => import('@/views/404'),
    hidden: true
  },
  {
    // Keep lower-priority fallbacks for direct links when ticket routes are
    // filtered out by the license or the user's permissions.
    path: '/tickets/workflows/:pathMatch(.*)*',
    name: 'WorkflowForbidden',
    component: () => import('@/views/403'),
    hidden: true
  },
  {
    path: '/tickets/tickets/:pathMatch(.*)*',
    name: 'TicketForbidden',
    component: () => import('@/views/403'),
    hidden: true
  },
  ...commonRoutes
]

/**
 * admin
 * the routes that need to be dynamically loaded based on admin roles
 */
export const viewRoutes = [
  consoleViewRoutes,
  pamViewRoutes,
  auditViewRoutes,
  workbenchViewRoutes,
  jobsViewRoutes,
  ticketsRoutes,
  settingsRoutes,
  profileRoutes,
  reportsViewRoutes
]

const createRouterInstance = () =>
  createRouter({
    // mode: 'history', // require service support
    scrollBehavior: () => ({ top: 0 }),
    history: createWebHashHistory('/ui/'),
    routes: constantRoutes
  })

const router = createRouterInstance()
const dynamicRouteRemovers = []

setRouter(router)

export function addDynamicRoute(route) {
  const removeRoute = router.addRoute(route)
  dynamicRouteRemovers.push(removeRoute)
}

export function resetRouter() {
  dynamicRouteRemovers.splice(0).forEach((removeRoute) => removeRoute())
}

setResetRouterHandler(resetRouter)

export default router
