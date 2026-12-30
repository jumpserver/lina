<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { terminalTabs } from '@/views/settings/menuTabs'
import TabPage from '@/layout/components/TabPage'
import Basic from './Base'
import LunaSetting from './Luna'
import ReplaySignature from './ReplaySignature.vue'
import TerminalList from './Component/TerminalList'
import Monitor from './Monitor'
import EndpointList from './Endpoint/EndpointList'
import EndpointRuleList from './EndpointRule/EndpointRuleList'
import ComponentLog from '@/views/settings/Terminal/ComponentLog/ComponentLog.vue'

export default {
  components: {
    TabPage,
    Basic,
    LunaSetting,
    ReplaySignature,
    Monitor,
    TerminalList,
    EndpointList,
    EndpointRuleList,
    ComponentLog
  },
  data() {
    return {
      loading: true,
      activeMenu: 'Basic',
      submenu: terminalTabs(this)
    }
  },
  computed: {
    componentData() {
      return {}
    }
  }
}
</script>

<style scoped></style>
