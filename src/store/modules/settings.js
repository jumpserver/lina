import defaultSettings from '@/settings'
import { getPublicSettings } from '@/api/settings'
import request from '@/utils/request'
import { changeThemeColors } from '@/utils/theme/index'
import {
  applyThemeMode,
  DEFAULT_THEME_MODE,
  getStoredThemeMode,
  normalizeThemeMode,
  setStoredThemeMode,
  watchStoredThemeMode,
  watchSystemTheme
} from '@/utils/theme/mode'

const { fixedHeader, sidebarLogo, tagsView } = defaultSettings

let themeWatchersReady = false
let trustedDomainAlertShown = false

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

// Use the last palette on first paint while the public settings request is in flight.
function setTheme(state, colors) {
  state.themeColors = colors
  try {
    localStorage.setItem('themeColors', JSON.stringify(colors))
  } catch (e) {
    // Storage can be blocked; the in-memory theme still applies.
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
    setTheme(state, settings?.INTERFACE?.theme_info?.colors || {})

    if (settings['XPACK_ENABLED']) {
      state.hasValidLicense = settings['XPACK_LICENSE_IS_VALID']
    }
  },
  SET_WATERMARK_SETTINGS: (state, settings) => {
    Object.assign(state.publicSettings, settings)
  },
  SET_ANNOUNCEMENT: (state, { enabled, announcement }) => {
    if (typeof enabled !== 'boolean' || !announcement || typeof announcement !== 'object') return
    state.publicSettings.ANNOUNCEMENT_ENABLED = enabled
    state.publicSettings.ANNOUNCEMENT = announcement
  },
  SET_AUTH_METHODS: (state, methods) => {
    state.authMethods = methods
  },
  SET_AUTH_METHOD_STATUS: (state, { key, value }) => {
    state.authMethods[key] = value
  },
  setTheme,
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
          // A slower anonymous response must not replace the authenticated settings.
          if (isOpen && state.publicSettings?.INTERFACE) {
            resolve(response)
            return
          }
          if (!response || typeof response !== 'object' || !Object.keys(response).length) {
            throw new Error('Empty settings response')
          }
          const data = { ...response }
          if (!isOpen && !data.INTERFACE) {
            data.INTERFACE = state.publicSettings?.INTERFACE || {}
          }
          if (!state.publicSettings?.INTERFACE) {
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
          if (error.response?.status === 400 && !trustedDomainAlertShown) {
            trustedDomainAlertShown = true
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
    const normalized = normalizeThemeMode(mode) || DEFAULT_THEME_MODE
    setStoredThemeMode(normalized)
    const resolved = applyThemeMode(normalized)
    commit('SET_THEME_MODE', { mode: normalized, resolved })
    changeThemeColors(state.themeColors, resolved)
  },
  async updateAuthItemStatus({ commit }, [key, value]) {
    const saved = await request.patch('/api/v1/settings/setting/?category=auth', { [key]: value })
    commit('SET_AUTH_METHOD_STATUS', { key, value: saved[key] ?? value })
    return saved
  },
  async getAuthMethods({ commit }) {
    const settings = await request.get('/api/v1/settings/setting/?category=auth')
    commit('SET_AUTH_METHODS', settings)
    return settings
  }
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}
