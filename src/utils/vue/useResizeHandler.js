import { onBeforeMount, onBeforeUnmount, onMounted } from 'vue'
import { useStore } from 'vuex'
import { useRouter } from 'vue-router'

const WIDTH = 992 // refer to Bootstrap's responsive design

/**
 * useResizeHandler - 处理响应式布局的 composable
 * 替代 ResizeHandler mixin
 */
export function useResizeHandler() {
  const store = useStore()
  const router = useRouter()

  function isMobile() {
    // Use viewport width so scrollbars cannot move the responsive breakpoint.
    return window.innerWidth <= WIDTH
  }

  function resizeHandler() {
    if (!document.hidden) {
      const mobile = isMobile()
      const device = mobile ? 'mobile' : 'desktop'
      if (store.state.app.device !== device) {
        store.dispatch('app/toggleDevice', device)
      }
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
    resizeHandler
  }
}

export default useResizeHandler
