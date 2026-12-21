<template>
  <div class="content-disabled-mask">
    <IBox class="upgrade-card" shadow="never">
      <div class="disabled-content">
        <div class="lock-icon">
          <el-icon><Lock /></el-icon>
        </div>
        <div class="disabled-text">
          {{ $t('UpgradeEnterpriseEditionHelpText') }}
        </div>
        <el-button class="upgrade-btn" type="primary" size="default" @click="handleUpgrade">
          {{ $t('UpgradeEnterpriseEdition') }}
        </el-button>
      </div>
    </IBox>
  </div>
</template>

<script setup>
import IBox from '@/components/Common/IBox/index.vue'

function handleUpgrade() {
  window.open('https://www.jumpserver.com/pricing', '_blank', 'noopener,noreferrer')
}
</script>

<style lang="scss" scoped>
.content-disabled-mask {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--el-bg-color) 28%, transparent);
  backdrop-filter: blur(2px);
  display: flex;
  padding: 16px;
  box-sizing: border-box;
  overflow-y: auto;
  // Cover fixed columns in previews, below the global navigation and assistant.
  z-index: 100;

  .upgrade-card {
    width: min(420px, 100%);
    margin: auto;
    flex: none;
  }

  .disabled-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .lock-icon {
    display: flex;
    justify-content: center;
    align-items: center;
    margin: 4px auto;

    i {
      font-size: 32px;
      color: var(--el-text-color-secondary);
    }
  }

  .disabled-text {
    font-size: 14px;
    line-height: 1.6;
    margin: 8px 0 16px;
    color: var(--el-text-color-regular);
  }

  .upgrade-btn {
    min-width: 140px;
    white-space: normal;
    height: auto;
    min-height: 32px;
    line-height: 1.4;
  }
}
</style>
