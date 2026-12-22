import { onBeforeMount, onBeforeUnmount } from 'vue'
import { useStore } from 'vuex'
import { useRouter } from 'vue-router'

export function useResizeHandler() {
  const store = useStore()
  const router = useRouter()
  // Page contents adapt within the space left by navigation. Switching tabs
  // or changing the number of toolbar actions must not change the device mode.
  const drawerMenu = window.matchMedia('(max-width: 992px)')
  const portraitTablet = window.matchMedia(
    '(min-width: 720px) and (max-width: 1024px) and (orientation: portrait)'
  )
  const layoutQueries = [drawerMenu, portraitTablet]

  function resizeHandler() {
    // Portrait tablets start with the icon rail and keep the desktop preference separate.
    const device = portraitTablet.matches ? 'tablet' : drawerMenu.matches ? 'mobile' : 'desktop'
    if (store.state.app.device !== device) {
      store.dispatch('app/toggleDevice', device)
    }
  }

  const unregisterRouterGuard = router.afterEach((to, from, failure) => {
    if (!failure && store.state.app.device === 'mobile' && store.state.app.sidebar.opened) {
      store.dispatch('app/closeSideBar', { withoutAnimation: false })
    }
  })

  onBeforeMount(() => {
    resizeHandler()
    for (const query of layoutQueries) query.addEventListener('change', resizeHandler)
    document.addEventListener('visibilitychange', resizeHandler)
  })

  onBeforeUnmount(() => {
    for (const query of layoutQueries) query.removeEventListener('change', resizeHandler)
    document.removeEventListener('visibilitychange', resizeHandler)
    unregisterRouterGuard()
  })
}

export default useResizeHandler
