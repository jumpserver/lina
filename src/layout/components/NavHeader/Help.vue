<template>
  <div>
    <HeaderDropdown :label="$t('Help')" @command="handleCommand">
      <svg-icon icon-class="question-mark" />
      <template #dropdown>
        <el-dropdown-menu class="help-menu">
          <el-dropdown-item command="docs">
            <svg-icon icon-class="help-book" />
            {{ $t('Docs') }}
          </el-dropdown-item>
          <el-dropdown-item command="support">
            <svg-icon icon-class="help-headset" />
            {{ $t('Support') }}
          </el-dropdown-item>
          <el-dropdown-item command="download">
            <svg-icon icon-class="help-download" />
            {{ $t('DownloadCenter') }}
          </el-dropdown-item>
          <el-dropdown-item v-if="showEnterpriseEdition" command="enterprise">
            <svg-icon icon-class="help-building" />
            {{ $t('EnterpriseEdition') }}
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
import { addBasePath } from '@/utils/common/index'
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
          window.open(addBasePath('/core/download/'), '_blank', 'noopener,noreferrer')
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
        default:
          window.open(this.$store.getters.publicSettings.HELP_DOCUMENT_URL, '_blank')
          break
      }
    }
  }
}
</script>

<style scoped>
.help-menu :deep(.svg-icon) {
  flex: none;
  width: 16px;
  height: 16px;
  margin-inline-end: 8px;
}
</style>
