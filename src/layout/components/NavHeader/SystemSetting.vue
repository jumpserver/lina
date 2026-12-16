<template>
  <HeaderDropdown
    v-if="recentMenus.length"
    :label="$t('SystemSetting')"
    :trigger-action="goToSettings"
    :trigger-keys="['ArrowDown']"
    popper-class="recent-settings-menu"
    @command="navigate"
  >
    <svg-icon icon-class="nav-setting" />
    <template #dropdown>
      <el-dropdown-menu class="settings-menu">
        <li role="presentation" class="settings-menu-title">{{ $t('RecentlyUsed') }}</li>
        <el-dropdown-item v-for="menu in recentMenus" :key="menu.path" :command="menu.path">
          <svg-icon v-if="menu.icon" :icon-class="menu.icon" />
          {{ menu.title }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </HeaderDropdown>
  <el-tooltip v-else :content="$t('SystemSetting')" :show-after="500" effect="dark">
    <el-link underline="never" :aria-label="$t('SystemSetting')" @click="goToSettings">
      <svg-icon icon-class="nav-setting" />
    </el-link>
  </el-tooltip>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { toSentenceCase } from '@/utils/common/index'
import { scopedLocalStorage } from '@/utils/storage'
import { getFirstAccessibleChildPath } from '@/utils/vue'
import HeaderDropdown from './HeaderDropdown.vue'

const limit = 5
const store = useStore()
const route = useRoute()
const router = useRouter()
const recentPaths = ref([])
const storageKey = computed(() => {
  const id = store.getters.currentUser?.id
  return id ? `recentSettings:${id}` : ''
})

// Resolve labels and icons from the current user's sidebar, including default list children.
const menus = computed(() => {
  const settings = store.getters.viewRoutes.find((item) => item.path === '/settings')
  const items = new Map()
  for (const group of settings?.children || []) {
    const menu = group.children
      ? group.children.find((child) => !child.path && !child.hidden)
      : group
    if (!menu || group.hidden || menu.meta.externalAction) continue
    items.set(group.path, {
      path: group.path,
      title: toSentenceCase(menu.meta.menuTitle || menu.meta.title),
      icon: menu.meta.icon || group.meta.icon
    })
  }
  return items
})

const activeMenu = computed(
  () => route.matched.find((record) => menus.value.has(record.path))?.path
)
const recentMenus = computed(() =>
  recentPaths.value.map((path) => menus.value.get(path)).filter(Boolean)
)

function readPaths(key) {
  try {
    const paths = JSON.parse(scopedLocalStorage.getItem(key))
    return Array.isArray(paths) ? [...new Set(paths)].slice(0, limit) : []
  } catch {
    return []
  }
}

watch(
  [storageKey, activeMenu],
  ([key, path], [previousKey]) => {
    if (key !== previousKey) recentPaths.value = key ? readPaths(key) : []
    if (!key || !path) return
    const previous = recentMenus.value.map((menu) => menu.path).filter((item) => item !== path)
    recentPaths.value = [path, ...previous].slice(0, limit)
    scopedLocalStorage.setItem(key, JSON.stringify(recentPaths.value))
  },
  { immediate: true }
)

function navigate(path) {
  if (route.path !== path) router.push(path)
}

function goToSettings() {
  navigate(getFirstAccessibleChildPath('/settings') || '/settings/basic')
}
</script>

<style scoped>
.settings-menu-title {
  padding: 0 20px 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.settings-menu :deep(.svg-icon) {
  flex: none;
  width: 16px;
  height: 16px;
  margin-inline-end: 8px;
}
</style>
