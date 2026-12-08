import defaultSettings from '@/settings'
import { getPublicSettings } from '@/api/settings'
import request from '@/utils/request'
import { changeThemeColors } from '@/utils/theme/index'
import {
  applyThemeMode,
  getStoredThemeMode,
  normalizeThemeMode,
  setStoredThemeMode,
  watchStoredThemeMode,
  watchSystemTheme
} from '@/utils/theme/mode'

const { fixedHeader, sidebarLogo, tagsView } = defaultSettings

let themeWatchersReady = false

// localStorage can throw when storage is blocked, which would abort the whole
// store module and leave the app unable to mount.
function readStoredThemeColors() {
  try {
    const stored = localStorage.getItem('themeColors')
    return stored ? JSON.parse(stored) || {} : {}
  } catch (e) {
    return {}
  }
}

const state = {
  fixedHeader,
  sidebarLogo,
  tagsView,
  publicSettings: {},
  hasValidLicense: false,
  authMethods: {},
  themeColors: readStoredThemeColors(),
  themeMode: getStoredThemeMode(),
  resolvedTheme: 'light',
  vendor: ''
}

const mutations = {
  CHANGE_SETTING: (state, { key, value }) => {
    if (Object.prototype.hasOwnProperty.call(state, key)) {
      state[key] = value
    }
  },
  SET_PUBLIC_SETTINGS: (state, settings) => {
    state.publicSettings = settings
    state.themeColors = settings?.INTERFACE?.theme_info?.colors || {}

    if (settings['XPACK_ENABLED']) {
      state.hasValidLicense = settings['XPACK_LICENSE_IS_VALID']
    }
  },
  SET_SECURITY_WATERMARK_ENABLED: (state, value) => {
    state.publicSettings['SECURITY_WATERMARK_ENABLED'] = value
  },
  SET_AUTH_METHODS: (state, methods) => {
    state.authMethods = methods
  },
  SET_AUTH_METHOD_STATUS: (state, { key, value }) => {
    state.authMethods[key] = value
  },
  setTheme(state, data) {
    state.themeColors = data
    try {
      localStorage.setItem('themeColors', JSON.stringify(data))
    } catch (e) {
      // Storage can be blocked; the in-memory theme still applies.
    }
  },
  SET_VENDOR: (state, value) => {
    state.vendor = value
  },
  SET_THEME_MODE: (state, { mode, resolved }) => {
    state.themeMode = mode
    state.resolvedTheme = resolved
  }
}

const actions = {
  changeSetting({ commit }, data) {
    commit('CHANGE_SETTING', data)
  },
  // get user Profile
  getPublicSettings({ commit, state }, isOpen) {
    return new Promise((resolve, reject) => {
      getPublicSettings(isOpen)
        .then((response) => {
          const data = response || {}
          if (isOpen) {
            const faviconURL = data['INTERFACE']?.favicon
            let link = document.querySelector("link[rel*='icon']")
            if (!link) {
              link = document.createElement('link')
              link.type = 'image/x-icon'
              link.rel = 'shortcut icon'
              document.getElementsByTagName('head')[0].appendChild(link)
            }
            if (faviconURL) {
              link.href = faviconURL
            }
            // 动态修改Title
            document.title = data?.INTERFACE?.login_title || ''
          }
          const themeColors = data?.INTERFACE?.theme_info?.colors || {}
          const vendor = data?.INTERFACE?.vendor || ''
          commit('SET_PUBLIC_SETTINGS', data)
          commit('SET_VENDOR', vendor)
          changeThemeColors(themeColors, state.resolvedTheme)
          resolve(response)
        })
        .catch((error) => {
          if (error.response && error.response.status === 400) {
            alert(
              '自 v3.6 版本开始，要求配置可信任域名或主机，否则无法正常使用, 查看: https://github.com/jumpserver/jumpserver/releases/tag/v3.6.0'
            )
          }
          reject(error)
        })
    })
  },
  changeThemeStyle({ commit, state }, themeColors) {
    // 预览和重置都会传不完整的色表，必须走 resolveThemeColors 才能拿到
    // 与当前模式匹配的完整取值（深色下尤其不能回退到浅色默认值）。
    changeThemeColors(themeColors, state.resolvedTheme)
    commit('setTheme', themeColors)
  },
  initThemeMode({ dispatch, state }) {
    dispatch('reapplyThemeMode')

    if (themeWatchersReady) {
      return
    }
    themeWatchersReady = true

    watchSystemTheme(() => {
      if (state.themeMode === 'auto') {
        dispatch('reapplyThemeMode')
      }
    })
    watchStoredThemeMode((mode) => {
      if (mode) {
        dispatch('setThemeMode', mode)
      }
    })
  },
  reapplyThemeMode({ commit, state }) {
    const resolved = applyThemeMode(state.themeMode)
    commit('SET_THEME_MODE', { mode: state.themeMode, resolved })
    changeThemeColors(state.themeColors, resolved)
  },
  setThemeMode({ commit, state }, mode) {
    const normalized = normalizeThemeMode(mode) || 'auto'
    setStoredThemeMode(normalized)
    const resolved = applyThemeMode(normalized)
    commit('SET_THEME_MODE', { mode: normalized, resolved })
    changeThemeColors(state.themeColors, resolved)
  },
  updateAuthItemStatus({ commit }, payload) {
    const [key, value] = payload
    return new Promise((resolve, reject) => {
      const url = '/api/v1/settings/setting/?category=auth'
      const data = { [key]: value }
      request
        .patch(url, data)
        .then((res) => {
          commit('SET_AUTH_METHOD_STATUS', { key, value })
          resolve(res)
        })
        .catch((error) => {
          reject(error)
        })
    })
  },
  getAuthMethods({ commit, state }) {
    return new Promise((resolve, reject) => {
      if (state.authMethods && Object.keys(state.authMethods).length > 0) {
        resolve(state.authMethods)
      } else {
        const url = '/api/v1/settings/setting/?category=auth'
        request
          .get(url)
          .then((res) => {
            commit('SET_AUTH_METHODS', res)
            resolve(res)
          })
          .catch((error) => {
            reject(error)
          })
      }
    })
  }
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}
