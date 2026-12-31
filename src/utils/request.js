import axios from 'axios'
import { ref } from 'vue'
import {
  isTemplateFollowingConflict,
  retryWithoutTemplateFollowing
} from './accountTemplateFollowing'
import i18n from '@/i18n/i18n'
import { eventBus } from '@/utils/vue/eventbus'
import { getTokenFromCookie } from '@/utils/jms/auth'
import { getErrorResponseMsg } from '@/utils/common'
import { ElMessageBox as MessageBox } from 'element-plus'
import { message } from '@/utils/vue/message'
import store from '@/store'
import axiosRetry from 'axios-retry'
import { getRouter } from '@/router/registry'
import { getRequestOrgId } from './requestOrg'
import {
  applyWorkspaceHeader,
  mayBeMissingWorkspace,
  workspaceHeaderForRoute
} from './jms/opsWorkspace'
import { BASE_API, LOGIN_PATH, LOGOUT_PATH } from '@/utils/env'
import { isWebSessionLoggingOut } from '@/utils/webSessionLock'
import { preferenceStorage as localStorage } from '@/utils/storage'

// create an axios instance
const service = axios.create({
  baseURL: BASE_API, // url = base url + request url
  // withCredentials: true, // send cookies when cross-domain requests
  timeout: 2 * 60 * 1000 // request timeout
})

let lockSignOutUntil = 0
let webSessionScope
let loggingOut = false
export const loginRequired = ref(false)

export function setWebSessionAuthState(state) {
  webSessionScope = state.session?.scope
  loggingOut = Boolean(state.loggingOut)
}

export function deferAuthFailureUntil(at) {
  if (Number.isFinite(at)) {
    lockSignOutUntil = Math.max(lockSignOutUntil, Math.min(at, Date.now() + 5000))
  }
}

function beforeRequestAddToken(config) {
  const csrfToken = getTokenFromCookie()
  if (csrfToken) {
    config.headers['X-CSRFToken'] = csrfToken
  }
  const router = getRouter()
  const currentRoute = router?.currentRoute?.value || router?.currentRoute
  const storeOrgId = store.getters.currentOrg?.id
  const orgId =
    config.headers['X-JMS-ORG'] || getRequestOrgId(currentRoute, storeOrgId, window.location.hash)
  if (orgId) {
    config.headers['X-JMS-ORG'] = orgId
  }
}

function beforeRequestAddWorkspace(config) {
  // Requests on job console pages (/jobs/) run in the workspace chosen in its sidebar.
  // Other pages send no header (the personal workspace) unless they name one explicitly.
  const route = getRouter()?.currentRoute?.value
  const currentRef = store.state.opsWorkspace?.currentRef
  applyWorkspaceHeader(config, workspaceHeaderForRoute(route, currentRef))
}

function beforeRequestSetLicenseErrorPolicy(config) {
  const routeName = getRouter()?.currentRoute?.value?.name
  if (
    !store.getters.hasValidLicense &&
    (routeName === 'AccountChangeSecretList' || routeName === 'AccountCheckList') &&
    (config.method === 'get' || config.method === 'options')
  ) {
    config.disableLicenseErrorMsg = true
  }
}

function beforeRequestAddTimezone(config) {
  try {
    config.headers['X-TZ'] = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch (e) {
    // debug('Current browser not support Intl tools')
  }
}

// request interceptor
service.interceptors.request.use(
  (config) => {
    // do something before request is sent
    // NProgress.start()
    if (config.withCredentials !== false) beforeRequestAddToken(config)
    beforeRequestAddWorkspace(config)
    beforeRequestAddTimezone(config)
    beforeRequestSetLicenseErrorPolicy(config)
    return config
  },
  (error) => {
    // do something with request error
    // debug(error) // for debug
    return Promise.reject(error)
  }
)

export function goToLogin() {
  setTimeout(() => {
    window.location = LOGIN_PATH + '?next=' + window.location.pathname
  }, 200)
  localStorage.setItem('next', window.location.hash.replace('#', ''))
}

function ifUnauthorized({ response }) {
  if (
    response.status === 401 &&
    (response.config.skipAuthFailure || loggingOut || isWebSessionLoggingOut(webSessionScope))
  ) {
    response.config.disableFlashErrorMsg = true
    return
  }
  if (response.status === 401 && response.data?.code === 'authentication_required') {
    response.config.disableFlashErrorMsg = true
    return
  }
  if (response.status === 401 && lockSignOutUntil > Date.now()) {
    response.config.disableFlashErrorMsg = true
    return
  }
  if (response.status === 401) {
    response.config.disableFlashErrorMsg = true
    if (response.request.responseURL.indexOf('/users/profile/') !== -1) {
      goToLogin()
      return
    }
    loginRequired.value = true
  }
}

function ifBadRequest({ response, error }) {
  if (response.status === 400) {
    if (response.data?.detail) {
      error.message = response.data.detail
    } else {
      error.message = i18n.t('BadRequestErrorMsg')
    }
  }
  if (response.status === 403) {
    error.message = i18n.t('BadRoleErrorMsg')
  }
  if (response.status === 409) {
    error.response.status = 409
    error.message = i18n.t('BadConflictErrorMsg')
  }
}

export function logout(next = window.location.pathname) {
  window.dispatchEvent(new Event('jms:web-session-logout'))
  loggingOut = true
  const url = new URL(LOGOUT_PATH, window.location.origin)
  url.searchParams.set('next', next)
  window.location.assign(url.href)
}

export function flashErrorMsg({ response, error }) {
  // The job editor and schedule controls explain the conflict in place.
  if (
    response.status === 409 &&
    ['job_draft_conflict', 'schedule_conflict'].includes(response.data?.code)
  ) {
    return
  }
  const hideLicenseError =
    response.config.disableLicenseErrorMsg &&
    response.status === 403 &&
    response.data?.code === 'license_required'
  // Forms that show 400 errors beside their fields opt out of the global toast for them.
  const shownInline = response.status === 400 && response.config.handleBadRequestInline
  if (!response.config.disableFlashErrorMsg && !hideLicenseError && !shownInline) {
    const responseErrorMsg = getErrorResponseMsg(error)
    let msg = responseErrorMsg || error.message

    if (response.status === 413) {
      msg = i18n.t('UploadFileTooLarge')
    }

    if (response.status === 403 && msg === 'CSRF Failed: CSRF token missing.') {
      setTimeout(() => {
        logout()
      }, 1000)
    }
    message({
      message: msg,
      type: 'error',
      duration: 5 * 1000
    })
  }
}

function ifConfirmRequired({ response }) {
  if (response.status !== 412 || response.config?.skipUserConfirmation) {
    return null
  }
  return new Promise((resolve, reject) => {
    const callback = () => resolve()
    const cancel = () => reject()

    eventBus.$emit('showConfirmDialog', { response, callback, cancel })
  })
}

// response interceptor
service.interceptors.response.use(
  /**
   * If you want to get http information such as headers or status
   * Please return  response => response
   */

  /**
   * Determine the request status by custom code
   * Here is just an example
   * You can also judge the status by HTTP Status Code
   */
  (response) => {
    // NProgress.done()
    const res = response.data
    store.dispatch('common/digestSQLQuery', response).then()

    if (response.config.raw === 1) {
      return response
    }
    return res
  },
  async (error) => {
    // NProgress.done()
    if (!error.response) {
      return Promise.reject(error)
    }
    const response = error.response
    if (response.status === 423 && response.data?.code === 'web_session_locked') {
      window.dispatchEvent(new Event('jms:web-session-locked'))
      return Promise.reject(error)
    }

    if (isTemplateFollowingConflict(error)) {
      return retryWithoutTemplateFollowing(
        error,
        () =>
          MessageBox.confirm(i18n.t('TemplateCredentialOverrideConfirm'), i18n.t('Info'), {
            confirmButtonText: i18n.t('TemplateCredentialOverride'),
            cancelButtonText: i18n.t('Cancel'),
            type: 'warning',
            closeOnClickModal: false
          }),
        service
      )
    }

    const confirming = ifConfirmRequired({ response, error })

    if (confirming) {
      return new Promise((resolve, reject) => {
        confirming
          .then(() => {
            resolve(service(error.config))
          })
          .catch(() => {
            reject(error)
          })
      })
    }

    if (mayBeMissingWorkspace(error) && !error.config.skipWorkspaceCheck) {
      // The team workspace may have been deleted or left: the personal one replaces it.
      store.dispatch('opsWorkspace/revalidate')
    }

    await ifUnauthorized({ response, error })
    await ifBadRequest({ response, error })
    await flashErrorMsg({ response, error })
    return Promise.reject(error)
  }
)

axiosRetry(service, {
  // 默认不开启请求重试
  retries: 0
})

export function fetchAllData(url, params) {
  const allData = []

  function fetchPage(url) {
    return service({
      url,
      method: 'get',
      params: {
        ...params
      }
    }).then((res) => {
      allData.push(...res.results)
      if (res.next) {
        return fetchPage(res.next)
      } else {
        return allData
      }
    })
  }

  return fetchPage(url)
}

export let ws = null
let globalUrl = null
let timeoutNum = null
let globalCallback = null
let heartbeatInterval = null
const timeout = 20 * 1000
let lockReconnect = false

/**
 * @param {String} url
 * @param {Function} callback
 */
export function createWebSocket(url = globalUrl, callback = globalCallback) {
  globalUrl = url
  globalCallback = callback

  ws = new WebSocket(url)
  ws.onopen = () => {
    start()
  }
  ws.onmessage = onMessage
  ws.onerror = onError
  ws.onclose = onClose
  ws.onsend = onSend
}

// 发送消息
export function onSend(message) {
  if (typeof message !== 'string') {
    message = JSON.stringify(message)
  }
  ws?.send(message)
}

// 接受服务端消息
export function onMessage(res) {
  const { data: msgData } = res
  if (typeof msgData === 'object') {
    return
  }

  try {
    let data = msgData.replace(/\ufeff/g, '')
    data = JSON.parse(data)
    if (data.type === 'PONG' || data.type === 'PING') {
      return
    }
    data.message = JSON.parse(data.data)
    if (globalCallback) {
      globalCallback(data)
    }
  } catch (error) {
    this.$log.error('socket onMessage error', error)
  }
}

export function start() {
  if (heartbeatInterval) clearInterval(heartbeatInterval)

  heartbeatInterval = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send('{"type": "PING"}')
    }
  }, timeout)
}

export function reset() {
  if (heartbeatInterval) clearInterval(heartbeatInterval)
  start()
}

export function reconnect() {
  if (lockReconnect) {
    return
  }
  lockReconnect = true
  // 设置延迟避免请求过多
  timeoutNum && clearTimeout(timeoutNum)
  timeoutNum = setTimeout(function () {
    createWebSocket()
    lockReconnect = false
  }, 10000)
}

export function onError() {
  reconnect()
}

export function onClose() {}

export function closeWebSocket() {
  ws?.close()
  ws = null
  lockReconnect = false
}

export default service
