<template>
  <Layout />
</template>

<script>
import Layout from '@/layout'
import '@/components/Settings/controlStyles.scss'
import { PAGE_CONTENT_CENTERED_DEFAULT } from '@/layout/components/pageContentLayout'
import store from '@/store'
import { SETTINGS_FORM_LAYOUT_DEFAULT } from '@/components/Settings/context'

export default {
  name: 'Setting',
  routeViewShell: true,
  components: {
    Layout
  },
  provide() {
    return {
      [PAGE_CONTENT_CENTERED_DEFAULT]: false,
      [SETTINGS_FORM_LAYOUT_DEFAULT]: 'standard'
    }
  },
  async beforeRouteEnter() {
    await store.dispatch('users/enterSettingOrg')
    return true
  },
  async beforeRouteLeave() {
    await store.dispatch('users/leaveSettingOrg')
    return true
  }
}
</script>
