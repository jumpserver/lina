import { unref } from 'vue'
import { DRAWER_RUNTIME_CONTEXT } from '@/components/Drawer/context'

export const PAGE_SIDEBAR_FIT = Symbol('pageSidebarFit')
export const PAGE_CONTENT_CENTERED_DEFAULT = Symbol('pageContentCenteredDefault')

// View shells choose their default; individual pages/tabs may override it.
// Drawers keep their own geometry even when opened from a centered page.
export default {
  inject: {
    pageContentCenteredDefault: {
      from: PAGE_CONTENT_CENTERED_DEFAULT,
      default: false
    },
    drawerContentRuntime: {
      from: DRAWER_RUNTIME_CONTEXT,
      default: null
    }
  },
  props: {
    contentCentered: {
      type: Boolean,
      default: undefined
    }
  },
  computed: {
    pageContentCentered() {
      return (
        !unref(this.drawerContentRuntime)?.isDrawer &&
        (this.contentCentered ?? this.pageContentCenteredDefault)
      )
    }
  }
}
