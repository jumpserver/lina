<template>
  <div>
    <HeaderDropdown :label="$t('Help')" @command="handleCommand">
      <svg-icon icon-class="nav-help" />
      <template #dropdown>
        <el-dropdown-menu class="help-menu">
          <el-dropdown-item v-if="docsUrl" command="docs">
            <svg-icon icon-class="help-book" />
            {{ $t('Docs') }}
            <span class="help-external" aria-hidden="true" />
          </el-dropdown-item>
          <el-dropdown-item command="support">
            <svg-icon icon-class="help-headset" />
            {{ $t('Support') }}
            <span class="help-external" aria-hidden="true" />
          </el-dropdown-item>
          <el-dropdown-item command="download">
            <svg-icon icon-class="help-download" />
            {{ $t('DownloadCenter') }}
            <span class="help-external" aria-hidden="true" />
          </el-dropdown-item>
          <el-dropdown-item v-if="showEnterpriseEdition" command="enterprise">
            <svg-icon icon-class="help-building" />
            {{ $t('EnterpriseEdition') }}
            <span class="help-external" aria-hidden="true" />
          </el-dropdown-item>
          <el-dropdown-item command="about">
            <svg-icon icon-class="help-info" />
            {{ $tc('About') }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </HeaderDropdown>
    <About v-model:visible="visible" />
  </div>
</template>

<script>
import { helpDocumentUrl, openDownloads, openHeaderLink } from './headerLinks'
import About from './About.vue'
import HeaderDropdown from './HeaderDropdown.vue'

export default {
  name: 'Help',
  components: {
    About,
    HeaderDropdown
  },
  data() {
    return {
      visible: false
    }
  },
  computed: {
    docsUrl() {
      return helpDocumentUrl(this.$store.getters.publicSettings)
    },
    showEnterpriseEdition() {
      return (
        !this.$store.getters.hasValidLicense ||
        (import.meta.env.DEV && import.meta.env.VITE_PREVIEW_ENTERPRISE_MENU === 'true')
      )
    }
  },
  methods: {
    handleCommand(command) {
      switch (command) {
        case 'download':
          openDownloads()
          break
        case 'support':
          window.open(this.$store.getters.publicSettings.HELP_SUPPORT_URL, '_blank')
          break
        case 'enterprise':
          window.open('https://www.jumpserver.com/pricing', '_blank')
          break
        case 'about':
          this.visible = true
          break
        case 'docs':
          openHeaderLink(this.docsUrl)
          break
      }
    }
  }
}
</script>

<style scoped>
.help-external {
  flex: none;
  width: 14px;
  height: 14px;
  margin-inline-start: auto;
  opacity: 0.7;
  background-color: currentColor;
  mask: url('@/assets/img/menu-external-link.svg') center / contain no-repeat;
}

.el-dropdown-menu__item:not(:hover, :focus-visible) .help-external {
  visibility: hidden;
}
</style>
