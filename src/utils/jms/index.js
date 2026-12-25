import { constantRoutes } from '@/router'
import store from '@/store'
import { getAssetUrlOr } from '@/utils/assets'
import { getRouter } from '@/router/registry'
import { preferenceStorage as localStorage } from '@/utils/storage'
import { checkPermission, getResourceNameByPath, hasPermission } from './permission'

export { checkPermission, getResourceNameByPath, hasPermission } from './permission'

let taskWindowRequest = 0

function openTaskWindow(url, iWidth = 900, iHeight = 600) {
  const maxTop = Math.max(0, window.screen.height - iHeight)
  const maxLeft = Math.max(0, window.screen.width - iWidth)
  const iTop = Math.max(0, (maxTop - 30) / 2)
  const iLeft = Math.max(0, (maxLeft - 10) / 2)
  // The hash router changes the task without reloading the shared log window.
  // A fresh request also activates an existing tab when its URL has not changed.
  const { href } = getRouter().resolve({
    name: 'TaskLogWindow',
    query: { url, request: `${Date.now()}-${++taskWindowRequest}` }
  })
  const taskWindow = window.open(
    href,
    'jumpserver-task-logs',
    'height=' + iHeight + ',width=' + iWidth + ',top=' + iTop + ',left=' + iLeft
  )
  taskWindow?.focus()
}

export function openTaskPage(taskId, taskType, taskUrl) {
  taskType = taskType || 'celery'
  if (!taskUrl) {
    taskUrl = `/core/ops/${taskType}/task/${taskId}/log/?type=${taskType}`
  }
  openTaskWindow(taskUrl)
}

export function getResourceFromApiUrl(apiUrl) {
  const re = new RegExp('/api/v1/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)/.*')
  const matched = apiUrl.match(re)
  if (!matched) {
    return { path: '', app: '', resource: '' }
  }
  const [path, app, resource] = matched
  const resourceCleaned = getResourceNameByPath(resource)
  const data = { path: path, app: app, resource: resourceCleaned }
  return data
}

export function getResourceFromRoute(route) {
  const meta = route.meta || {}
  if (meta.app && meta.resource) {
    return { path: route.path, view: meta.view, app: meta.app, resource: meta.resource }
  }
  const p = route.path
  const re = new RegExp('/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)')
  const matched = p.match(re)
  if (!matched) {
    return { path: '', view: '', app: '', resource: '' }
  }
  const [path, view, app, resource] = matched
  const resourceCleaned = getResourceNameByPath(resource)
  const data = { path: path, view: view, app: app, resource: resourceCleaned }
  return data
}

export function getRouteRequiredPerms(route, action) {
  const { app, resource } = getResourceFromRoute(route)
  return [`${app}.${action}_${resource}`]
}

export function hasActionPerm(route, action) {
  const permsRequired = getRouteRequiredPerms(route, action)
  return hasPermission(permsRequired)
}

export function getPermedViews() {
  // 看不懂，别特么瞎改
  // 当用户访问某个 path 时，如果没有权限，应该 404，但是我们有个组织切换的功能，
  // 当用户从 A 组织切换到 B 组织时，如果切换到 B 组织没有权限，404 显然不够优雅。
  // 当用户访问某个 path 时，会从 path 提取 view，判断是否拥有权限，
  // 如果没有权限，则 自上而下，寻找第一个有权限的 view。
  // 这里应该拥有所有 view, 否则刷新页面时，有可能也会跳转
  const viewShowMapper = [
    ['console', store.getters.consoleOrgs.length > 0],
    ['audit', store.getters.auditOrgs.length > 0],
    ['pam', store.getters.pamOrgs.length > 0],
    ['workbench', true],
    // The job console uses the organizations of the workbench.
    ['jobs', Boolean(store.getters.publicSettings?.SECURITY_COMMAND_EXECUTION)],
    ['tickets', hasPermission('tickets.view_ticket | tickets.view_workflow')],
    ['settings', hasPermission('settings.view_setting')]
  ]
  return viewShowMapper.filter((i) => i[1]).map((i) => i[0])
}

export function isSameView(to, from) {
  const fromView = from?.path.split('/')[1]
  const toView = to?.path.split('/')[1]
  return fromView === toView
}

export function getPropView() {
  const hasPermedViews = getPermedViews()
  const preView = localStorage.getItem('preView')
  const hasPerm = !['workbench', 'jobs'].includes(preView) && hasPermedViews.includes(preView)
  if (hasPerm) {
    return preView
  }
  const preferView = getPermedViews()[0]
  if (preferView) {
    return preferView
  }
  return ''
}

export function getApiUrlRequirePerms(url, action) {
  const { app, resource } = getResourceFromApiUrl(url)
  return [`${app}.${action}_${resource}`]
}

export function isViewHasOrgs(viewName) {
  return getPermedViews().indexOf(viewName) > -1
}

export function getConstRouteName() {
  const names = []
  const constRoutes = constantRoutes
  const addRoutes = (all, routes) => {
    for (const route of routes) {
      names.push(route.name)
      if (route.children) {
        addRoutes(all, route.children)
      }
    }
  }
  addRoutes(names, constRoutes)
  return names
}

export function toM2MJsonParams(attrFilter) {
  const encoder = new TextEncoder()
  const data = encoder.encode(JSON.stringify(attrFilter))
  return ['attr_rules', encodeURIComponent(btoa(String.fromCharCode(...data)))]
}

export function toM2MInstanceJsonParams(instanceAppModel, instanceId) {
  const encoder = new TextEncoder()
  const [app, model] = instanceAppModel.split('.')
  const data = encoder.encode(
    JSON.stringify({
      app,
      model,
      id: instanceId
    })
  )
  return ['attr_rules_instance', encodeURIComponent(btoa(String.fromCharCode(...data)))]
}

export function IsSupportPauseSessionType(terminalType, sessionType) {
  if (sessionType === 'db_workbench') return terminalType === 'koko'
  const supportedType = ['koko', 'lion', 'chen', 'kael', 'magnus', 'razor', 'nec']
  return sessionType === 'normal' && supportedType.includes(terminalType)
}

const devicePlatformIcons = new Map([
  ['cisco', 'cisco.svg'],
  ['h3c', 'h3c.png'],
  ['huawei', 'huawei.png'],
  ['general', 'general.png']
])

const platformNameIcons = new Map([
  ['Gateway', 'gateway.png'],
  ['macOS', 'macos.png'],
  ['BSD', 'bsd.png'],
  ['Vmware-vSphere', 'vmware.png'],
  ['OceanBase-MySQL', 'oceanbase.svg'],
  ['OceanBase-Oracle', 'oceanbase.svg']
])

export function loadPlatformIcon(name, type, iconUrl) {
  if (iconUrl) return iconUrl
  const filename =
    devicePlatformIcons.get(type) ||
    platformNameIcons.get(name) ||
    (type === 'oceanbase' ? 'oceanbase.svg' : `${type}.png`)
  return getAssetUrlOr(`img/icons/${filename}`, 'img/icons/other.png')
}

// Detail headers use the menu icon when the platform has no specific image.
export function platformHeadingIcon(object) {
  const src = loadPlatformIcon(
    object.platform?.name || object.name,
    object.type?.value,
    object.icon_url
  )
  return src && src !== loadPlatformIcon('', 'other') ? { src } : null
}

export function fallbackPlatformIcon(event) {
  const image = event.target
  const fallback = loadPlatformIcon('', 'other')
  if (image?.getAttribute('src') !== fallback) image?.setAttribute('src', fallback)
}
