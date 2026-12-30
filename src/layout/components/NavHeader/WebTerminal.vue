<template>
  <el-link
    v-button-tooltip="$tc('WebTerminal')"
    :aria-label="$tc('WebTerminal')"
    :href="webTerminalUrl"
    target="_blank"
    underline="never"
  >
    <svg-icon icon-class="nav-web-terminal" />
  </el-link>
</template>

<script>
import { webTerminalUrl } from './headerLinks'

export default {
  name: 'WebTerminal',
  computed: {
    webTerminalUrl() {
      return webTerminalUrl(this.$store.getters.currentOrg?.id)
    }
  }
}
</script>

<style scoped></style>
