import { jsCookie as Cookies } from '@/utils/storage'

const sidebarOpened = Cookies.get('sidebarStatus') ? !!+Cookies.get('sidebarStatus') : true

const state = {
  sidebar: {
    opened: sidebarOpened,
    desktopOpened: sidebarOpened,
    compact: false,
    withoutAnimation: false
  },
  // 默认需要展开的菜单
  defaultOpensMenu: [],
  device: 'desktop',
  inited: false
}

const mutations = {
  TOGGLE_SIDEBAR: (state) => {
    state.sidebar.opened = !state.sidebar.opened
    state.sidebar.withoutAnimation = false
    if (state.device === 'desktop') {
      state.sidebar.desktopOpened = state.sidebar.opened
      Cookies.set('sidebarStatus', state.sidebar.opened ? 1 : 0)
    }
  },
  CLOSE_SIDEBAR: (state, withoutAnimation) => {
    state.sidebar.opened = false
    state.sidebar.withoutAnimation = withoutAnimation
    if (state.device === 'desktop') {
      state.sidebar.desktopOpened = false
      Cookies.set('sidebarStatus', 0)
    }
  },
  SET_SIDEBAR_COMPACT: (state, compact) => {
    const { sidebar } = state
    // A manual toggle wins until the layout crosses the threshold again.
    if (sidebar.compact === compact) return
    sidebar.compact = compact
    if (state.device !== 'desktop') return
    sidebar.opened = sidebar.desktopOpened && !compact
    sidebar.withoutAnimation = true
  },
  TOGGLE_DEVICE: (state, device) => {
    if (state.device === device) return
    if (device === 'mobile') {
      state.sidebar.opened = false
    } else {
      state.sidebar.opened = state.sidebar.desktopOpened && !state.sidebar.compact
    }
    state.sidebar.withoutAnimation = true
    state.device = device
  },
  SET_INIT: (state, value) => {
    state.inited = value
  }
}

const actions = {
  toggleSideBar({ commit }) {
    commit('TOGGLE_SIDEBAR')
  },
  closeSideBar({ commit }, { withoutAnimation }) {
    commit('CLOSE_SIDEBAR', withoutAnimation)
  },
  toggleDevice({ commit }, device) {
    commit('TOGGLE_DEVICE', device)
  },
  init({ commit }) {
    commit('SET_INIT', true)
  },
  reset({ commit }) {
    commit('SET_INIT', false)
  }
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}
