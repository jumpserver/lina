import { onBeforeMount, onBeforeUnmount, onMounted } from 'vue'
import { useStore } from 'vuex'
import { useRouter } from 'vue-router'

const WIDTH = 992 // refer to Bootstrap's responsive design
const COMPACT_MOBILE_WIDTH = 767

/**
 * useResizeHandler - 处理响应式布局的 composable
 * 替代 ResizeHandler mixin
 */
export function useResizeHandler() {
  const store = useStore()
  const router = useRouter()
  let content = null

  // Ignore the space freed by the menu itself when deciding to restore it.
  function expandedContentWidth() {
    const { container } = content
    const gained =
      parseFloat(getComputedStyle(container).getPropertyValue('--sidebar-space-gained')) || 0
    return container.clientWidth - gained
  }

  function isMobile() {
    // Use viewport width so scrollbars cannot move the responsive breakpoint.
    if (content?.list) {
      return window.innerWidth <= WIDTH || expandedContentWidth() <= content.preferredWidth
    }
    return window.innerWidth <= (content ? COMPACT_MOBILE_WIDTH : WIDTH)
  }

  function resizeHandler() {
    if (!document.hidden) {
      if (content && !content.list) {
        const compact = expandedContentWidth() <= content.preferredWidth
        if (store.state.app.sidebar.compact !== compact) {
          store.commit('app/SET_SIDEBAR_COMPACT', compact)
        }
      }
      const device = isMobile() ? 'mobile' : 'desktop'
      if (store.state.app.device !== device) {
        store.dispatch('app/toggleDevice', device)
      }
    }
  }

  // Keep the regular breakpoint for lists and forms that do not opt in.
  function fitSidebarToContent(container, preferredWidth, { list = false } = {}) {
    const current = { container, preferredWidth, list }
    content = current
    resizeHandler()
    return () => {
      if (content !== current) return
      content = null
      store.commit('app/SET_SIDEBAR_COMPACT', false)
      resizeHandler()
    }
  }

  // 监听路由变化，返回取消注册函数
  const unregisterRouterGuard = router.afterEach((to, from, failure) => {
    if (!failure && store.state.app.device === 'mobile' && store.state.app.sidebar.opened) {
      store.dispatch('app/closeSideBar', { withoutAnimation: false })
    }
  })

  onBeforeMount(() => {
    window.addEventListener('resize', resizeHandler)
    document.addEventListener('visibilitychange', resizeHandler)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', resizeHandler)
    document.removeEventListener('visibilitychange', resizeHandler)
    // 清理路由守卫
    if (unregisterRouterGuard) {
      unregisterRouterGuard()
    }
  })

  onMounted(resizeHandler)

  return {
    isMobile,
    fitSidebarToContent,
    resizeHandler
  }
}

export default useResizeHandler
