<template>
  <TabPage
    v-model:active-menu="config.activeMenu"
    :disabled="!hasValidLicense"
    :submenu="config.submenu"
  />
</template>

<script>
import { riskTabs } from '@/views/accounts/menuTabs'
import { TabPage } from '@/layout/components'
import { mapGetters } from 'vuex'

export default {
  name: 'AccountCheck',
  components: {
    TabPage
  },
  data() {
    return {
      config: {
        activeMenu: 'AccountRisks',
        submenu: riskTabs(this)
      }
    }
  },
  computed: {
    ...mapGetters(['hasValidLicense'])
  }
}
</script>
