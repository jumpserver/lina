import { getProfile as apiGetProfile, logout } from '@/api/users'
import {
  getCurrentOrgLocal,
  getPreOrgLocal,
  getTokenFromCookie,
  saveCurrentOrgLocal,
  setPreOrgLocal
} from '@/utils/jms/auth'
import orgUtil from '@/utils/jms/org'
import { scopedLocalStorage } from '@/utils/storage'
import store from '@/store'
import { resetRegisteredRouter } from '@/router/registry'
import * as _ from 'lodash-es'

const getDefaultState = () => {
  return {
    token: getTokenFromCookie(),
    currentOrg: '',
    preOrg: '',
    profile: {},
    navigationLayout: 'sidebar',
    username: '',
    auditOrgs: [],
    consoleOrgs: [],
    pamOrgs: [],
    workbenchOrgs: [],
    noRootWorkbenchOrgs: [],
    usingOrgs: [],
    perms: [],
    MFAVerifyAt: null,
    isSuperAdmin: false,
    isAdmin: false,
    hasAdminPerm: false,
    hasAuditPerm: false
  }
}

const state = getDefaultState()

const navigationLayoutKey = (userId) => `navigationLayout:${userId}`

function persistOrgSelection({ username, currentOrg, preOrg }, org) {
  if (currentOrg && !currentOrg.autoEnter && !currentOrg.is_system) {
    preOrg = currentOrg
    setPreOrgLocal(username, currentOrg)
  }
  saveCurrentOrgLocal(username, org)
  return preOrg
}

const mutations = {
  RESET_STATE: (state) => {
    Object.assign(state, getDefaultState())
  },
  SET_TOKEN: (state, token) => {
    state.token = token
  },
  SET_PROFILE: (state, profile) => {
    // Profile refreshes must preserve the current choice even when storage is blocked.
    if (state.profile.id !== profile.id) {
      const layout = profile.id && scopedLocalStorage.getItem(navigationLayoutKey(profile.id))
      state.navigationLayout = layout === 'tabs' ? 'tabs' : 'sidebar'
    }
    state.profile = profile
    state.username = profile.username
    state.perms = profile.perms
    state.isSuperAdmin = profile['is_superuser']
    state.consoleOrgs = profile['console_orgs']
    state.pamOrgs = profile['pam_orgs'] || []
    state.workbenchOrgs = profile['workbench_orgs']
    state.noRootWorkbenchOrgs = profile['workbench_orgs'].filter((item) => {
      return item.id !== '00000000-0000-0000-0000-000000000000'
    })
    state.auditOrgs = profile['audit_orgs']
    state.currentOrg = getCurrentOrgLocal(profile.username)
    state.preOrg = getPreOrgLocal(profile.username)
  },
  SET_NAVIGATION_LAYOUT(state, layout) {
    if (layout !== 'sidebar' && layout !== 'tabs') return
    state.navigationLayout = layout
    if (state.profile.id) {
      scopedLocalStorage.setItem(navigationLayoutKey(state.profile.id), layout)
    }
  },
  SET_USING_ORGS: (state, orgs) => {
    state.usingOrgs = orgs
  },
  MODIFY_ORG: (state, org) => {
    state.consoleOrgs = state.consoleOrgs.map((oldOrg) => {
      if (oldOrg.id === org.id) {
        oldOrg.name = org.name
      }
      return oldOrg
    })
  },
  ADD_ORG: (state, org) => {
    state.consoleOrgs.push(org)
  },
  DELETE_ORG: (state, org) => {
    state.consoleOrgs = state.consoleOrgs.filter((i) => i.id !== org.id)
  },
  SET_CURRENT_ORG(state, org) {
    state.preOrg = persistOrgSelection(state, org)
    state.currentOrg = org
  },
  SET_MFA_VERIFY(state) {
    state.MFAVerifyAt = new Date().valueOf()
  },
  ADD_WORKBENCH_ORGS(state, org) {
    state.workbenchOrgs.push(org)
  },
  SET_IS_FIRST_LOGIN(state, flag) {
    state.profile.is_first_login = flag
  }
}

const actions = {
  // get user Profile
  getProfile({ commit, state }, options = false) {
    const { refresh, orgId } = typeof options === 'object' ? options : { refresh: options }
    return new Promise((resolve, reject) => {
      if (!refresh && state.profile && Object.keys(state.profile).length > 0) {
        resolve(state.profile)
        return
      }
      apiGetProfile({ orgId })
        .then((response) => {
          if (!response) {
            reject('Verification failed, please Login again.')
          }
          if (typeof response !== 'object') {
            // 后端 middleware 对 API 做了校验，这里返回可能是 302 重定向, response 为 string 类型
            resolve(response)
            return
          }
          commit('SET_PROFILE', response)
          resolve(response)
        })
        .catch((error) => {
          // debug(error)
          reject(error)
        })
    })
  },
  addAdminOrg({ commit, state }, org) {
    commit('ADD_ORG', org)
  },
  deleteAdminOrg({ commit }, org) {
    commit('DELETE_ORG', org)
  },
  modifyOrg({ commit, state }, org) {
    commit('MODIFY_ORG', org)
  },
  // user logout
  logout({ commit, state }) {
    return new Promise((resolve, reject) => {
      logout(state.token)
        .then(() => {
          // removeToken() // must remove  token  first
          resetRegisteredRouter()
          commit('RESET_STATE')
          resolve()
        })
        .catch((error) => {
          reject(error)
        })
    })
  },
  setCurrentOrg({ commit }, data) {
    commit('SET_CURRENT_ORG', data)
  },
  saveOrgForReload({ state }, org) {
    persistOrgSelection(state, org)
  },
  enterSettingOrg({ commit }) {
    const systemOrg = {
      id: orgUtil.SYSTEM_ORG_ID,
      name: 'SystemSetting',
      is_system: true,
      autoEnter: new Date().getTime()
    }
    commit('SET_CURRENT_ORG', systemOrg)
  },
  leaveSettingOrg({ commit }) {
    const preOrg = store.state.users.preOrg
    if (!preOrg) {
      return
    }
    commit('SET_CURRENT_ORG', preOrg)
  },
  enterGlobalOrg({ commit }) {
    const globalOrg = {
      id: orgUtil.GLOBAL_ORG_ID,
      name: 'Global',
      is_root: true,
      autoEnter: new Date().getTime()
    }
    commit('SET_CURRENT_ORG', globalOrg)
  },
  leaveGlobalOrg({ commit }) {
    const preOrg = store.state.users.preOrg
    if (!preOrg) {
      return
    }
    commit('SET_CURRENT_ORG', preOrg)
  },
  setPreOrg({ commit }, data) {
    commit('SET_PRE_ORG', data)
  },
  currentUserJoinNewOrg({ state, commit }, users) {
    const { profile, currentOrg, workbenchOrgs } = state
    if (users.includes(profile.id)) {
      const currentOrgInfo = { id: currentOrg.id, name: currentOrg.name }
      const notExistInWorkbenchOrgs = _.find(workbenchOrgs, currentOrgInfo)
      if (!notExistInWorkbenchOrgs) {
        commit('ADD_WORKBENCH_ORGS', currentOrg)
      }
    }
  },
  setMFAVerify({ commit }) {
    commit('SET_MFA_VERIFY')
  },
  changeToView({ commit, state }, viewName) {
    commit('SET_USING_ORGS', viewOrganizations(state, viewName))
  },
  ifFirstLogin({ commit }, flag) {
    commit('SET_IS_FIRST_LOGIN', flag)
  }
}

export function viewOrganizations(users, viewName) {
  if (viewName === 'audit') return users.auditOrgs
  if (viewName === 'workbench' || viewName === 'jobs') return users.workbenchOrgs
  if (viewName === 'pam') return users.pamOrgs
  return users.consoleOrgs
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}
