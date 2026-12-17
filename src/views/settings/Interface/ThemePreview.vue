<template>
  <SettingsDisclosure
    v-model:expanded="expanded"
    class="theme-preview"
    :title="$t('AppearanceSettings.ThemePreview')"
    preview
    :divided="false"
  >
    <div v-for="disabled in [false, true]" :key="String(disabled)" class="theme-preview__row">
      <el-button v-for="(value, type) in examples" :key="type" :type="type" :disabled="disabled">
        {{ value }}
      </el-button>
    </div>
    <div class="theme-preview__row">
      <el-link v-for="(value, type) in examples" :key="type" :type="type">{{ value }}</el-link>
    </div>
    <el-steps :active="1" align-center>
      <el-step
        v-for="(status, index) in ['wait', 'success', 'finish', 'process', 'error']"
        :key="status"
        :title="`${$t('Step')} ${index + 1}`"
        :status="status"
      />
    </el-steps>
  </SettingsDisclosure>
</template>

<script>
import { SettingsDisclosure } from '@/components/Settings'

export default {
  name: 'InterfaceThemePreview',
  components: { SettingsDisclosure },
  data() {
    return {
      expanded: false,
      examples: {
        primary: this.$t('Primary'),
        info: this.$t('Info'),
        warning: this.$t('Warning'),
        success: this.$t('Success'),
        danger: this.$t('Danger')
      }
    }
  }
}
</script>

<style scoped>
.theme-preview {
  margin-block-start: calc(8px - var(--settings-field-gap));

  :deep(.settings-disclosure__content) {
    gap: 12px;
  }

  .theme-preview__row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .el-button {
    margin: 0;
  }

  :deep(.el-step__title) {
    font-size: 12px;
    line-height: 1.5;
  }
}
</style>
