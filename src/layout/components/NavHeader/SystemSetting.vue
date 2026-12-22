<template>
  <el-tooltip
    :disabled="$hideButtonTooltips"
    :content="$t('SystemSetting')"
    :show-after="500"
    effect="dark"
  >
    <el-link
      underline="never"
      :href="settingsHref"
      :aria-label="$t('SystemSetting')"
      @click.prevent="goToSettings"
    >
      <svg-icon icon-class="nav-setting" />
    </el-link>
  </el-tooltip>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getFirstAccessibleChildPath } from '@/utils/vue'

const route = useRoute()
const router = useRouter()
const settingsPath = () => getFirstAccessibleChildPath('/settings') || '/settings/basic'
// A real href makes the icon a focusable, announced link like the other header entries.
const settingsHref = computed(() => router.resolve(settingsPath()).href)

function goToSettings() {
  const path = settingsPath()
  if (route.path !== path) router.push(path)
}
</script>
