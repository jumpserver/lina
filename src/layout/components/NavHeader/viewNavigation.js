import { scopedLocalStorage as localStorage } from '@/utils/storage'
import { getFirstAccessibleChildPath } from '@/utils/vue'

export function availableViews(views) {
  return views.filter(({ meta }) => {
    const show = meta?.showNavSwitcher
    return typeof show === 'function' ? show() : show
  })
}

function getViewTarget(viewRoute) {
  if (!viewRoute || typeof viewRoute !== 'object') {
    return '/'
  }

  const redirect = viewRoute.redirect
  if (typeof redirect === 'string' && redirect) {
    return redirect
  }
  if (redirect && typeof redirect === 'object') {
    return redirect
  }

  const rootPath = viewRoute.meta?.fullPath || viewRoute.path
  const firstChildPath = getFirstAccessibleChildPath(rootPath)
  return firstChildPath || rootPath || '/'
}

export async function switchView(router, view) {
  const failure = await router.push(getViewTarget(view))
  if (!failure && router.currentRoute.value.meta.view === view.meta.view) {
    localStorage.setItem('preView', view.name)
  }
  return failure
}
