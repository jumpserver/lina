<template>
  <el-tooltip
    :disabled="$hideButtonTooltips"
    :content="$t('SystemSetting')"
    :show-after="500"
    effect="dark"
  >
    <el-link underline="never" :aria-label="$t('SystemSetting')" @click="goToSettings">
      <svg-icon icon-class="nav-setting" />
    </el-link>
  </el-tooltip>
</template>

<script setup>
import { useRoute, useRouter } from 'vue-router'
import { getFirstAccessibleChildPath } from '@/utils/vue'

const route = useRoute()
const router = useRouter()

function goToSettings() {
  const path = getFirstAccessibleChildPath('/settings') || '/settings/basic'
  if (route.path !== path) router.push(path)
}
</script>
