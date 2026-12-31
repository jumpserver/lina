<template>
  <header class="quick-heading">
    <span>{{ $t('OpsJobConsole.QuickRun') }}</span>
    <el-dropdown
      class="workspace-switch"
      trigger="click"
      placement="bottom-start"
      :show-arrow="false"
      max-height="min(360px, 60dvh)"
      @command="open"
      @visible-change="query = ''"
    >
      <button
        type="button"
        class="workspace-trigger"
        :aria-label="[$t('OpsLibrary.TargetWorkspace'), current?.label].join(' · ')"
        :title="$hideButtonTooltips ? undefined : current?.label"
      >
        <svg-icon v-if="current" :icon-class="current.icon" aria-hidden="true" />
        <span class="text-overflow">{{ current?.label || $t('OpsLibrary.TargetWorkspace') }}</span>
        <el-icon aria-hidden="true"><ArrowDown /></el-icon>
      </button>
      <template #dropdown>
        <el-dropdown-menu class="workspace-menu">
          <li
            v-if="spaces.length > 8"
            class="workspace-search"
            role="none"
            @keydown="onSearchKeydown"
          >
            <el-input
              v-model="query"
              clearable
              :aria-label="$t('Search')"
              :placeholder="$t('Search')"
              prefix-icon="Search"
            />
          </li>
          <el-dropdown-item
            v-for="space in filtered"
            :key="space.slug"
            :command="space.slug"
            :aria-current="space === current ? 'true' : undefined"
            class="workspace-option"
          >
            <svg-icon :icon-class="space.icon" aria-hidden="true" />
            <span class="workspace-label">{{ space.label }}</span>
            <svg-icon v-if="space === current" icon-class="tree-check" aria-hidden="true" />
          </el-dropdown-item>
          <el-dropdown-item v-if="!filtered.length" disabled>{{ $t('NoData') }}</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </header>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import { useRoute, useRouter } from 'vue-router'
import {
  getWorkspacePerms,
  isTeamWorkspace,
  workspacePath,
  workspaceSlug
} from '@/utils/jms/opsWorkspace'

const store = useStore()
const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const query = ref('')
const spaces = computed(() =>
  store.getters['opsWorkspace/workspaces']
    .filter((space) => getWorkspacePerms(space).quickRun)
    .map((space) => {
      const team = isTeamWorkspace(space)
      return {
        slug: workspaceSlug(space),
        label: team ? space.name : t('OpsWorkspace.Personal'),
        icon: team ? 'nav-user-group' : 'nav-user'
      }
    })
)
const current = computed(() =>
  spaces.value.find((space) => space.slug === route.params.workspaceSlug)
)
const filtered = computed(() => {
  const search = query.value.trim().toLowerCase()
  if (!search) return spaces.value
  return spaces.value.filter((space) => space.label.toLowerCase().includes(search))
})

function onSearchKeydown(event) {
  if (event.isComposing || !filtered.value.length) return
  const first = event.currentTarget.parentElement.querySelector('.workspace-option')
  if (event.key === 'ArrowDown') first?.focus()
  if (event.key === 'Enter') first?.click()
}

function open(slug) {
  if (slug === route.params.workspaceSlug) return
  router.push({
    path: workspacePath('/jobs/quick', slug),
    query: { oid: route.query.oid, tab: route.query.tab }
  })
}
</script>

<style lang="scss" scoped>
.quick-heading {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
  height: 50px;
  padding-inline: var(--page-inline-padding, 20px);
  background: var(--page-background-color, #fff);
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
  color: var(--color-text-primary);
  font-size: 16px;
  font-weight: 600;
}
.workspace-switch {
  max-width: min(280px, 50%);
}
.workspace-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 13px;
  cursor: pointer;
  &:hover,
  &[aria-expanded='true'] {
    background: var(--el-fill-color-light);
    color: var(--el-text-color-primary);
  }
  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
  }
  .el-icon {
    font-size: 12px;
    transition: transform 0.15s ease;
  }
  &[aria-expanded='true'] .el-icon {
    transform: rotate(180deg);
  }
}
.svg-icon {
  flex: none;
  font-size: 16px;
}
.workspace-menu {
  min-width: 184px;
  max-width: min(320px, calc(100vw - 24px));
  &:has(.workspace-search) {
    width: 248px;
  }
}
.workspace-label {
  flex: 1;
}
.workspace-search {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 6px 12px;
  background: var(--el-bg-color-overlay);
}
.workspace-menu :deep(.workspace-option.el-dropdown-menu__item) {
  height: auto;
  gap: 8px;
  padding: 8px 12px;
  line-height: 18px;
  white-space: normal;
  overflow-wrap: anywhere;

  &[aria-current='true'] {
    color: var(--el-color-primary);
    font-weight: 500;
  }
}
</style>
