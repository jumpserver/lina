<template>
  <TabPage
    v-model:active-menu="config.activeMenu"
    :disabled="!hasValidLicense"
    :submenu="config.submenu"
  />
</template>

<script>
import { changeSecretTabs } from '@/views/accounts/menuTabs'
import { TabPage } from '@/layout/components'
import { mapGetters } from 'vuex'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      config: {
        activeMenu: 'AccountChangeSecretList',
        submenu: changeSecretTabs(this)
      }
    }
  },
  computed: {
    ...mapGetters(['hasValidLicense'])
  },
  mounted() {
    this.$eventBus.$on('change-tab', this.handleChangeTab)
  },
  beforeUnmount() {
    this.$eventBus.$off('change-tab', this.handleChangeTab)
  },
  methods: {
    handleChangeTab({ name }) {
      this.config.activeMenu = name
    }
  }
}
</script>
