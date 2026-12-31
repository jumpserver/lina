import { getCategoryTypes as apiGetCategoryTypes } from '@/api/asset'
import { orderPlatformOptions } from '@/utils/jms/platformOrder'
import request from '@/utils/request'
import { scopedLocalStorage as localStorage } from '@/utils/storage'

function getRecentPlatforms() {
  try {
    const ids = JSON.parse(localStorage.getItem('recentPlatforms'))
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

const state = {
  assetCategories: [],
  assetCategoriesDropdown: [],
  assetCategoriesCascader: [],
  platforms: [],
  recentPlatformIds: getRecentPlatforms()
}

let categoryRequest = null
let platformRequest = null

const getters = {
  recentPlatforms(state) {
    const platforms = new Map(state.platforms.map((item) => [String(item.id), item]))
    return state.recentPlatformIds.map((id) => platforms.get(String(id))).filter(Boolean)
  }
}

const mutations = {
  SET_CATEGORIES: (state, categories) => {
    state.assetCategories = categories
    state.assetCategoriesCascader = categories.map((category) => {
      category['children'] = category['types']
      return category
    })
  },
  SET_CATEGORIES_DROPDOWN: (state, categories) => {
    const dropdown = []
    for (const category of categories) {
      category.children.forEach((type, index) => {
        const option = {
          name: type.value,
          title: type.label,
          type: 'primary',
          category: category.value,
          has: true
        }
        if (index === 0) {
          option.group = category.label
        }
        dropdown.push(option)
      })
    }
    state.assetCategoriesDropdown = dropdown
  }
}

const actions = {
  getAssetCategories({ commit, state }) {
    if (state.assetCategories.length > 0) return state
    if (!categoryRequest) {
      categoryRequest = apiGetCategoryTypes()
        .then((data) => {
          commit('SET_CATEGORIES', data)
          commit('SET_CATEGORIES_DROPDOWN', data)
          return state
        })
        .finally(() => {
          categoryRequest = null
        })
    }
    return categoryRequest
  },
  getPlatforms({ state }, { silent = false } = {}) {
    if (state.platforms.length) return state.platforms
    if (!platformRequest) {
      // The create menu, picker and column filter share one catalogue request.
      const pending = request
        .get('/api/v1/assets/platforms/', { disableFlashErrorMsg: silent })
        .then((data) => {
          const platforms = orderPlatformOptions(data)
          if (platformRequest === pending) state.platforms = platforms
          return platforms
        })
        .finally(() => {
          if (platformRequest === pending) platformRequest = null
        })
      platformRequest = pending
    }
    return platformRequest
  },
  cleanPlatforms({ state }) {
    platformRequest = null
    state.platforms = []
  },
  addToRecentPlatforms({ commit, display, state }, platform) {
    const recentPlatformIds = state.recentPlatformIds.filter(
      (id) => String(id) !== String(platform.id)
    )
    recentPlatformIds.unshift(platform.id)
    if (recentPlatformIds.length > 8) {
      recentPlatformIds.pop()
    }
    state.recentPlatformIds = [...recentPlatformIds]
    localStorage.setItem('recentPlatforms', JSON.stringify(recentPlatformIds))
  },
  async getRecentPlatforms({ dispatch, getters }) {
    await dispatch('getPlatforms')
    return getters.recentPlatforms
  }
}

export default {
  namespaced: true,
  state,
  getters,
  mutations,
  actions
}
