<script>
import empty from './empty.vue'
import store from '@/store'

export default {
  name: 'GlobalSubmenu',
  extends: empty,
  created() {
    store.dispatch('users/enterGlobalOrg')
  },
  beforeUnmount() {
    if (this.$route.meta.view === 'settings') {
      store.dispatch('users/enterSettingOrg')
    } else if (store.getters.currentOrg?.autoEnter) {
      store.dispatch('users/leaveGlobalOrg')
    }
  }
}
</script>
